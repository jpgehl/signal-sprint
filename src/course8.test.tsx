import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  COURSE, MAX_SCORE, OVERDRIVE_START_MS, ROUND_MS, SPLIT_POINTS, replayRound, unnecessaryLaneChanges,
} from './game'
import { CHECKPOINTS, checkpointGap } from './ghost'
import { CheckpointRecap } from './GhostRival'
import { raceGrade, raceReport } from './performance'
import { routeInputs } from './raceFixture'
import { attractDemoState } from './attract'

const bestInputs = routeInputs(180, true)
const best = replayRound(bestInputs, ROUND_MS)
const safe = replayRound(routeInputs(180, false), ROUND_MS)

describe('course 8', () => {
  it('reaches the ceiling using separated presses and the final risk detour', () => {
    expect(MAX_SCORE).toBe(7800)
    expect(best).toMatchObject({ gatesCleared: 30, combo: 30, score: MAX_SCORE, laneChanges: 55, bonusPoints: 750 })
    expect(unnecessaryLaneChanges(best)).toBe(0)
    expect(Math.min(...bestInputs.slice(1).map((input, index) => input.atMs - bestInputs[index].atMs))).toBeGreaterThanOrEqual(150)
    expect(bestInputs.filter(input => input.atMs >= OVERDRIVE_START_MS)).toHaveLength(11)
    const skip = replayRound(routeInputs(180, true, false), ROUND_MS)
    expect(skip).toMatchObject({ laneChanges: 53, score: MAX_SCORE - 150, combo: 30 })
    expect(attractDemoState(ROUND_MS)).toMatchObject({ combo: 30, bonusPoints: 750 })
  })

  it('requires a continuous 500 ms hold on each Deep Lock and ignores wall bumps', () => {
    const locks = COURSE.filter(g => g.type === 'deep-lock')
    expect(locks.map(g => g.atMs)).toEqual([23500, 32950, 37550])
    for (const gate of locks) {
      const direction = gate.safeLane === 0 ? -1 : 1
      const crossing = (ms: number) => {
        const state = replayRound([
          { atMs: gate.atMs - 900, direction },
          { atMs: gate.atMs - 620, direction: direction === 1 ? -1 : 1 },
          { atMs: gate.atMs - ms, direction },
          { atMs: gate.atMs - 70, direction },
        ], gate.atMs)
        return state.events[state.events.length - 1]
      }
      expect(crossing(499)).toMatchObject({ success: false, shortHold: true, combo: 0 })
      expect(crossing(500)).toMatchObject({ success: true })
    }
  })

  it('awards one flat risk premium, accepts safe clears and rejects the third lane', () => {
    expect(safe.score).toBe(MAX_SCORE - 2 * SPLIT_POINTS)
    expect(safe.bestCombo).toBe(30)
    expect(safe.events.filter(e => e.splitRoute === 'safe')).toHaveLength(2)
    const splits = best.events.filter(e => e.splitRoute === 'risk')
    expect(splits.map(e => [e.atMs, e.lane, e.points])).toEqual([[15500, 2, 300], [20500, 0, 300]])
    for (const split of splits) {
      const miss = replayRound([{ atMs: split.atMs - 500, direction: split.lane === 0 ? 1 : -1 }], split.atMs)
      expect(miss.events[miss.events.length - 1]).toMatchObject({ gateType: 'split', success: false, points: 0 })
    }
  })
})

describe('race grades and duels', () => {
  it('uses unrounded scores at every grade boundary', () => {
    for (const [mark, grade, below] of [
      [100, 'S+', 'S'], [95, 'S', 'A'], [85, 'A', 'B'], [70, 'B', 'C'], [50, 'C', 'D'],
    ] as const) {
      expect(raceGrade(MAX_SCORE * mark / 100)).toBe(grade)
      expect(raceGrade(MAX_SCORE * mark / 100 - 1)).toBe(below)
    }
  })

  it('separates timing quality, route choice and missed signals from full clears', () => {
    expect(raceReport(best)).toMatchObject({ grade: 'S+', remaining: 0, perfect: 9, risk: 2, signals: 5 })
    expect(raceReport(safe)).toMatchObject({ grade: 'S', remaining: 200, risk: 0, tip: expect.stringContaining('Split') })
    const great = raceReport(replayRound(routeInputs(350, true), ROUND_MS))
    expect(great).toMatchObject({ great: 9, remaining: 450, tip: expect.stringContaining('later') })
    expect(raceReport(replayRound(routeInputs(80, true), ROUND_MS)).tip).toContain('earlier')
    expect(raceReport(replayRound(routeInputs(180, true, false), ROUND_MS)).tip).toContain('41.85s')
    const delayed = bestInputs.map(input => input.atMs === 22900 ? { ...input, atMs: 23100 } : input)
    expect(raceReport(replayRound(delayed, ROUND_MS)).tip).toContain('500 ms')
  })

  it('freezes checkpoint scores at crossing time and includes the full-clear bonus at the finish', () => {
    const rival = replayRound([], ROUND_MS)
    for (const mark of [...CHECKPOINTS, ROUND_MS]) {
      const gap = checkpointGap(best.events, rival.events, mark)
      expect(gap).toBe(replayRound(bestInputs, mark).score - replayRound([], mark).score)
      expect(checkpointGap(rival.events, best.events, mark)).toBe(-gap)
    }
    expect(CHECKPOINTS.map(mark => checkpointGap(best.events, safe.events, mark))).toEqual([0, 100, 200, 200])
    const html = renderToStaticMarkup(<CheckpointRecap player={best.events} rival={safe.events} initials="ACE" />)
    expect(html).toContain('20 seconds, +100 AHEAD')
    expect(html).toContain('45 seconds, +200 AHEAD')
  })
})
