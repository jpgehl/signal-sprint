import { describe, expect, it } from 'vitest'
import { BONUSES, BONUS_POINTS, comboMultiplier, COURSE, GATE_POINTS, PERFECT_RUN_POINTS, PRECISION_PERFECT_POINTS, ROUND_MS, type RoundEvent } from './game'
import { raceTimeline, timelineInsights } from './timeline'

function timelineEvents(missedGates: number[] = [], missedBonuses: number[] = []): RoundEvent[] {
  const targets = [
    ...COURSE.map((gate, index) => ({ type: 'gate' as const, number: index + 1, atMs: gate.atMs, gateType: gate.type })),
    ...BONUSES.map((bonus, index) => ({ type: 'bonus' as const, number: index + 1, atMs: bonus.atMs })),
  ].sort((a, b) => a.atMs - b.atMs)
  let combo = 0

  return targets.map((target) => {
    const success = target.type === 'bonus'
      ? !missedBonuses.includes(target.number)
      : !missedGates.includes(target.number)
    if (target.type === 'gate') combo = success ? combo + 1 : 0
    const precisionRating = target.type === 'gate' && target.gateType === 'precision'
      ? success ? 'perfect' as const : 'miss' as const
      : undefined
    const precisionBonus = precisionRating === 'perfect' ? PRECISION_PERFECT_POINTS : 0
    return {
      type: target.type,
      atMs: target.atMs,
      lane: 1,
      success,
      points: success
        ? target.type === 'bonus'
          ? BONUS_POINTS
          : GATE_POINTS * comboMultiplier(combo) + precisionBonus
        : 0,
      combo,
      perfectRun: target.type === 'gate' && target.number === COURSE.length && success && missedGates.length === 0,
      ...(target.type === 'gate' && {
        gateType: target.gateType,
        precisionBonus,
        ...(precisionRating && { precisionRating }),
      }),
    }
  })
}

describe('race timeline', () => {
  it('marks missed gates 6, 15, and 23, calculates accuracy, and explains the longest combo loss', () => {
    const timeline = raceTimeline(timelineEvents([6, 15, 23]))
    const gates = timeline.markers.filter((marker) => marker.type === 'gate')

    expect(timeline.markers).toHaveLength(COURSE.length + BONUSES.length)
    expect(gates.map(({ number }) => number)).toEqual(Array.from({ length: COURSE.length }, (_, index) => index + 1))
    expect(timeline.markers.map(({ atMs }) => atMs)).toEqual(
      [...COURSE.map(({ atMs }) => atMs), ...BONUSES.map(({ atMs }) => atMs)].sort((a, b) => a - b),
    )
    expect(gates.find((marker) => marker.number === 6)).toMatchObject({ success: false, points: 0 })
    expect(gates.find((marker) => marker.number === 15)).toMatchObject({ success: false, points: 0 })
    expect(timeline.gatesCleared).toBe(COURSE.length - 3)
    expect(timeline.totalGates).toBe(COURSE.length)
    expect(timeline.accuracyPercent).toBe(90)
    expect(timeline.longestCombo).toEqual({ length: 8, lostAtGate: 15 })
    expect(timeline.gatesToPerfect).toBe(3)
    expect(timelineInsights(timeline)).toContain('You lost your longest combo at gate 15.')
    expect(timelineInsights(timeline)).toContain('Clear three more gates to earn the full-clear bonus.')
  })

  it('shows a perfect run and records all collected bonus signals', () => {
    const timeline = raceTimeline(timelineEvents())

    expect(timeline.accuracyPercent).toBe(100)
    expect(timeline.bonusesCollected).toBe(BONUSES.length)
    expect(timeline.totalBonuses).toBe(BONUSES.length)
    expect(timeline.markers.find((marker) => marker.type === 'gate' && marker.number === COURSE.length)?.points)
      .toBe(200 + PRECISION_PERFECT_POINTS + PERFECT_RUN_POINTS)
    expect(timeline.markers.find((marker) => marker.type === 'gate' && marker.number === 1)?.gateType).toBe('normal')
    expect(timeline.markers.find((marker) => marker.type === 'gate' && marker.number === 4)?.gateType).toBe('lock')
    expect(timeline.markers.find((marker) => marker.type === 'gate' && marker.number === 9)?.gateType).toBe('precision')
    expect(timeline.markers.find((marker) => marker.type === 'gate' && marker.number === 9)?.precisionRating).toBe('perfect')
    expect(timeline.gatesToPerfect).toBe(0)
    expect(timeline.longestCombo).toEqual({ length: COURSE.length, lostAtGate: null })
    expect(timelineInsights(timeline)).toContain('Your longest combo ran to the finish.')
    expect(timelineInsights(timeline)).toContain('Full clear! You earned the 250-point gate bonus.')
  })

  it('uses singular wording for one remaining gate and the first streak in a tie', () => {
    const timeline = raceTimeline(timelineEvents([1]))
    expect(timeline.gatesToPerfect).toBe(1)
    expect(timeline.longestCombo).toEqual({ length: COURSE.length - 1, lostAtGate: null })
    expect(timelineInsights(timeline)).toContain('Clear one more gate to earn the full-clear bonus.')
    expect(timelineInsights(raceTimeline(timelineEvents([], [1])))).toContain('You missed one bonus signal.')

    const tiedTimeline = raceTimeline(timelineEvents([3, 6, 9, 12, 15, 18, 21, 24, 27, 30]))
    expect(tiedTimeline.longestCombo).toEqual({ length: 2, lostAtGate: 3 })
  })

  it('keeps gate numbering independent of bonus markers and positions events on the 45-second axis', () => {
    const timeline = raceTimeline(timelineEvents())
    const bonus = timeline.markers.find((marker) => marker.type === 'bonus' && marker.number === 1)!
    const lastGate = timeline.markers.find((marker) => marker.type === 'gate' && marker.number === COURSE.length)!

    expect(bonus.atMs).toBe(BONUSES[0].atMs)
    expect(bonus.positionPercent).toBe(BONUSES[0].atMs / ROUND_MS)
    expect(lastGate.positionPercent).toBe(COURSE[COURSE.length - 1].atMs / ROUND_MS)
    expect(timeline.markers.filter((marker) => marker.type === 'bonus').map(({ number }) => number))
      .toEqual(Array.from({ length: BONUSES.length }, (_, index) => index + 1))
  })

  it('reports an empty run without inventing a combo loss', () => {
    const timeline = raceTimeline(timelineEvents(COURSE.map((_, index) => index + 1)))
    const insights = timelineInsights(timeline)

    expect(timeline.gatesCleared).toBe(0)
    expect(timeline.accuracyPercent).toBe(0)
    expect(timeline.longestCombo).toEqual({ length: 0, lostAtGate: null })
    expect(insights).toContain('No gates cleared this run.')
    expect(insights.some((insight) => insight.includes('longest combo'))).toBe(false)
  })
})