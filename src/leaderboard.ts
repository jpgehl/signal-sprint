import { clearGhost, loadGhost } from './ghost'
import { COURSE } from './game'
import { createLeaderboardEntryId } from './format'
import { compareEfficiencyRuns, compareRuns } from './ranking'
import { courseStorageKey } from './storageKeys'

export interface LeaderboardEntry {
  id: string
  initials: string
  score: number
  gatesCleared: number
  bonusPoints: number
  bestCombo: number
  recordedAt: string
  laneChanges?: number
  unnecessaryLaneChanges?: number
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

export interface LeaderboardSnapshot {
  entries: LeaderboardEntry[]
  personalBests: Record<string, LeaderboardEntry>
  dailyChampions: Record<string, LeaderboardEntry>
  mostEfficient: LeaderboardEntry | null
}

export interface BoardStanding {
  rank: number
  total: number
  above: { initials: string; points: number } | null
  below: { initials: string; points: number } | null
}

export function hasLeaderboardRecords(snapshot: LeaderboardSnapshot): boolean {
  return snapshot.entries.length > 0
    || Object.keys(snapshot.personalBests).length > 0
    || Object.keys(snapshot.dailyChampions).length > 0
    || snapshot.mostEfficient !== null
}

export const MAX_STORED_ENTRIES = 500
export const LEADERBOARD_SIZE = 10

const LEADERBOARD_KEY = courseStorageKey('leaderboard')
const RESET_KEY = courseStorageKey('reset')
const PERSONAL_BESTS_KEY = courseStorageKey('personal-bests')
const DAILY_CHAMPIONS_KEY = courseStorageKey('daily-champions')
const MOST_EFFICIENT_KEY = courseStorageKey('most-efficient')
const DAILY_CHAMPION_RETENTION_DAYS = 31
const CHANNEL_NAME = 'signal-sprint-leaderboard'
let leaderboardChannel: BroadcastChannel | null = null

export function normalizeInitials(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3)
}

export function isValidInitials(value: string): boolean {
  return /^[A-Z0-9]{3}$/.test(value)
}

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage

  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function parseEntry(value: unknown): LeaderboardEntry | null {
  if (typeof value !== 'object' || value === null) return null
  const entry = value as Partial<LeaderboardEntry>
  if (typeof entry.id !== 'string' || entry.id.length === 0) return null
  if (typeof entry.initials !== 'string' || !isValidInitials(entry.initials)) return null
  if (typeof entry.score !== 'number' || !Number.isFinite(entry.score) || entry.score < 0) return null
  if (typeof entry.gatesCleared !== 'number' || !Number.isFinite(entry.gatesCleared) || entry.gatesCleared < 0) return null
  if (typeof entry.bonusPoints !== 'number' || !Number.isFinite(entry.bonusPoints) || entry.bonusPoints < 0) return null
  if (typeof entry.bestCombo !== 'number' || !Number.isFinite(entry.bestCombo) || entry.bestCombo < 0) return null
  if (typeof entry.recordedAt !== 'string' || !Number.isFinite(Date.parse(entry.recordedAt))) return null
  if (entry.laneChanges !== undefined && (!Number.isInteger(entry.laneChanges) || entry.laneChanges < 0)) return null
  if (entry.unnecessaryLaneChanges !== undefined
    && (!Number.isInteger(entry.unnecessaryLaneChanges) || entry.unnecessaryLaneChanges < 0)) return null
  if (entry.laneChanges !== undefined && entry.unnecessaryLaneChanges !== undefined
    && entry.unnecessaryLaneChanges > entry.laneChanges) return null

  return {
    id: entry.id,
    initials: entry.initials,
    score: entry.score,
    gatesCleared: entry.gatesCleared,
    bonusPoints: entry.bonusPoints,
    bestCombo: entry.bestCombo,
    recordedAt: entry.recordedAt,
    ...(entry.laneChanges === undefined ? {} : { laneChanges: entry.laneChanges }),
    ...(entry.unnecessaryLaneChanges === undefined ? {} : { unnecessaryLaneChanges: entry.unnecessaryLaneChanges }),
  }
}

export function rankEntries(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => compareRuns(a, b)
    || a.id.localeCompare(b.id))
}

export function topScores(entries: readonly LeaderboardEntry[], limit = LEADERBOARD_SIZE): LeaderboardEntry[] {
  return rankEntries(entries).slice(0, Math.max(0, limit))
}

