import { describe, expect, it } from 'vitest'
import {
  advanceTo,
  BONUSES,
  COUNTDOWN_MS,
  comboMultiplier,
  COURSE,
  COURSE_VERSION,
  COURSE_STAGES,
  countdownLabel,
  createInitialState,
  GATE_POINTS,
  isPersonalRecord,
  insertInput,
  isInTrackPreview,
  keyToDirection,
  laneCoachCue,
  LOCK_HOLD_MS,
  MAX_TRACK_PREVIEW_MS,
  MIN_TRACK_OBJECT_CLEARANCE_PX,
  moveLane,
  minimumLaneChanges,
  OVERDRIVE_START_MS,
  replayRound,
  ROUND_MS,
  RUNNER_TRACK_PERCENT,
  safeLanePreviewCount,
  stageAt,
  stageSpeed,
  startRound,
  BONUS_POINTS,
  START_LANE,
  trackPreviewWindowMs,
  trackPositionPercent,
  unnecessaryLaneChanges,
  type LaneInput,
  type TrackMetrics,
} from './game'
import { routeInputs as perfectCourseInputs } from './raceFixture'

function playPerfectCourse() {
  let state = startRound()
  for (const input of perfectCourseInputs()) state = moveLane(state, input.direction, input.atMs)
  return advanceTo(state, ROUND_MS)
}

