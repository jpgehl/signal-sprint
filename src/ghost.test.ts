import { describe, expect, it } from 'vitest'
import { routeInputs as perfectInputs } from './raceFixture'
import { COURSE, COURSE_VERSION, replayRound, ROUND_MS, unnecessaryLaneChanges, type LaneInput, type RoundEvent } from './game'
import {
  advanceLeadTracker,
  compareGhostRuns,
  compareWithGhost,
  clearGhost,
  formatGhostGap,
  ghostDuelStats,
  ghostRunSummary,
  ghostStateAt,
  GHOST_STORAGE_KEY,
  INITIAL_LEAD_TRACKER,
  leadChanges,
  loadGhost,
  recordGap,
  saveGhostIfRecord,
  type GhostRun,
} from './ghost'
import type { StorageLike } from './leaderboard'
import { courseStorageKey } from './storageKeys'

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>()

  getItem(key: string): string | null {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value)
  }
}

class FailingStorage implements StorageLike {
  constructor(private readonly existingValue: string | null, private readonly silentlyIgnore = false) {}

  getItem(key: string): string | null {
    return key === GHOST_STORAGE_KEY ? this.existingValue : null
  }

  setItem(): void {
    if (!this.silentlyIgnore) throw new Error('Storage write blocked')
  }
}

function ghost(initials: string, inputs: readonly LaneInput[] = perfectInputs()): GhostRun {
  const game = replayRound(inputs, ROUND_MS)
  return {
    initials,
    score: game.score,
    inputs,
    recordedAt: '2026-12-13T12:00:00.000Z',
    unnecessaryLaneChanges: unnecessaryLaneChanges(game),
  }
}

function roundEvent(atMs: number, points: number, perfectRun = false): RoundEvent {
  return { type: 'gate', atMs, lane: 1, success: points > 0, points, combo: 1, perfectRun }
}