// Each player's best ranked run (by initials), so one player cannot fill the list.
export function topPlayers(entries: readonly LeaderboardEntry[], limit = LEADERBOARD_SIZE): LeaderboardEntry[] {
  const seen = new Set<string>()
  const best: LeaderboardEntry[] = []
  for (const entry of rankEntries(entries)) {
    if (best.length >= Math.max(0, limit)) break
    if (seen.has(entry.initials)) continue
    seen.add(entry.initials)
    best.push(entry)
  }
  return best
}

export function personalBest(entries: readonly LeaderboardEntry[], initials: string): number {
  return entries.reduce((best, entry) => entry.initials === initials ? Math.max(best, entry.score) : best, 0)
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function msUntilNextLocalDay(now = new Date()): number {
  const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return nextDay.getTime() - now.getTime()
}

export function dailyChampion(entries: readonly LeaderboardEntry[], now = new Date()): LeaderboardEntry | null {
  const today = localDateKey(now)
  return rankEntries(entries.filter((entry) => localDateKey(new Date(entry.recordedAt)) === today))[0] ?? null
}

function bestEntry(first: LeaderboardEntry | undefined, second: LeaderboardEntry): LeaderboardEntry {
  return first ? rankEntries([first, second])[0] : second
}

function parseEntryMap(raw: string | null, validKey: (key: string, entry: LeaderboardEntry) => boolean): Record<string, LeaderboardEntry> {
  if (!raw) return {}

  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}

    const records: Record<string, LeaderboardEntry> = {}
    for (const [key, value] of Object.entries(parsed)) {
      const entry = parseEntry(value)
      if (entry && validKey(key, entry)) records[key] = bestEntry(records[key], entry)
    }
    return records
  } catch {
    return {}
  }
}

function readPersonalBests(storage?: StorageLike): Record<string, LeaderboardEntry> {
  try {
    const raw = getStorage(storage)?.getItem(PERSONAL_BESTS_KEY) ?? null
    return parseEntryMap(raw, (initials, entry) => isValidInitials(initials) && initials === entry.initials)
  } catch {
    return {}
  }
}

function readDailyChampions(storage?: StorageLike): Record<string, LeaderboardEntry> {
  try {
    const raw = getStorage(storage)?.getItem(DAILY_CHAMPIONS_KEY) ?? null
    return parseEntryMap(raw, (dateKey, entry) => /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
      && localDateKey(new Date(entry.recordedAt)) === dateKey)
  } catch {
    return {}
  }
}

function readMostEfficient(storage?: StorageLike): LeaderboardEntry | null {
  try {
    const raw = getStorage(storage)?.getItem(MOST_EFFICIENT_KEY)
    if (!raw) return null
    const entry = parseEntry(JSON.parse(raw) as unknown)
    return entry?.gatesCleared === COURSE.length ? entry : null
  } catch {
    return null
  }
}

export function mostEfficientRun(entries: readonly LeaderboardEntry[]): LeaderboardEntry | null {
  return entries
    .filter((entry) => entry.gatesCleared === COURSE.length)
    .sort((a, b) => compareEfficiencyRuns(a, b) || a.id.localeCompare(b.id))[0] ?? null
}

export function isMoreEfficientRun(candidate: LeaderboardEntry, current: LeaderboardEntry | null): boolean {
  return candidate.gatesCleared === COURSE.length
    && (current === null || compareEfficiencyRuns(candidate, current) < 0)
}

function bestEfficientRun(first: LeaderboardEntry | null, second: LeaderboardEntry | null): LeaderboardEntry | null {
  if (!first) return second
  if (!second) return first
  return compareEfficiencyRuns(first, second) <= 0 ? first : second
}

function mergeEntryRecords(
  records: Record<string, LeaderboardEntry>,
  entries: readonly LeaderboardEntry[],
  keyForEntry: (entry: LeaderboardEntry) => string,
): Record<string, LeaderboardEntry> {
  const merged = { ...records }
  for (const entry of entries) {
    const key = keyForEntry(entry)
    merged[key] = bestEntry(merged[key], entry)
  }
  return merged
}

function trimDailyChampions(champions: Record<string, LeaderboardEntry>): Record<string, LeaderboardEntry> {
  const retainedDays = Object.keys(champions).sort().slice(-DAILY_CHAMPION_RETENTION_DAYS)
  return Object.fromEntries(retainedDays.map((dateKey) => [dateKey, champions[dateKey]]))
}