describe('round scoring', () => {
  it('applies combo tiers and awards a perfect-run bonus', () => {
    const result = playPerfectCourse()

    expect(result.score).toBe(7_150)
    expect(result.gatesCleared).toBe(COURSE.length)
    expect(result.bonusPoints).toBe(BONUSES.length * BONUS_POINTS)
    expect(result.combo).toBe(COURSE.length)
    expect(result.bestCombo).toBe(COURSE.length)
    expect(result.perfectRunBonus).toBe(250)
    expect(unnecessaryLaneChanges(result)).toBe(0)
    expect(result.laneChanges).toBe(minimumLaneChanges(result.events))
    expect(result.phase).toBe('ended')
  })

  it('counts an unnecessary out-and-back wiggle without changing perfect-course scoring', () => {
    const result = replayRound([
      { atMs: 100, direction: -1 },
      { atMs: 200, direction: 1 },
      ...perfectCourseInputs(),
    ], ROUND_MS)

    expect(result.score).toBe(7_150)
    expect(result.gatesCleared).toBe(COURSE.length)
    expect(result.laneChanges).toBe(minimumLaneChanges(result.events) + 2)
    expect(unnecessaryLaneChanges(result)).toBe(2)
  })

  it('does not count wall bumps and counts moves that only lead to a missed gate as unnecessary', () => {
    let state = moveLane(startRound(), -1, 100)
    state = moveLane(state, -1, 200)
    state = moveLane(state, 1, 300)
    state = moveLane(state, 1, 400)
    state = moveLane(state, 1, 500)
    expect(state.laneChanges).toBe(3)

    state = moveLane(startRound(), -1, 1_000)
    state = moveLane(state, 1, 2_000)
    state = advanceTo(state, 9_000)
    expect(state.gatesCleared).toBe(2)
    expect(state.laneChanges).toBe(2)
    expect(unnecessaryLaneChanges(state)).toBe(2)
  })

  it('requires a Lock gate lane to be held for 300 ms before crossing', () => {
    const lockGate = COURSE.find((gate) => gate.type === 'lock')!
    const direction = lockGate.safeLane < START_LANE ? -1 : 1
    const resolveAfterHold = (holdMs: number) => advanceTo(
      moveLane(startRound(), direction, lockGate.atMs - holdMs),
      lockGate.atMs,
    ).events.find((event) => event.atMs === lockGate.atMs)!

    expect(resolveAfterHold(LOCK_HOLD_MS)).toMatchObject({ type: 'gate', gateType: 'lock', success: true })
    expect(resolveAfterHold(LOCK_HOLD_MS - 1)).toMatchObject({ type: 'gate', gateType: 'lock', success: false, points: 0 })
  })

  it('grades precision lane entries at the requested timing boundaries', () => {
    const precisionGate = COURSE.find((gate) => gate.type === 'precision')!
    const direction = precisionGate.safeLane < START_LANE ? -1 : 1
    const resolveAfterEntry = (leadMs: number | null) => replayRound([
      { atMs: leadMs === null ? 1_000 : precisionGate.atMs - leadMs, direction },
    ], precisionGate.atMs).events.find((event) => event.atMs === precisionGate.atMs)!

    for (const [leadMs, rating, bonus] of [
      [1, 'late', 0],
      [100, 'late', 0],
      [101, 'perfect', 100],
      [250, 'perfect', 100],
      [251, 'great', 50],
      [450, 'great', 50],
      [451, 'safe', 0],
      [null, 'safe', 0],
    ] as const) {
      const event = resolveAfterEntry(leadMs)
      expect(event).toMatchObject({
        type: 'gate',
        gateType: 'precision',
        success: true,
        precisionRating: rating,
        precisionBonus: bonus,
      })
      expect(event.points).toBe(GATE_POINTS * comboMultiplier(event.combo) + bonus)
    }

    const missed = replayRound([], precisionGate.atMs).events.find((event) => event.atMs === precisionGate.atMs)!
    expect(missed).toMatchObject({ success: false, precisionRating: 'miss', precisionBonus: 0, points: 0 })
  })

  it('awards a precision rating once even if the player switches lanes repeatedly', () => {
    const precisionGate = COURSE.find((gate) => gate.type === 'precision')!
    const direction = precisionGate.safeLane < START_LANE ? -1 : 1
    const result = replayRound([
      { atMs: precisionGate.atMs - 500, direction },
      { atMs: precisionGate.atMs - 400, direction: direction === 1 ? -1 : 1 },
      { atMs: precisionGate.atMs - 200, direction },
    ], precisionGate.atMs)
    const precisionEvents = result.events.filter((event) => event.atMs === precisionGate.atMs)

    expect(precisionEvents).toHaveLength(1)
    expect(precisionEvents[0]).toMatchObject({ precisionRating: 'perfect', precisionBonus: 100 })
    expect(precisionEvents[0].points).toBe(GATE_POINTS * comboMultiplier(precisionEvents[0].combo) + 100)
  })

  it('uses the 1x, 1.5x, and 2x combo tiers', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(comboMultiplier)).toEqual([1, 1, 1, 1.5, 1.5, 2, 2])
  })

  it('records each gate and bonus outcome once for presentation feedback', () => {
    const result = playPerfectCourse()

    expect(result.events).toHaveLength(COURSE.length + BONUSES.length)
    expect(result.events[0]).toMatchObject({ type: 'gate', atMs: COURSE[0].atMs, success: true, points: 100 })
    expect(result.events.find((event) => event.type === 'bonus' && event.atMs === BONUSES[0].atMs))
      .toMatchObject({ success: true, points: BONUS_POINTS })
    expect(result.events[result.events.length - 1]).toMatchObject({
      type: 'gate',
      atMs: COURSE[COURSE.length - 1].atMs,
      points: 250,
      perfectRun: true,
    })
    expect(advanceTo(result, ROUND_MS).events).toEqual(result.events)
  })

  it('resets the combo on a missed gate and resumes at 1x', () => {
    let result = moveLane(startRound(), -1, 4_000)
    result = moveLane(result, 1, 7_000)
    result = advanceTo(result, 9_000)
    expect(result.score).toBe(350)
    expect(result.combo).toBe(3)
    expect(result.bestCombo).toBe(3)

    result = advanceTo(result, 11_500)
    expect(result.score).toBe(350)
    expect(result.combo).toBe(0)
    expect(result.events[3]).toMatchObject({ type: 'gate', success: false, lane: 1, points: 0 })

    result = moveLane(result, 1, 12_000)
    result = advanceTo(result, 14_000)
    expect(result.score).toBe(450)
    expect(result.combo).toBe(1)
  })

  it('awards the perfect-run bonus only when every gate is cleared and only once', () => {
    const imperfect = advanceTo(startRound(), ROUND_MS)
    expect(imperfect.perfectRunBonus).toBe(0)

    const perfect = playPerfectCourse()
    const advancedAgain = advanceTo(perfect, ROUND_MS)
    expect(advancedAgain.perfectRunBonus).toBe(250)
    expect(advancedAgain.score).toBe(perfect.score)
  })

  it('awards nothing for missed gates and continues the round', () => {
    const result = advanceTo(startRound(), 12_000)

    expect(result.score).toBe(200)
    expect(result.gatesCleared).toBe(2)
    expect(result.phase).toBe('running')
  })

  it('resolves gates and bonuses only once across repeated updates', () => {
    let result = advanceTo(startRound(), 26_000)
    result = advanceTo(result, 26_000)
    result = advanceTo(result, 26_000)

    expect(result.score).toBe(400)
    expect(result.gatesCleared).toBe(4)
    expect(result.nextGateIndex).toBe(13)
    expect(result.nextBonusIndex).toBe(3)
    expect(result.events).toHaveLength(16)
  })

  it('produces the same result for the same timed moves regardless of tick frequency', () => {
    const moves: Array<[number, -1 | 1]> = [
      [3_500, -1],
      [7_500, 1],
      [11_500, -1],
      [15_500, 1],
      [15_501, 1],
      [25_500, -1],
    ]
    const run = (tickMs: number) => {
      let state = startRound()
      let moveIndex = 0
      for (let time = tickMs; time < ROUND_MS; time += tickMs) {
        while (moveIndex < moves.length && moves[moveIndex][0] <= time) {
          const [atMs, direction] = moves[moveIndex]
          state = moveLane(state, direction, atMs)
          moveIndex += 1
        }
        state = advanceTo(state, time)
      }
      while (moveIndex < moves.length) {
        const [atMs, direction] = moves[moveIndex]
        state = moveLane(state, direction, atMs)
        moveIndex += 1
      }
      return advanceTo(state, ROUND_MS)
    }

    expect(run(250)).toEqual(run(1_000))
  })

  it('replays delayed inputs chronologically before resolving gates', () => {
    const laterInput: LaneInput = { atMs: 2_760, direction: 1 }
    const earlierInput: LaneInput = { atMs: 2_400, direction: -1 }
    const inputs = insertInput(insertInput([], laterInput), earlierInput)
    const result = replayRound(inputs, 2_760)

    expect(inputs.map((input) => input.atMs)).toEqual([2_400, 2_760])
    expect(result.score).toBe(0)
    expect(result.gatesCleared).toBe(0)
    expect(result.lane).toBe(1)
    expect(replayRound([...inputs].reverse(), 2_760)).toEqual(result)
  })

  it('aligns event rendering with the runner and places a final gate near the finish', () => {
    expect(trackPositionPercent(4_000, 4_000)).toBe(RUNNER_TRACK_PERCENT)
    expect(COURSE[COURSE.length - 1].atMs).toBeGreaterThanOrEqual(ROUND_MS - 5_000)
    expect(COURSE[COURSE.length - 1].atMs).toBeLessThan(ROUND_MS)
  })
})