describe('ghost rival', () => {
  it('persists valid runs and recomputes their score from the replay inputs', () => {
    const storage = new MemoryStorage()
    const candidate = ghost('ACE')

    expect(saveGhostIfRecord(candidate, storage)).toEqual({ ghost: candidate, saved: true, failed: false })
    expect(loadGhost(storage)).toEqual(candidate)

    storage.setItem(GHOST_STORAGE_KEY, JSON.stringify({ ...candidate, score: candidate.score + 1 }))
    expect(loadGhost(storage)).toBeNull()
  })

  it('does not load ghosts from legacy or another course version', () => {
    const storage = new MemoryStorage()
    const candidate = ghost('ACE')

    storage.setItem('signal-sprint-ghost-v1', JSON.stringify(candidate))
    storage.setItem(courseStorageKey('ghost', COURSE_VERSION - 1), JSON.stringify(candidate))

    expect(loadGhost(storage)).toBeNull()
    expect(GHOST_STORAGE_KEY).toBe(courseStorageKey('ghost', COURSE_VERSION))
  })

  it('rejects malformed, unordered, and out-of-round inputs', () => {
    const storage = new MemoryStorage()
    const candidate = ghost('ACE', [])
    const invalidRuns = [
      { ...candidate, initials: 'TOOLONG' },
      { ...candidate, inputs: [{ atMs: 1, direction: 0 }] },
      { ...candidate, inputs: [{ atMs: ROUND_MS + 1, direction: 1 }] },
      { ...candidate, inputs: [{ atMs: 2, direction: 1 }, { atMs: 1, direction: -1 }] },
    ]

    for (const invalid of invalidRuns) {
      storage.setItem(GHOST_STORAGE_KEY, JSON.stringify(invalid))
      expect(loadGhost(storage)).toBeNull()
    }
    storage.setItem(GHOST_STORAGE_KEY, '{bad json')
    expect(loadGhost(storage)).toBeNull()
  })

  it('replaces a tied-score ghost when the run uses fewer unnecessary moves', () => {
    const storage = new MemoryStorage()
    const efficientInputs = perfectInputs()
    const inefficient = ghost('ACE', [
      { atMs: 100, direction: -1 },
      { atMs: 200, direction: 1 },
      ...efficientInputs,
    ])
    const efficient = ghost('PRO', efficientInputs)
    const tied = { ...efficient, initials: 'TIE', recordedAt: '2026-12-13T12:01:00.000Z' }

    expect(inefficient.score).toBe(efficient.score)
    expect(inefficient.unnecessaryLaneChanges).toBe(efficient.unnecessaryLaneChanges + 2)
    expect(compareGhostRuns(efficient, inefficient)).toBeLessThan(0)
    expect(saveGhostIfRecord(inefficient, storage).saved).toBe(true)
    expect(saveGhostIfRecord(efficient, storage).saved).toBe(true)
    expect(saveGhostIfRecord(tied, storage).saved).toBe(false)
    expect(loadGhost(storage)?.initials).toBe('PRO')
  })

  it('keeps the earlier ghost when score and efficiency are tied, but replaces it for a higher score', () => {
    const storage = new MemoryStorage()
    const first = ghost('ACE', [])
    const tied = { ...first, initials: 'TIE', recordedAt: '2026-12-13T12:01:00.000Z' }
    const better = ghost('PRO')

    expect(saveGhostIfRecord(first, storage).saved).toBe(true)
    expect(saveGhostIfRecord(tied, storage).saved).toBe(false)
    expect(loadGhost(storage)?.initials).toBe('ACE')
    expect(saveGhostIfRecord(better, storage).saved).toBe(true)
    expect(loadGhost(storage)?.initials).toBe('PRO')
  })

  it('reports blocked and silently ignored record writes and keeps the stored ghost', () => {
    const previous = ghost('ACE', [])
    const candidate = ghost('PRO')
    const storedGhost = JSON.stringify(previous)

    expect(saveGhostIfRecord(candidate, new FailingStorage(storedGhost))).toEqual({
      ghost: previous,
      saved: false,
      failed: true,
    })
    expect(saveGhostIfRecord(candidate, new FailingStorage(storedGhost, true))).toEqual({
      ghost: previous,
      saved: false,
      failed: true,
    })
  })

  it('does not mark a non-record attempt as a save failure', () => {
    const existing = ghost('ACE')
    const candidate = { ...existing, initials: 'TIE' }
    const storage = new MemoryStorage()
    storage.setItem(GHOST_STORAGE_KEY, JSON.stringify(existing))

    expect(saveGhostIfRecord(candidate, storage)).toEqual({ ghost: existing, saved: false, failed: false })
  })

  it('does not claim to save when local storage is unavailable', () => {
    expect(saveGhostIfRecord(ghost('ACE'))).toEqual({ ghost: null, saved: false, failed: true })
  })

  it('reports when a ghost cannot be cleared from storage', () => {
    expect(clearGhost(new FailingStorage(JSON.stringify(ghost('ACE'))))).toBe(false)
  })

  it('replays the rival at elapsed time and compares live scores', () => {
    const rival = ghost('ACE')
    const atTime = 23_500
    const expected = replayRound(rival.inputs, atTime)

    expect(ghostStateAt(rival, atTime)).toEqual(expected)
    expect(ghostStateAt(rival, ROUND_MS + 1).score).toBe(rival.score)
    expect(compareWithGhost(replayRound([], 9_000), replayRound([], 1_000))).toEqual({ diff: 200, leader: 'player' })
    expect(compareWithGhost(expected, expected)).toEqual({ diff: 0, leader: 'tie' })
    expect(compareWithGhost(
      replayRound([], 9_000),
      replayRound([{ atMs: 100, direction: -1 }, { atMs: 200, direction: 1 }], 9_000),
    )).toEqual({ diff: 0, leader: 'tie' })
  })

  it('summarizes the full ghost replay and formats live gaps', () => {
    const rival = ghost('ACE')
    const replay = ghostStateAt(rival, ROUND_MS)

    expect(ghostRunSummary(rival)).toEqual({
      initials: 'ACE',
      score: replay.score,
      gatesCleared: replay.gatesCleared,
      totalGates: COURSE.length,
      bonusesCollected: replay.events.filter((event) => event.type === 'bonus' && event.success).length,
    })
    expect(formatGhostGap(150)).toEqual({ label: '+150 AHEAD', tone: 'ahead' })
    expect(formatGhostGap(-200)).toEqual({ label: '200 BEHIND', tone: 'behind' })
    expect(formatGhostGap(0)).toEqual({ label: 'LEVEL', tone: 'level' })
  })

  it('detects overtakes and lost leads at the exact scoring event times', () => {
    const playerEvents = [roundEvent(1_000, 100), roundEvent(3_000, 200)]
    const rivalEvents = [roundEvent(2_000, 200)]

    expect(leadChanges(playerEvents, rivalEvents)).toEqual([
      { atMs: 1_000, type: 'overtake' },
      { atMs: 2_000, type: 'lead-lost' },
      { atMs: 3_000, type: 'overtake' },
    ])
    expect(leadChanges(playerEvents, playerEvents)).toEqual([])
    expect(leadChanges([roundEvent(1_000, 0, true)], [])).toEqual([{ atMs: 1_000, type: 'overtake' }])
    expect(leadChanges(
      [roundEvent(1_000, 100), roundEvent(1_000, 100)],
      [roundEvent(1_000, 200)],
    )).toEqual([])
  })

  it('summarizes completed duel overtakes and collected bonuses', () => {
    const playerEvents: RoundEvent[] = [
      roundEvent(1_000, 100),
      { type: 'bonus', atMs: 1_500, lane: 0, success: true, points: 50, combo: 1, perfectRun: false },
      roundEvent(3_000, 200),
    ]
    const rivalEvents: RoundEvent[] = [
      roundEvent(2_000, 200),
      { type: 'bonus', atMs: 2_500, lane: 2, success: true, points: 50, combo: 2, perfectRun: false },
    ]

    expect(ghostDuelStats(playerEvents, rivalEvents)).toEqual({
      overtakes: leadChanges(playerEvents, rivalEvents).filter((change) => change.type === 'overtake').length,
      playerBonuses: 1,
      rivalBonuses: 1,
    })
  })

  it('treats a return to level scores as a tie, not a lost lead', () => {
    expect(leadChanges([roundEvent(1_000, 100)], [roundEvent(2_000, 100)])).toEqual([
      { atMs: 1_000, type: 'overtake' },
    ])
    expect(leadChanges([roundEvent(1_000, 100)], [roundEvent(2_000, 100), roundEvent(3_000, 100)])).toEqual([
      { atMs: 1_000, type: 'overtake' },
      { atMs: 3_000, type: 'lead-lost' },
    ])
    expect(leadChanges([], [roundEvent(1_000, 100)])).toEqual([])
  })

  it('clears live lead announcements when the scores become level', () => {
    const ahead = advanceLeadTracker(INITIAL_LEAD_TRACKER, 'player')
    expect(ahead.cue).toBe('overtake')

    const level = advanceLeadTracker(ahead.tracker, 'tie')
    expect(level.cue).toBe('clear')
    expect(advanceLeadTracker(level.tracker, 'tie').cue).toBeNull()

    const behind = advanceLeadTracker(level.tracker, 'ghost')
    expect(behind.cue).toBe('lead-lost')
    const levelAgain = advanceLeadTracker(behind.tracker, 'tie')
    expect(levelAgain.cue).toBe('clear')
    expect(advanceLeadTracker(levelAgain.tracker, 'ghost').cue).toBe('clear')
    expect(advanceLeadTracker(INITIAL_LEAD_TRACKER, 'ghost').cue).toBe('clear')
    expect(advanceLeadTracker(levelAgain.tracker, 'player').cue).toBe('overtake')
  })

  it('does not report overtakes for identical perfect runs with different movement timings', () => {
    const playerInputs = perfectInputs(400)
    const rivalInputs = perfectInputs(350)
    const player = replayRound(playerInputs, ROUND_MS)
    const rival = replayRound(rivalInputs, ROUND_MS)

    expect(player.score).toBe(7_150)
    expect(rival.score).toBe(player.score)
    expect(player.laneChanges).toBe(51)
    expect(rival.laneChanges).toBe(player.laneChanges)
    expect(unnecessaryLaneChanges(player)).toBe(0)
    expect(unnecessaryLaneChanges(rival)).toBe(0)
    expect(leadChanges(player.events, rival.events)).toEqual([])

    for (let atMs = 0; atMs <= ROUND_MS; atMs += 100) {
      expect(compareWithGhost(replayRound(playerInputs, atMs), replayRound(rivalInputs, atMs)))
        .toEqual({ diff: 0, leader: 'tie' })
    }
  })

  it('reports the points ahead, short, or tied against the record', () => {
    expect(recordGap(1_200, 1_000)).toEqual({ points: 200, status: 'record' })
    expect(recordGap(800, 1_000)).toEqual({ points: 200, status: 'short' })
    expect(recordGap(1_000, 1_000)).toEqual({ points: 0, status: 'tie' })
  })
})