export function loadLeaderboardSnapshot(storage?: StorageLike): LeaderboardSnapshot {
  const entries = loadLeaderboard(storage)
  const personalBests = mergeEntryRecords(readPersonalBests(storage), entries, (entry) => entry.initials)
  const dailyChampions = trimDailyChampions(mergeEntryRecords(
    readDailyChampions(storage),
    entries,
    (entry) => localDateKey(new Date(entry.recordedAt)),
  ))
  const mostEfficient = bestEfficientRun(readMostEfficient(storage), mostEfficientRun(entries))

  return { entries, personalBests, dailyChampions, mostEfficient }
}

export function snapshotPersonalBest(snapshot: LeaderboardSnapshot, initials: string): number {
  return snapshot.personalBests[initials]?.score ?? 0
}

export function snapshotPersonalBestEntry(snapshot: LeaderboardSnapshot, initials: string): LeaderboardEntry | null {
  return snapshot.personalBests[initials] ?? null
}

export function snapshotDailyChampion(snapshot: LeaderboardSnapshot, now = new Date()): LeaderboardEntry | null {
  return snapshot.dailyChampions[localDateKey(now)] ?? null
}

export function rankOf(entries: readonly LeaderboardEntry[], id: string): number | null {
  const rank = rankEntries(entries).findIndex((entry) => entry.id === id)
  return rank < 0 ? null : rank + 1
}

export function boardStanding(entries: readonly LeaderboardEntry[], id: string): BoardStanding | null {
  const ranked = rankEntries(entries)
  const index = ranked.findIndex((entry) => entry.id === id)
  if (index < 0) return null

  const current = ranked[index]
  const above = ranked[index - 1]
  const below = ranked[index + 1]

  return {
    rank: index + 1,
    total: ranked.length,
    above: above ? { initials: above.initials, points: above.score - current.score } : null,
    below: below ? { initials: below.initials, points: current.score - below.score } : null,
  }
}

export function photoFinishRival(entries: readonly LeaderboardEntry[], id: string): LeaderboardEntry | null {
  const ranked = rankEntries(entries)
  const index = ranked.findIndex((entry) => entry.id === id)
  if (index < 0) return null

  const current = ranked[index]
  const above = ranked[index - 1]
  if (above?.score === current.score) return above

  const below = ranked[index + 1]
  return below?.score === current.score ? below : null
}

export function loadLeaderboard(storage?: StorageLike): LeaderboardEntry[] {
  try {
    const raw = getStorage(storage)?.getItem(LEADERBOARD_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return rankEntries(parsed.map(parseEntry).filter((entry): entry is LeaderboardEntry => entry !== null))
      .slice(0, MAX_STORED_ENTRIES)
  } catch {
    return []
  }
}

function getLeaderboardChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null

  try {
    leaderboardChannel ??= new BroadcastChannel(CHANNEL_NAME)
    return leaderboardChannel
  } catch {
    return null
  }
}

function notifyOtherWindows(): void {
  if (typeof window === 'undefined') return
  getLeaderboardChannel()?.postMessage('changed')
}

function writeVerified(key: string, value: string, storage?: StorageLike): boolean {
  try {
    const targetStorage = getStorage(storage)
    if (!targetStorage) return false
    targetStorage.setItem(key, value)
    return targetStorage.getItem(key) === value
  } catch {
    return false
  }
}

export function saveLeaderboard(entries: readonly LeaderboardEntry[], storage?: StorageLike): boolean {
  const validEntries = entries.map(parseEntry).filter((entry): entry is LeaderboardEntry => entry !== null)
  const serialized = JSON.stringify(rankEntries(validEntries).slice(0, MAX_STORED_ENTRIES))
  const saved = writeVerified(LEADERBOARD_KEY, serialized, storage)
  if (saved && !storage) notifyOtherWindows()
  return saved
}

function saveIndependentRecords(key: string, records: Record<string, LeaderboardEntry>, storage?: StorageLike): boolean {
  return writeVerified(key, JSON.stringify(records), storage)
}