describe('progressive difficulty', () => {
  it('spaces gates by the interval of the stage each gate falls in', () => {
    const expectedIntervals = [2_500, 2_000, 1_500, 1_150, 900]
    expect(COURSE_STAGES.map((stage) => stage.gateIntervalMs)).toEqual(expectedIntervals)
    expect(COURSE_STAGES.map((stage) => stage.title)).toEqual(['Warm-up', 'Acceleration', 'Pressure', 'Surge', 'Overdrive'])
    expect(COURSE_STAGES.map((stage) => [stage.startMs, stage.endMs])).toEqual([
      [0, 8_000], [8_000, 18_000], [18_000, 30_000], [30_000, 39_000], [39_000, ROUND_MS],
    ])
    expect([0, 7_999, 8_000, 17_999, 18_000, 29_999, 30_000, 39_000].map(safeLanePreviewCount))
      .toEqual([2, 2, 2, 2, 1, 1, 0, 0])
    expect(COURSE_STAGES.map((stage) => COURSE.filter((gate) => gate.atMs >= stage.startMs && gate.atMs < stage.endMs).length))
      .toEqual([3, 5, 8, 8, 6])
    expect(COURSE).toHaveLength(30)

    let previousAtMs = 0
    for (const gate of COURSE) {
      expect(gate.atMs - previousAtMs).toBe(stageAt(gate.atMs).gateIntervalMs)
      previousAtMs = gate.atMs
    }
    for (const stage of COURSE_STAGES) {
      expect(COURSE.some((gate) => gate.atMs >= stage.startMs && gate.atMs < stage.endMs)).toBe(true)
    }
  })

  it('teaches a first lane change at gate two and keeps the bonuses in the risky stage', () => {
    expect(COURSE.slice(0, 3).map((gate) => gate.safeLane)).toEqual([1, 0, 1])
    const stayingCentre = advanceTo(startRound(), 6_000)
    expect(stayingCentre.gatesCleared).toBe(1)
    expect(stayingCentre.score).toBe(100)
    expect(stayingCentre.events[1]).toMatchObject({ type: 'gate', success: false, lane: 1, points: 0 })
    expect(BONUSES).toHaveLength(5)
    expect(BONUSES.map((bonus) => stageAt(bonus.atMs).title)).toEqual(['Acceleration', 'Pressure', 'Pressure', 'Surge', 'Overdrive'])
    for (const bonus of BONUSES) {
      const gateBefore = [...COURSE].reverse().find((gate) => gate.atMs < bonus.atMs)!
      const gateAfter = COURSE.find((gate) => gate.atMs > bonus.atMs)!
      expect(bonus.lane).not.toBe(gateBefore.safeLane)
      expect(bonus.lane).not.toBe(gateAfter.safeLane)
    }
  })

  it('activates Overdrive near 39 seconds with one Precision opportunity in the final five seconds', () => {
    expect(OVERDRIVE_START_MS).toBe(39_000)
    expect(stageAt(OVERDRIVE_START_MS - 1).title).toBe('Surge')
    expect(stageAt(OVERDRIVE_START_MS).title).toBe('Overdrive')
    expect(stageAt(OVERDRIVE_START_MS).gateIntervalMs).toBe(900)
    expect(safeLanePreviewCount(OVERDRIVE_START_MS)).toBe(0)

    const finalFiveSeconds = COURSE.filter((gate) => gate.atMs >= ROUND_MS - 5_000)
    expect(finalFiveSeconds.map((gate) => gate.type)).toEqual(['normal', 'lock', 'normal', 'lock', 'precision'])
    expect(finalFiveSeconds.filter((gate) => gate.type === 'precision')).toHaveLength(1)
    expect(finalFiveSeconds[finalFiveSeconds.length - 1]).toMatchObject({ atMs: 44_100, type: 'precision' })
  })

  it('shows a lane coach only when a tutorial gate needs a lane change', () => {
    expect(laneCoachCue(createInitialState())).toBeNull()
    expect(laneCoachCue(moveLane(startRound(), 1, 1_000))).toBeNull()

    let state = advanceTo(startRound(), 3_000)
    expect(laneCoachCue(state)).toEqual({ direction: -1, label: '← MOVE LEFT', targetLane: 0 })

    state = moveLane(state, -1, 4_000)
    expect(laneCoachCue(state)).toBeNull()
    state = advanceTo(state, 6_000)
    expect(laneCoachCue(state)).toEqual({ direction: 1, label: 'MOVE RIGHT →', targetLane: 1 })

    expect(laneCoachCue(advanceTo(state, 9_000))).toBeNull()
    expect(laneCoachCue(advanceTo(startRound(), ROUND_MS))).toBeNull()
  })

  it('uses one fixed course for every player', () => {
    expect(COURSE_VERSION).toBe(8)
    expect(Object.isFrozen(COURSE)).toBe(true)
    expect(Object.isFrozen(BONUSES)).toBe(true)
    expect(COURSE.map((gate) => `${gate.atMs}:${gate.safeLane}:${gate.type}`).join(' ')).toBe(
      '2500:1:normal 5000:0:normal 7500:1:normal 9500:2:lock 11500:0:normal 13500:2:lock 15500:1:split 17500:0:lock '
        + '19000:2:precision 20500:1:split 22000:0:precision 23500:2:deep-lock 25000:0:precision 26500:1:precision 28000:2:normal 29500:1:normal '
        + '30650:0:lock 31800:2:precision 32950:0:deep-lock 34100:2:precision 35250:1:lock 36400:0:precision 37550:2:deep-lock 38700:1:precision '
        + '39600:0:lock 40500:2:normal 41400:1:lock 42300:0:normal 43200:2:lock 44100:0:precision',
    )
    expect(COURSE.slice(0, 3).every((gate) => gate.type === 'normal')).toBe(true)
    expect(COURSE.find((gate) => gate.type === 'lock')?.atMs).toBeGreaterThanOrEqual(COURSE_STAGES[1].startMs)
    expect(COURSE.find((gate) => gate.type === 'precision')?.atMs).toBeGreaterThanOrEqual(COURSE_STAGES[2].startMs)
    expect(BONUSES.map((bonus) => `${bonus.atMs}:${bonus.lane}`)).toEqual(['14500:0', '21250:2', '25750:2', '35825:2', '41850:2'])
    expect(playPerfectCourse()).toEqual(playPerfectCourse())
  })

  it('offers 30 gates, five signals and a safe all-clear route with nine Great timings on 51 moves', () => {
    const perfect = playPerfectCourse()
    expect(COURSE).toHaveLength(30)
    expect(BONUSES).toHaveLength(5)
    expect(BONUS_POINTS).toBe(150)
    expect(perfect.score).toBe(7_150)
    expect(perfect.laneChanges).toBe(51)
    expect(unnecessaryLaneChanges(perfect)).toBe(0)
    const targets = [...COURSE, ...BONUSES].map((target) => target.atMs).sort((a, b) => a - b)
    expect(Math.min(...COURSE.slice(1).map((gate, index) => gate.atMs - COURSE[index].atMs))).toBe(900)
    expect(Math.min(...targets.slice(1).map((atMs, index) => atMs - targets[index]))).toBe(450)
  })

  it('offers a combo-safe route or a +150 detour between the 25s and 26.5s gates', () => {
    const riskBonus = BONUSES.find((bonus) => bonus.atMs === 25_750)!
    expect(riskBonus).toMatchObject({ lane: 2, riskReward: true })
    expect(COURSE.find((gate) => gate.atMs === 25_000)).toMatchObject({ safeLane: 0, type: 'precision' })
    expect(COURSE.find((gate) => gate.atMs === 26_500)).toMatchObject({ safeLane: 1, type: 'precision' })

    const inputsToDecision = () => {
      const inputs: LaneInput[] = []
      let lane = START_LANE
      for (const gate of COURSE.filter((candidate) => candidate.atMs <= 25_000)) {
        let atMs = gate.atMs - (gate.type === 'deep-lock' ? 600 : 400)
        while (lane !== gate.safeLane) {
          const direction = gate.safeLane < lane ? -1 : 1
          inputs.push({ atMs, direction })
          lane += direction
          atMs += 1
        }
      }
      return inputs
    }
    const safeRoute = replayRound([
      ...inputsToDecision(),
      { atMs: 26_100, direction: 1 },
    ], 26_500)
    const riskyRoute = replayRound([
      ...inputsToDecision(),
      { atMs: 25_200, direction: 1 },
      { atMs: 25_400, direction: 1 },
      { atMs: 26_100, direction: -1 },
    ], 26_500)

    for (const result of [safeRoute, riskyRoute]) {
      expect(result.events.filter((event) => event.type === 'gate' && [25_000, 26_500].includes(event.atMs)))
        .toMatchObject([
          { atMs: 25_000, success: true, combo: expect.any(Number) },
          { atMs: 26_500, success: true, combo: expect.any(Number) },
        ])
      expect(result.combo).toBeGreaterThan(0)
    }
    expect(safeRoute.combo).toBe(riskyRoute.combo)
    expect(riskyRoute.events.find((event) => event.type === 'bonus' && event.atMs === riskBonus.atMs))
      .toMatchObject({ success: true, points: BONUS_POINTS })
    expect(safeRoute.events.find((event) => event.type === 'bonus' && event.atMs === riskBonus.atMs))
      .toMatchObject({ success: false, points: 0 })
    expect(riskyRoute.score - safeRoute.score).toBe(BONUS_POINTS)
  })

  it('supports a 350 ms reaction and 150 ms between presses when skipping the final risk detour', () => {
    const targets = [
      ...COURSE.map((gate) => ({ atMs: gate.atMs, lane: gate.safeLane })),
      ...BONUSES.filter(b => b.atMs !== 41_850).map((bonus) => ({ atMs: bonus.atMs, lane: bonus.lane })),
    ].sort((a, b) => a.atMs - b.atMs)
    const inputs: LaneInput[] = []
    let lane = 1
    let previousAtMs = 0
    for (const target of targets) {
      let pressAt = previousAtMs + 350
      while (lane !== target.lane) {
        const direction = target.lane < lane ? -1 : 1
        expect(pressAt).toBeLessThan(target.atMs)
        inputs.push({ atMs: pressAt, direction })
        lane += direction
        pressAt += 150
      }
      previousAtMs = target.atMs
    }

    const result = replayRound(inputs, ROUND_MS)
    expect(result.phase).toBe('ended')
    expect(result.gatesCleared).toBe(30)
    expect(result.bonusPoints).toBe(600)
    expect(unnecessaryLaneChanges(result)).toBe(0)
  })
})

