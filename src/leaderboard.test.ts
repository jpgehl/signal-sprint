import { describe, expect, it } from 'vitest'
import { COURSE, COURSE_VERSION, replayRound, ROUND_MS } from './game'
import { loadGhost, saveGhostIfRecord } from './ghost'
import {
  addLeaderboardEntry,
  boardStanding,
  dailyChampion,
  hasLeaderboardRecords,
  isValidInitials,
  isMoreEfficientRun,
  loadLeaderboard,
  loadLeaderboardSnapshot,
  MAX_STORED_ENTRIES,
  msUntilNextLocalDay,
  mostEfficientRun,
  normalizeInitials,
  photoFinishRival,
  personalBest,
  rankEntries,
  recordLeaderboardRun,
  rankOf,
  resetLeaderboard,
  saveLeaderboard,
  snapshotDailyChampion,
  snapshotPersonalBest,
  snapshotPersonalBestEntry,
  topPlayers,
  topScores,
  type LeaderboardEntry,
  type StorageLike,
} from './leaderboard'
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

class ThrowingStorage implements StorageLike {
  constructor(private readonly existing: StorageLike) {}

  getItem(key: string): string | null {
    return this.existing.getItem(key)
  }

  setItem(): void {
    throw new Error('Storage write blocked')
  }
}

class IgnoringStorage implements StorageLike {
  constructor(private readonly existing: StorageLike) {}

  getItem(key: string): string | null {
    return this.existing.getItem(key)
  }

  setItem(): void {
    // Simulate storage that accepts a write without persisting it.
  }
}

function entry(
  id: string,
  initials: string,
  score: number,
  recordedAt: string,
  efficiency?: { laneChanges?: number; unnecessaryLaneChanges?: number; gatesCleared?: number },
): LeaderboardEntry {
  return {
    id,
    initials,
    score,
    gatesCleared: efficiency?.gatesCleared ?? COURSE.length,
    bonusPoints: 50,
    bestCombo: 5,
    recordedAt,
    ...(efficiency?.laneChanges === undefined ? {} : { laneChanges: efficiency.laneChanges }),
    ...(efficiency?.unnecessaryLaneChanges === undefined ? {} : { unnecessaryLaneChanges: efficiency.unnecessaryLaneChanges }),
  }
}

function ghostRun() {
  const game = replayRound([], ROUND_MS)
  return {
    initials: 'ABC',
    score: game.score,
    inputs: [],
    recordedAt: '2026-12-13T12:00:00.000Z',
    unnecessaryLaneChanges: 0,
  }
}