export function recordLeaderboardRun(
  entry: LeaderboardEntry,
  storage?: StorageLike,
): { snapshot: LeaderboardSnapshot; saved: boolean } {
  const validEntry = parseEntry(entry)
  const snapshot = loadLeaderboardSnapshot(storage)
  if (!validEntry) return { snapshot, saved: false }

  const entries = rankEntries([...snapshot.entries.filter((existing) => existing.id !== validEntry.id), validEntry])
    .slice(0, MAX_STORED_ENTRIES)
  const personalBests = { ...snapshot.personalBests }
  personalBests[validEntry.initials] = bestEntry(personalBests[validEntry.initials], validEntry)
  const dailyChampions = { ...snapshot.dailyChampions }
  const dateKey = localDateKey(new Date(validEntry.recordedAt))
  dailyChampions[dateKey] = bestEntry(dailyChampions[dateKey], validEntry)
  const retainedDailyChampions = trimDailyChampions(dailyChampions)
  const mostEfficient = isMoreEfficientRun(validEntry, snapshot.mostEfficient)
    ? validEntry
    : snapshot.mostEfficient

  const personalBestsSaved = saveIndependentRecords(PERSONAL_BESTS_KEY, personalBests, storage)
  const dailyChampionsSaved = saveIndependentRecords(DAILY_CHAMPIONS_KEY, retainedDailyChampions, storage)
  const mostEfficientSaved = writeVerified(MOST_EFFICIENT_KEY, JSON.stringify(mostEfficient), storage)
  const serializedEntries = JSON.stringify(entries)
  const entriesSaved = writeVerified(LEADERBOARD_KEY, serializedEntries, storage)
  const saved = personalBestsSaved && dailyChampionsSaved && mostEfficientSaved && entriesSaved
  if (saved && !storage) notifyOtherWindows()

  return {
    snapshot: saved ? { entries, personalBests, dailyChampions: retainedDailyChampions, mostEfficient } : loadLeaderboardSnapshot(storage),
    saved,
  }
}

export function addLeaderboardEntry(entry: LeaderboardEntry, storage?: StorageLike): LeaderboardEntry[] {
  const current = loadLeaderboard(storage)
  const next = rankEntries([...current.filter((existing) => existing.id !== entry.id), entry])
    .slice(0, MAX_STORED_ENTRIES)
  saveLeaderboard(next, storage)
  return next
}

export function resetLeaderboard(storage?: StorageLike): {
  cleared: boolean
  snapshot: LeaderboardSnapshot
  ghostRemains: boolean
  mostEfficientRemains: boolean
} {
  const entriesCleared = writeVerified(LEADERBOARD_KEY, '[]', storage)
  const personalBestsCleared = saveIndependentRecords(PERSONAL_BESTS_KEY, {}, storage)
  const dailyChampionsCleared = saveIndependentRecords(DAILY_CHAMPIONS_KEY, {}, storage)
  const mostEfficientCleared = writeVerified(MOST_EFFICIENT_KEY, 'null', storage)
  const ghostCleared = clearGhost(storage)
  const snapshot = loadLeaderboardSnapshot(storage)
  const ghostRemains = loadGhost(storage) !== null
  const mostEfficientRemains = snapshot.mostEfficient !== null
  // Only the final marker confirms a reset. Individual storage events can reflect a partial failure.
  const cleared = entriesCleared && personalBestsCleared && dailyChampionsCleared && mostEfficientCleared && ghostCleared
    && !hasLeaderboardRecords(snapshot) && !ghostRemains
    && writeVerified(RESET_KEY, createLeaderboardEntryId(), storage)

  return {
    cleared,
    snapshot,
    ghostRemains,
    mostEfficientRemains,
  }
}

export function subscribeLeaderboard(
  onChange: (snapshot: LeaderboardSnapshot) => void,
  onReset?: () => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined

  const refresh = () => onChange(loadLeaderboardSnapshot())
  const handleStorage = (event: StorageEvent) => {
    if (event.key === RESET_KEY && event.newValue) {
      const snapshot = loadLeaderboardSnapshot()
      onChange(snapshot)
      if (!hasLeaderboardRecords(snapshot) && !loadGhost()) onReset?.()
      return
    }
    if ([LEADERBOARD_KEY, PERSONAL_BESTS_KEY, DAILY_CHAMPIONS_KEY, MOST_EFFICIENT_KEY, null].includes(event.key)) refresh()
  }
  window.addEventListener('storage', handleStorage)

  const channel = getLeaderboardChannel()
  channel?.addEventListener('message', refresh)

  return () => {
    window.removeEventListener('storage', handleStorage)
    channel?.removeEventListener('message', refresh)
  }
}