describe('track preview geometry', () => {
  const metricCases: TrackMetrics[] = [
    { trackHeightPx: 520, gateRowPx: 24, bonusPx: 30 },
    { trackHeightPx: 210, gateRowPx: 24, bonusPx: 30 },
    { trackHeightPx: 55, gateRowPx: 12, bonusPx: 22 },
  ]

  it('keeps every visible gate and bonus separated by their required clearance', () => {
    for (const metrics of metricCases) {
      const objects = [
        ...COURSE.map((gate) => ({ atMs: gate.atMs, heightPx: metrics.gateRowPx })),
        ...BONUSES.map((bonus) => ({ atMs: bonus.atMs, heightPx: metrics.bonusPx })),
      ].sort((a, b) => a.atMs - b.atMs)

      for (let elapsedMs = 0; elapsedMs <= ROUND_MS; elapsedMs += 25) {
        const windowMs = trackPreviewWindowMs(elapsedMs, metrics)
        const visible = objects.filter((object) => isInTrackPreview(
          object.atMs, elapsedMs, windowMs, object.heightPx, metrics,
        ))

        for (let index = 1; index < visible.length; index += 1) {
          const previous = visible[index - 1]
          const current = visible[index]
          const previousY = metrics.trackHeightPx * trackPositionPercent(previous.atMs, elapsedMs, windowMs) / 100
          const currentY = metrics.trackHeightPx * trackPositionPercent(current.atMs, elapsedMs, windowMs) / 100
          const averageHeight = (previous.heightPx + current.heightPx) / 2
          const requiredGap = averageHeight + Math.max(MIN_TRACK_OBJECT_CLEARANCE_PX, averageHeight / 2)

          expect(Math.abs(currentY - previousY), JSON.stringify({ metrics, elapsedMs, previous, current, windowMs, previousY, currentY, requiredGap }))
            .toBeGreaterThanOrEqual(requiredGap - 0.01)
        }
      }
    }
  })

  it('shrinks continuously and never moves an on-screen object away from the runner', () => {
    for (const metrics of metricCases) {
      const objects = [
        ...COURSE.map((gate) => ({ atMs: gate.atMs, heightPx: metrics.gateRowPx })),
        ...BONUSES.map((bonus) => ({ atMs: bonus.atMs, heightPx: metrics.bonusPx })),
      ]
      let previousWindowMs = trackPreviewWindowMs(0, metrics)
      let previousVisible = new Map<number, number>()

      for (let elapsedMs = 25; elapsedMs <= ROUND_MS; elapsedMs += 25) {
        const windowMs = trackPreviewWindowMs(elapsedMs, metrics)
        expect(windowMs).toBeLessThanOrEqual(previousWindowMs + 0.001)
        expect(previousWindowMs - windowMs).toBeLessThanOrEqual(25.001)

        const visible = new Map<number, number>()
        for (const object of objects) {
          if (!isInTrackPreview(object.atMs, elapsedMs, windowMs, object.heightPx, metrics)) continue
          const y = trackPositionPercent(object.atMs, elapsedMs, windowMs)
          const previousY = previousVisible.get(object.atMs)
          if (previousY !== undefined) expect(y).toBeGreaterThanOrEqual(previousY - 0.001)
          visible.set(object.atMs, y)
        }

        previousWindowMs = windowMs
        previousVisible = visible
      }
    }
  })

  it('caps large-track previews, falls back for invalid measurements, and includes the top-edge half-row', () => {
    const largeTrack = { trackHeightPx: 1_000_000, gateRowPx: 10, bonusPx: 10 }
    expect(trackPreviewWindowMs(ROUND_MS, largeTrack)).toBe(MAX_TRACK_PREVIEW_MS)
    expect(trackPreviewWindowMs(0, null)).toBe(MAX_TRACK_PREVIEW_MS)
    expect(trackPreviewWindowMs(0, { ...largeTrack, gateRowPx: 0 })).toBe(MAX_TRACK_PREVIEW_MS)

    const metrics = metricCases[0]
    const windowMs = trackPreviewWindowMs(20_000, metrics)
    const halfHeightRatio = metrics.bonusPx / (2 * metrics.trackHeightPx * RUNNER_TRACK_PERCENT / 100)
    expect(isInTrackPreview(20_000 + windowMs * (1 + halfHeightRatio), 20_000, windowMs, metrics.bonusPx, metrics)).toBe(true)
    expect(isInTrackPreview(20_001 + windowMs * (1 + halfHeightRatio), 20_000, windowMs, metrics.bonusPx, metrics)).toBe(false)
    expect(trackPositionPercent(4_000, 4_000, windowMs)).toBe(RUNNER_TRACK_PERCENT)
  })
})