describe('leaderboard', () => {
  it('normalizes and validates three-character initials', () => {
    expect(normalizeInitials('a-b 9x!')).toBe('AB9')
    expect(normalizeInitials('qwerty')).toBe('QWE')
    expect(isValidInitials('A0Z')).toBe(true)
    expect(isValidInitials('AB')).toBe(false)
    expect(isValidInitials('A-1')).toBe(false)
  })

  it('ranks higher scores first and earlier ties ahead', () => {
    const scores = [
      entry('later', 'BBB', 500, '2026-12-13T12:01:00.000Z'),
      entry('high', 'CCC', 700, '2026-12-13T12:00:00.000Z'),
      entry('earlier', 'AAA', 500, '2026-12-13T12:00:00.000Z'),
    ]
    expect(rankEntries(scores).map(({ id }) => id)).toEqual(['high', 'earlier', 'later'])
    expect(topScores(scores, 2).map(({ id }) => id)).toEqual(['high', 'earlier'])
    expect(topScores([...scores, ...Array.from({ length: 10 }, (_, index) => entry(`extra-${index}`, 'DDD', 400 - index, '2026-12-13T12:00:00.000Z'))])).toHaveLength(10)
    expect(rankOf(scores, 'later')).toBe(3)
    expect(rankOf(scores, 'missing')).toBeNull()
  })

  it('lists each player once with their best run, unlike top runs', () => {
    const scores = [
      entry('ace-1', 'ACE', 900, '2026-12-13T10:00:00.000Z'),
      entry('ace-2', 'ACE', 800, '2026-12-13T11:00:00.000Z'),
      entry('ace-3', 'ACE', 700, '2026-12-13T12:00:00.000Z'),
      entry('bob-1', 'BOB', 600, '2026-12-13T10:00:00.000Z'),
      entry('jet-1', 'JET', 500, '2026-12-13T10:00:00.000Z'),
    ]

    expect(topScores(scores, 3).map(({ id }) => id)).toEqual(['ace-1', 'ace-2', 'ace-3'])
    expect(topPlayers(scores, 3).map(({ id }) => id)).toEqual(['ace-1', 'bob-1', 'jet-1'])
    expect(topPlayers(scores, 2).map(({ initials }) => initials)).toEqual(['ACE', 'BOB'])
    expect(topPlayers([], 5)).toEqual([])
  })

  it('uses fewer unnecessary moves before timestamp for equal scores, with legacy runs last', () => {
    const scores = [
      entry('legacy', 'AAA', 800, '2026-12-13T10:00:00.000Z'),
      entry('more-moves', 'BBB', 800, '2026-12-13T09:00:00.000Z', { laneChanges: 8, unnecessaryLaneChanges: 3 }),
      entry('efficient-later', 'CCC', 800, '2026-12-13T11:00:00.000Z', { laneChanges: 5, unnecessaryLaneChanges: 1 }),
      entry('efficient-earlier', 'DDD', 800, '2026-12-13T10:30:00.000Z', { laneChanges: 5, unnecessaryLaneChanges: 1 }),
      entry('higher', 'EEE', 900, '2026-12-13T12:00:00.000Z', { laneChanges: 5, unnecessaryLaneChanges: 5 }),
    ]

    expect(rankEntries(scores).map(({ id }) => id)).toEqual([
      'higher', 'efficient-earlier', 'efficient-later', 'more-moves', 'legacy',
    ])
  })

  it('finds a run and the adjacent ranked entries for its results summary', () => {
    const scores = [
      entry('behind', 'ACE', 3_700, '2026-12-13T10:00:00.000Z'),
      entry('player', 'JAI', 3_850, '2026-12-13T11:00:00.000Z'),
      entry('ahead', 'BOB', 4_000, '2026-12-13T12:00:00.000Z'),
    ]

    expect(boardStanding(scores, 'player')).toEqual({
      rank: 2,
      total: 3,
      above: { initials: 'BOB', points: 150 },
      below: { initials: 'ACE', points: 150 },
    })
    expect(boardStanding(scores, 'ahead')).toEqual({
      rank: 1,
      total: 3,
      above: null,
      below: { initials: 'JAI', points: 150 },
    })
    expect(boardStanding([scores[1]], 'player')).toEqual({
      rank: 1,
      total: 1,
      above: null,
      below: null,
    })
    expect(boardStanding(scores, 'missing')).toBeNull()
  })

  it('uses photo-finish order to identify the run immediately above', () => {
    const scores = [
      entry('player', 'JAI', 3_850, '2026-12-13T11:00:00.000Z', { laneChanges: 5, unnecessaryLaneChanges: 2 }),
      entry('ahead', 'ACE', 3_850, '2026-12-13T12:00:00.000Z', { laneChanges: 5, unnecessaryLaneChanges: 1 }),
    ]

    expect(boardStanding(scores, 'player')).toMatchObject({
      rank: 2,
      above: { initials: 'ACE', points: 0 },
      below: null,
    })
  })

  it('selects an adjacent same-score rival, preferring the run above', () => {
    const scores = [
      entry('above', 'ACE', 3_850, '2026-12-13T12:00:00.000Z', { laneChanges: 5, unnecessaryLaneChanges: 1 }),
      entry('player', 'JAI', 3_850, '2026-12-13T11:00:00.000Z', { laneChanges: 5, unnecessaryLaneChanges: 2 }),
      entry('below', 'BOB', 3_850, '2026-12-13T10:00:00.000Z', { laneChanges: 5, unnecessaryLaneChanges: 3 }),
    ]

    expect(photoFinishRival(scores, 'player')?.id).toBe('above')
  })

  it('falls back to the adjacent run below and omits unrelated or missing rivals', () => {
    const scores = [
      entry('higher', 'ACE', 4_000, '2026-12-13T12:00:00.000Z'),
      entry('player', 'JAI', 3_850, '2026-12-13T11:00:00.000Z'),
      entry('same-score', 'BOB', 3_850, '2026-12-13T10:00:00.000Z'),
      entry('lower', 'JET', 3_700, '2026-12-13T09:00:00.000Z'),
    ]

    expect(photoFinishRival(scores, 'player')?.id).toBe('same-score')
    expect(photoFinishRival(scores, 'higher')).toBeNull()
    expect(photoFinishRival(scores, 'missing')).toBeNull()
  })

  it('tracks personal best by initials and names only today’s champion', () => {
    const scores = [
      entry('yesterday', 'AAA', 900, '2026-12-12T23:59:00'),
      entry('today', 'BBB', 700, '2026-12-13T10:00:00'),
      entry('today-best', 'CCC', 800, '2026-12-13T11:00:00'),
    ]
    expect(personalBest(scores, 'AAA')).toBe(900)
    expect(personalBest(scores, 'BBB')).toBe(700)
    expect(dailyChampion(scores, new Date('2026-12-13T12:00:00'))?.id).toBe('today-best')
    expect(dailyChampion(scores, new Date('2026-12-14T12:00:00'))).toBeNull()
  })

  it('calculates the delay to the next local midnight', () => {
    expect(msUntilNextLocalDay(new Date(2026, 11, 13, 23, 59, 30))).toBe(30_000)
    expect(msUntilNextLocalDay(new Date(2026, 11, 13, 0, 0, 0))).toBe(24 * 60 * 60 * 1_000)
  })

  it('persists valid entries and ignores malformed data', () => {
    const storage = new MemoryStorage()
    const scores = [entry('one', 'AAA', 500, '2026-12-13T12:00:00.000Z')]
    const storedGhost = ghostRun()
    expect(saveGhostIfRecord(storedGhost, storage).saved).toBe(true)
    expect(loadGhost(storage)).toEqual(storedGhost)
    saveLeaderboard(scores, storage)
    expect(loadLeaderboard(storage)).toEqual(scores)
    expect(addLeaderboardEntry(entry('two', 'BBB', 600, '2026-12-13T12:01:00.000Z'), storage)).toHaveLength(2)

    storage.setItem(courseStorageKey('leaderboard'), '{bad json')
    expect(loadLeaderboard(storage)).toEqual([])
    storage.setItem(courseStorageKey('leaderboard'), JSON.stringify([{ ...scores[0], initials: 'TOO LONG' }]))
    expect(loadLeaderboard(storage)).toEqual([])
  })

  it('does not rank records stored for legacy or another course version', () => {
    const storage = new MemoryStorage()
    const oldRun = entry('old-run', 'ABC', 4_650, '2026-12-13T12:00:00.000Z')
    const previousVersion = COURSE_VERSION - 1
    storage.setItem('signal-sprint-leaderboard-v1', JSON.stringify([oldRun]))
    storage.setItem(courseStorageKey('leaderboard', previousVersion), JSON.stringify([oldRun]))
    storage.setItem(courseStorageKey('personal-bests', previousVersion), JSON.stringify({ ABC: oldRun }))
    storage.setItem(courseStorageKey('daily-champions', previousVersion), JSON.stringify({ '2026-12-13': oldRun }))
    storage.setItem(courseStorageKey('most-efficient', previousVersion), JSON.stringify(oldRun))

    expect(loadLeaderboardSnapshot(storage)).toEqual({
      entries: [],
      personalBests: {},
      dailyChampions: {},
      mostEfficient: null,
    })
  })

  it('keeps only the highest scores within the storage cap', () => {
    const storage = new MemoryStorage()
    const scores = Array.from({ length: MAX_STORED_ENTRIES + 5 }, (_, index) =>
      entry(`entry-${index}`, 'AAA', index, new Date(2026, 11, 13, 12, 0, index).toISOString()))

    saveLeaderboard(scores, storage)
    const stored = loadLeaderboard(storage)
    expect(stored).toHaveLength(MAX_STORED_ENTRIES)
    expect(stored[0].score).toBe(MAX_STORED_ENTRIES + 4)
    expect(stored[stored.length - 1].score).toBe(5)
  })

  it('keeps personal bests and daily champions when a run falls outside the stored top 500', () => {
    const storage = new MemoryStorage()
    const yesterday = new Date(2026, 11, 12, 12).toISOString()
    const today = new Date(2026, 11, 13, 12)
    const previousRuns = Array.from({ length: MAX_STORED_ENTRIES }, (_, index) =>
      entry(`previous-${index}`, `P${String(index).padStart(2, '0')}`.slice(-3), 1_000 + index, yesterday))
    saveLeaderboard(previousRuns, storage)

    const todayRun = entry('today-abc', 'ABC', 800, today.toISOString())
    recordLeaderboardRun(todayRun, storage)
    const snapshot = loadLeaderboardSnapshot(storage)

    expect(snapshot.entries).toHaveLength(MAX_STORED_ENTRIES)
    expect(snapshot.entries.some((stored) => stored.id === todayRun.id)).toBe(false)
    expect(snapshotPersonalBest(snapshot, 'ABC')).toBe(800)
    expect(snapshotDailyChampion(snapshot, today)?.id).toBe(todayRun.id)
  })

  it('updates tied personal bests and daily champions when a run has fewer unnecessary moves', () => {
    const storage = new MemoryStorage()
    const first = entry('first', 'ABC', 800, new Date(2026, 11, 13, 10).toISOString(), {
      laneChanges: 7,
      unnecessaryLaneChanges: 3,
    })
    const photoFinish = entry('photo-finish', 'ABC', 800, new Date(2026, 11, 13, 11).toISOString(), {
      laneChanges: 5,
      unnecessaryLaneChanges: 1,
    })
    recordLeaderboardRun(first, storage)
    recordLeaderboardRun(photoFinish, storage)
    const snapshot = loadLeaderboardSnapshot(storage)

    expect(snapshotPersonalBestEntry(snapshot, 'ABC')?.id).toBe(photoFinish.id)
    expect(snapshotDailyChampion(snapshot, new Date(2026, 11, 13, 12))?.id).toBe(photoFinish.id)
  })

  it('keeps the most efficient full clear independently of the top-500 score list', () => {
    const storage = new MemoryStorage()
    const highRuns = Array.from({ length: MAX_STORED_ENTRIES }, (_, index) => entry(
      `high-${index}`,
      `H${String(index).padStart(2, '0')}`.slice(-3),
      5_000 + index,
      new Date(2026, 11, 12, 12, 0, index).toISOString(),
      { laneChanges: 20, unnecessaryLaneChanges: 10 },
    ))
    saveLeaderboard(highRuns, storage)
    const efficient = entry('efficient', 'ABC', 1_000, '2026-12-13T12:00:00.000Z', {
      laneChanges: 2,
      unnecessaryLaneChanges: 0,
    })
    const result = recordLeaderboardRun(efficient, storage)

    expect(result.snapshot.entries.some(({ id }) => id === efficient.id)).toBe(false)
    expect(result.snapshot.mostEfficient?.id).toBe(efficient.id)
    expect(loadLeaderboardSnapshot(storage).mostEfficient?.id).toBe(efficient.id)
    expect(mostEfficientRun([entry('missed', 'XYZ', 4_650, '2026-12-13T13:00:00.000Z', {
      laneChanges: 0,
      unnecessaryLaneChanges: 0,
      gatesCleared: COURSE.length - 1,
    })])).toBeNull()
    expect(isMoreEfficientRun(efficient, highRuns[0])).toBe(true)
  })

  it('orders full clears by extra moves, then score, then completion time', () => {
    const earliest = entry('earliest', 'AAA', 900, '2026-12-13T10:00:00.000Z', {
      laneChanges: 4,
      unnecessaryLaneChanges: 1,
    })
    const higherScore = entry('higher', 'BBB', 1_000, '2026-12-13T11:00:00.000Z', {
      laneChanges: 6,
      unnecessaryLaneChanges: 1,
    })
    const fewerMoves = entry('fewer', 'CCC', 700, '2026-12-13T12:00:00.000Z', {
      laneChanges: 3,
      unnecessaryLaneChanges: 0,
    })

    expect(mostEfficientRun([earliest, higherScore, fewerMoves])?.id).toBe(fewerMoves.id)
    expect(mostEfficientRun([earliest, higherScore])?.id).toBe(higherScore.id)
    expect(isMoreEfficientRun(higherScore, earliest)).toBe(true)
  })

  it('reports whether a leaderboard run was persisted and returns the stored snapshot on failure', () => {
    const storage = new MemoryStorage()
    const existing = entry('existing', 'OLD', 900, '2026-12-13T10:00:00.000Z')
    saveLeaderboard([existing], storage)
    const before = loadLeaderboardSnapshot(storage)
    const newRun = entry('new-run', 'NEW', 1_100, '2026-12-13T11:00:00.000Z')
    const failure = recordLeaderboardRun(newRun, new ThrowingStorage(storage))

    expect(failure.saved).toBe(false)
    expect(failure.snapshot).toEqual(before)

    const success = recordLeaderboardRun(newRun, storage)
    expect(success.saved).toBe(true)
    expect(success.snapshot).toEqual(loadLeaderboardSnapshot(storage))
    expect(success.snapshot.entries[0]).toEqual(newRun)
  })

  it('does not lower an independent personal best or replace a tied daily champion', () => {
    const storage = new MemoryStorage()
    const firstTime = new Date(2026, 11, 13, 10)
    const laterTime = new Date(2026, 11, 13, 11)
    const first = entry('first', 'ABC', 800, firstTime.toISOString())
    const tiedLater = entry('tied-later', 'XYZ', 800, laterTime.toISOString())
    recordLeaderboardRun(first, storage)
    recordLeaderboardRun(entry('lower', 'ABC', 600, new Date(2026, 11, 13, 12).toISOString()), storage)
    recordLeaderboardRun(tiedLater, storage)
    const snapshot = loadLeaderboardSnapshot(storage)

    expect(snapshotPersonalBest(snapshot, 'ABC')).toBe(800)
    expect(snapshotDailyChampion(snapshot, new Date(2026, 11, 13, 13))?.id).toBe(first.id)
  })

  it('derives independent records from legacy leaderboard entries', () => {
    const storage = new MemoryStorage()
    const legacy = entry('legacy', 'ABC', 700, new Date(2026, 11, 13, 10).toISOString())
    saveLeaderboard([legacy], storage)

    const snapshot = loadLeaderboardSnapshot(storage)

    expect(snapshotPersonalBest(snapshot, 'ABC')).toBe(700)
    expect(snapshotDailyChampion(snapshot, new Date(2026, 11, 13, 12))?.id).toBe(legacy.id)
  })

  it('clears independent personal and daily records on reset', () => {
    const storage = new MemoryStorage()
    recordLeaderboardRun(entry('one', 'ABC', 700, new Date(2026, 11, 13, 10).toISOString()), storage)
    const storedGhost = ghostRun()
    expect(saveGhostIfRecord(storedGhost, storage).saved).toBe(true)
    expect(loadGhost(storage)).toEqual(storedGhost)

    const result = resetLeaderboard(storage)

    expect(result.cleared).toBe(true)
    expect(result.snapshot).toEqual({ entries: [], personalBests: {}, dailyChampions: {}, mostEfficient: null })
    expect(result.ghostRemains).toBe(false)
    expect(loadLeaderboardSnapshot(storage)).toEqual(result.snapshot)
    expect(loadGhost(storage)).toBeNull()
  })

  it('publishes a unique reset marker only after clearing the entire board and ghost', () => {
    const storage = new MemoryStorage()
    const marker = courseStorageKey('reset')
    const first = resetLeaderboard(storage)
    const initialMarker = storage.getItem(marker)
    expect(first.cleared).toBe(true)
    expect(initialMarker).toBeTruthy()

    recordLeaderboardRun(entry('run', 'ABC', 700, '2026-12-13T10:00:00.000Z'), storage)
    expect(saveGhostIfRecord(ghostRun(), storage).saved).toBe(true)
    const partial = resetLeaderboard({
      getItem: (key) => storage.getItem(key),
      setItem: (key, value) => {
        if (key !== courseStorageKey('leaderboard')) storage.setItem(key, value)
      },
    })
    expect(partial.ghostRemains).toBe(false)
    expect(hasLeaderboardRecords(partial.snapshot)).toBe(true)
    expect(partial.cleared).toBe(false)
    expect(storage.getItem(marker)).toBe(initialMarker)

    const retry = resetLeaderboard(storage)
    expect(retry.cleared).toBe(true)
    expect(hasLeaderboardRecords(retry.snapshot)).toBe(false)
    expect(storage.getItem(marker)).not.toBe(initialMarker)
  })

  it('does not confirm an empty leaderboard while the ghost is still stored', () => {
    const storage = new MemoryStorage()
    recordLeaderboardRun(entry('run', 'ABC', 700, '2026-12-13T10:00:00.000Z'), storage)
    expect(saveGhostIfRecord(ghostRun(), storage).saved).toBe(true)
    const result = resetLeaderboard({
      getItem: (key) => storage.getItem(key),
      setItem: (key, value) => {
        if (key !== courseStorageKey('ghost')) storage.setItem(key, value)
      },
    })
    expect(hasLeaderboardRecords(result.snapshot)).toBe(false)
    expect(result.ghostRemains).toBe(true)
    expect(result.cleared).toBe(false)
    expect(storage.getItem(courseStorageKey('reset'))).toBeNull()
  })

  it('reports retained runs and ghost when reset writes are blocked', () => {
    const storage = new MemoryStorage()
    const runs = Array.from({ length: MAX_STORED_ENTRIES }, (_, index) =>
      entry(`run-${index}`, `P${String(index).padStart(2, '0')}`.slice(-3), 1_000 + index, new Date(2026, 11, 13, 12, 0, index).toISOString()))
    saveLeaderboard(runs, storage)
    recordLeaderboardRun(entry('best', 'ABC', 2_000, '2026-12-13T12:00:00.000Z'), storage)
    const storedGhost = ghostRun()
    expect(saveGhostIfRecord(storedGhost, storage).saved).toBe(true)
    expect(loadGhost(storage)).toEqual(storedGhost)
    const before = loadLeaderboardSnapshot(storage)

    const result = resetLeaderboard(new ThrowingStorage(storage))

    expect(result.cleared).toBe(false)
    expect(result.snapshot).toEqual(before)
    expect(result.mostEfficientRemains).toBe(before.mostEfficient !== null)
    expect(result.snapshot.entries).toHaveLength(MAX_STORED_ENTRIES)
    expect(result.ghostRemains).toBe(true)
    expect(loadLeaderboardSnapshot(storage).entries).toHaveLength(MAX_STORED_ENTRIES)
    expect(loadGhost(storage)).toEqual(storedGhost)
  })

  it('reports reset failure when storage silently ignores writes', () => {
    const storage = new MemoryStorage()
    const previous = entry('existing', 'ABC', 900, '2026-12-13T12:00:00.000Z')
    saveLeaderboard([previous], storage)

    const result = resetLeaderboard(new IgnoringStorage(storage))

    expect(result.cleared).toBe(false)
    expect(result.snapshot.entries).toEqual([previous])
    expect(result.ghostRemains).toBe(false)
  })
})