import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  advanceTo, createRoundReplay, FINISH_MS, insertInput, moveLane, replayRound, ROUND_MS,
  startRound, unnecessaryLaneChanges, type LaneInput,
} from './game'
import { GhostResultPanel } from './GhostRival'
import { comparePerformance, compareRuns } from './ranking'
import { raceReport } from './performance'
import { routeInputs } from './raceFixture'
import { eventSound } from './useRoundFeedback'

const route = routeInputs(180, true)
const perfect = replayRound(route, ROUND_MS)

describe('finish and feedback', () => {
  it('accepts the final approach but ignores changes from the exact crossing onwards', () => {
    const approach = replayRound(route, FINISH_MS - 1)
    expect(moveLane(approach, 1, FINISH_MS - 0.1).lane).toBe(1)
    for (const atMs of [FINISH_MS, FINISH_MS + 1, ROUND_MS - 1]) {
      const finish = moveLane(approach, 1, atMs)
      expect(finish.phase).toBe('running')
      expect(advanceTo(finish, ROUND_MS)).toEqual(perfect)
      expect(unnecessaryLaneChanges(finish)).toBe(0)
    }
    expect(replayRound([{ atMs: FINISH_MS + 1, direction: 1 }], ROUND_MS).laneChanges).toBe(0)
  })

  it('awards S+ only for the full score and skips the optional miss sound', () => {
    const skip = replayRound(routeInputs(180, true, false), ROUND_MS)
    expect(skip.score).toBe(7650)
    expect(raceReport(skip).grade).toBe('S')
    expect(eventSound(skip.events.find(e => e.atMs === 41_850)!)).toBeNull()
    expect(eventSound(perfect.events.find(e => e.atMs === 41_850)!)).toBe('bonus')
    expect(eventSound(perfect.events[perfect.events.length - 1])).toBe('finishGate')
    expect(eventSound(replayRound([], 5000).events[1])).toBe('miss')
  })

  it('coaches re-entry when the runner stays left from Split to Precision', () => {
    const game = replayRound(route.filter(i => i.atMs < 20_900 || i.atMs > 21_820), ROUND_MS)
    expect(game.gatesCleared).toBe(30)
    expect(raceReport(game)).toMatchObject({ early: 0, perfect: 8, tip: expect.stringMatching(/22s.*Switch back/) })
  })

  it('ties an equal ghost without changing leaderboard order or efficiency tiebreaks', () => {
    const ghost = { initials: 'ACE', score: perfect.score, inputs: route, unnecessaryLaneChanges: 0, recordedAt: '2026-12-01T12:00:00Z' }
    const current = { ...ghost, recordedAt: '2026-12-01T12:01:00Z' }
    expect(compareRuns(current, ghost)).toBeGreaterThan(0)
    expect(comparePerformance(current, ghost)).toBe(0)
    expect(comparePerformance({ ...current, unnecessaryLaneChanges: 1 }, ghost)).toBeGreaterThan(0)
    expect(renderToStaticMarkup(<GhostResultPanel ghost={ghost} gap={{ status: 'tie', points: 0 }}
      ghostRecord={false} ranking={comparePerformance(current, ghost)} saveWarning={false} />)).toContain('TIED WITH ACE')
  })
})

describe('incremental replay', () => {
  function reference(inputs: readonly LaneInput[], elapsedMs: number) {
    const state = inputs.filter(i => i.atMs <= elapsedMs)
      .reduce((s, i) => moveLane(s, i.direction, i.atMs), startRound())
    return advanceTo(state, elapsedMs)
  }

  it('matches direct scoring through frame drops, countdown restarts, and appended input', () => {
    const replay = createRoundReplay()
    for (const inputs of [route, routeInputs(80, false), routeInputs(350, true, false)]) {
      for (let t = 0; t < ROUND_MS; t += 487) {
        const available = inputs.filter(i => i.atMs <= t)
        expect(replay(available, t)).toEqual(reference(inputs, t))
      }
      expect(replay(inputs, ROUND_MS)).toEqual(reference(inputs, ROUND_MS))
    }
  })

  it('reuses scored events until an input or seek changes their history', () => {
    const replay = createRoundReplay()
    const original: LaneInput[] = [{ atMs: 5100, direction: 1 }]
    const first = replay(original, 5150)
    expect(replay(original, 5200).events).toBe(first.events)
    const corrected = insertInput(original, { atMs: 4999, direction: -1 })
    expect(replay(corrected, 5300)).toEqual(reference(corrected, 5300))
    expect(replay(corrected, 4900)).toEqual(reference(corrected, 4900))
    expect(replay(corrected, ROUND_MS)).toEqual(reference(corrected, ROUND_MS))
    expect(replayRound([...corrected].reverse(), ROUND_MS)).toEqual(reference(corrected, ROUND_MS))
  })
})