describe('presentation helpers', () => {
  it('labels each countdown beat and the GO window', () => {
    expect(COUNTDOWN_MS).toBe(3_000)
    expect([3_000, 2_000, 1_000, 0, -700, -701].map(countdownLabel)).toEqual([
      '3', '2', '1', 'GO', 'GO', null,
    ])
  })

  it('increases displayed speed at every stage and identifies new records', () => {
    expect([0, 10_000, 20_000, 30_000, 40_000].map(stageSpeed)).toEqual([1, 1.2, 1.45, 1.75, 2.1])
    expect(isPersonalRecord(501, 500)).toBe(true)
    expect(isPersonalRecord(500, 500)).toBe(false)
    expect(isPersonalRecord(0, 0)).toBe(false)
  })
})

describe('lane movement and restart', () => {
  it('keeps the runner within the first and last lanes', () => {
    let state = startRound()
    state = moveLane(state, -1, 0)
    state = moveLane(state, -1, 1)
    expect(state.lane).toBe(0)

    state = moveLane(state, 1, 2)
    state = moveLane(state, 1, 3)
    state = moveLane(state, 1, 4)
    expect(state.lane).toBe(2)
  })

  it('ignores repeated and unrelated keys', () => {
    expect(keyToDirection('ArrowLeft', true)).toBeNull()
    expect(keyToDirection('ArrowRight', false)).toBe(1)
    expect(keyToDirection('Space', false)).toBeNull()
  })

  it('starts a fresh round with the centre lane, timer, score, and course reset', () => {
    const ended = advanceTo(playPerfectCourse(), ROUND_MS)
    const restarted = startRound()

    expect(ended.phase).toBe('ended')
    expect(restarted).toEqual({
      ...createInitialState(),
      phase: 'running',
    })
  })
})