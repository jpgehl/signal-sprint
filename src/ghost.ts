import {
  COURSE,
  PERFECT_RUN_POINTS,
  replayRound,
  ROUND_MS,
  unnecessaryLaneChanges,
  type GameState,
  type LaneInput,
  type RoundEvent,
} from './game'
import { compareRuns } from './ranking'
import type { StorageLike } from './leaderboard'
import { courseStorageKey } from './storageKeys'

export interface GhostRun {
  initials: string
  score: number
  inputs: readonly LaneInput[]
  recordedAt: string
  unnecessaryLaneChanges: number
}

type StoredGhostRun = Omit<GhostRun, 'unnecessaryLaneChanges'>

export interface LeadChange {
  atMs: number
  type: 'overtake' | 'lead-lost'
}

export interface RecordGap {
  points: number
  status: 'record' | 'short' | 'tie'
}

export interface GhostRunSummary {
  initials: string
  score: number
  gatesCleared: number
  totalGates: number
  bonusesCollected: number
}

export interface FormattedGhostGap {
  label: string
  tone: 'ahead' | 'behind' | 'level'
}

export const GHOST_STORAGE_KEY = courseStorageKey('ghost')
const CHANNEL_NAME = 'signal-sprint-ghost'
let ghostChannel: BroadcastChannel | null = null

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage

  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

function isGhostRun(value: unknown): value is StoredGhostRun {
  if (typeof value !== 'object' || value === null) return false
  const ghost = value as Partial<StoredGhostRun>
  if (typeof ghost.initials !== 'string' || !/^[A-Z0-9]{3}$/.test(ghost.initials)) return false
  if (typeof ghost.score !== 'number' || !Number.isFinite(ghost.score) || ghost.score < 0) return false
  if (typeof ghost.recordedAt !== 'string' || !Number.isFinite(Date.parse(ghost.recordedAt))) return false
  if (!Array.isArray(ghost.inputs)) return false

  let previousAtMs = -1
  for (const input of ghost.inputs) {
    if (typeof input !== 'object' || input === null) return false
    if (typeof input.atMs !== 'number' || !Number.isFinite(input.atMs) || input.atMs < 0 || input.atMs > ROUND_MS) return false
    if (input.atMs < previousAtMs || (input.direction !== -1 && input.direction !== 1)) return false
    previousAtMs = input.atMs
  }

  return true
}

function validatedGhost(value: unknown): GhostRun | null {
  if (!isGhostRun(value)) return null
  const inputs = value.inputs.map(({ atMs, direction }) => ({ atMs, direction }))
  const game = replayRound(inputs, ROUND_MS)
  const score = game.score
  if (value.score !== score) return null
  return {
    initials: value.initials,
    score,
    inputs,
    recordedAt: value.recordedAt,
    unnecessaryLaneChanges: unnecessaryLaneChanges(game),
  }
}

function getGhostChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null

  try {
    ghostChannel ??= new BroadcastChannel(CHANNEL_NAME)
    return ghostChannel
  } catch {
    return null
  }
}

function notifyOtherWindows(): void {
  if (typeof window !== 'undefined') getGhostChannel()?.postMessage('changed')
}

export function loadGhost(storage?: StorageLike): GhostRun | null {
  try {
    const raw = getStorage(storage)?.getItem(GHOST_STORAGE_KEY)
    if (!raw) return null
    return validatedGhost(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

export function saveGhostIfRecord(
  candidate: GhostRun,
  storage?: StorageLike,
): { ghost: GhostRun | null; saved: boolean; failed: boolean } {
  const current = loadGhost(storage)
  const next = validatedGhost(candidate)
  if (!next || (current !== null && compareGhostRuns(next, current) >= 0)) return { ghost: current, saved: false, failed: false }
  const targetStorage = getStorage(storage)
  if (!targetStorage) return { ghost: current, saved: false, failed: true }

  try {
    const serialized = JSON.stringify({
      initials: next.initials,
      score: next.score,
      inputs: next.inputs,
      recordedAt: next.recordedAt,
    })
    targetStorage.setItem(GHOST_STORAGE_KEY, serialized)
    if (targetStorage.getItem(GHOST_STORAGE_KEY) !== serialized) {
      return { ghost: loadGhost(storage), saved: false, failed: true }
    }
    if (!storage) notifyOtherWindows()
    return { ghost: next, saved: true, failed: false }
  } catch {
    return { ghost: loadGhost(storage), saved: false, failed: true }
  }
}

export function clearGhost(storage?: StorageLike): boolean {
  try {
    const targetStorage = getStorage(storage)
    if (!targetStorage) return false
    targetStorage.setItem(GHOST_STORAGE_KEY, '')
    if (targetStorage.getItem(GHOST_STORAGE_KEY) !== '') return false
    if (!storage) notifyOtherWindows()
    return true
  } catch {
    // Storage may be disabled in booth or private browsing contexts.
    return false
  }
}

export function subscribeGhost(onChange: (ghost: GhostRun | null) => void): () => void {
  if (typeof window === 'undefined') return () => undefined

  const refresh = () => onChange(loadGhost())
  const handleStorage = (event: StorageEvent) => {
    if (event.key === GHOST_STORAGE_KEY || event.key === null) refresh()
  }
  window.addEventListener('storage', handleStorage)

  const channel = getGhostChannel()
  channel?.addEventListener('message', refresh)

  return () => {
    window.removeEventListener('storage', handleStorage)
    channel?.removeEventListener('message', refresh)
  }
}

export function ghostStateAt(ghost: GhostRun, elapsedMs: number): GameState {
  return replayRound(ghost.inputs, Math.max(0, Math.min(ROUND_MS, elapsedMs)))
}

export function ghostRunSummary(ghost: GhostRun): GhostRunSummary {
  const game = ghostStateAt(ghost, ROUND_MS)
  return {
    initials: ghost.initials,
    score: game.score,
    gatesCleared: game.gatesCleared,
    totalGates: COURSE.length,
    bonusesCollected: game.events.filter((event) => event.type === 'bonus' && event.success).length,
  }
}

export function formatGhostGap(diff: number): FormattedGhostGap {
  if (diff === 0) return { label: 'LEVEL', tone: 'level' }
  if (diff > 0) return { label: `+${diff.toLocaleString()} AHEAD`, tone: 'ahead' }
  return { label: `${Math.abs(diff).toLocaleString()} BEHIND`, tone: 'behind' }
}

export function compareGhostRuns(a: GhostRun, b: GhostRun): number {
  return compareRuns(a, b)
}

export type LiveLeader = 'player' | 'ghost' | 'tie'

export interface LeadTracker {
  leader: LiveLeader
  lastAhead: 'player' | 'ghost' | null
}

export type LeadCue = 'overtake' | 'lead-lost' | 'clear'

export interface GhostDuelStats {
  overtakes: number
  playerBonuses: number
  rivalBonuses: number
}

export const INITIAL_LEAD_TRACKER: LeadTracker = Object.freeze({ leader: 'tie', lastAhead: null })

export function advanceLeadTracker(tracker: LeadTracker, nextLeader: LiveLeader): { tracker: LeadTracker; cue: LeadCue | null } {
  if (nextLeader === tracker.leader) return { tracker, cue: null }
  if (nextLeader === 'tie') return { tracker: { ...tracker, leader: 'tie' }, cue: 'clear' }
  const cue: LeadCue = nextLeader === 'player' ? 'overtake' : tracker.lastAhead === 'player' ? 'lead-lost' : 'clear'
  return { tracker: { leader: nextLeader, lastAhead: nextLeader }, cue }
}

export function compareWithGhost(player: GameState, ghost: GameState): { diff: number; leader: LiveLeader } {
  const diff = player.score - ghost.score
  return { diff, leader: diff > 0 ? 'player' : diff < 0 ? 'ghost' : 'tie' }
}

export const CHECKPOINTS = [10_000, 20_000, 30_000, 40_000] as const

// Use the events through the checkpoint, even when a frame arrives after the next gate.
export function checkpointGap(player: readonly RoundEvent[], rival: readonly RoundEvent[], atMs: number): number {
  const scoreAt = (events: readonly RoundEvent[]) => events.reduce(
    (sum, event) => event.atMs <= atMs ? sum + eventPoints(event) : sum, 0,
  )
  return scoreAt(player) - scoreAt(rival)
}

function eventPoints(event: RoundEvent): number {
  return event.points + (event.perfectRun ? PERFECT_RUN_POINTS : 0)
}

export function leadChanges(playerEvents: readonly RoundEvent[], ghostEvents: readonly RoundEvent[]): LeadChange[] {
  const changes: LeadChange[] = []
  let playerScore = 0
  let ghostScore = 0
  let tracker = INITIAL_LEAD_TRACKER
  let playerIndex = 0
  let ghostIndex = 0

  while (playerIndex < playerEvents.length || ghostIndex < ghostEvents.length) {
    const atMs = Math.min(
      playerEvents[playerIndex]?.atMs ?? Infinity,
      ghostEvents[ghostIndex]?.atMs ?? Infinity,
    )
    while (playerEvents[playerIndex]?.atMs === atMs) {
      const event = playerEvents[playerIndex]
      if (!event) break
      playerScore += eventPoints(event)
      playerIndex += 1
    }
    while (ghostEvents[ghostIndex]?.atMs === atMs) {
      const event = ghostEvents[ghostIndex]
      if (!event) break
      ghostScore += eventPoints(event)
      ghostIndex += 1
    }

    const scoreDiff = playerScore - ghostScore
    const nextLeader: LiveLeader = scoreDiff > 0 ? 'player' : scoreDiff < 0 ? 'ghost' : 'tie'
    const step = advanceLeadTracker(tracker, nextLeader)
    tracker = step.tracker
    if (step.cue === 'overtake' || step.cue === 'lead-lost') changes.push({ atMs, type: step.cue })
  }

  return changes
}

export function ghostDuelStats(playerEvents: readonly RoundEvent[], ghostEvents: readonly RoundEvent[]): GhostDuelStats {
  return {
    overtakes: leadChanges(playerEvents, ghostEvents).filter((change) => change.type === 'overtake').length,
    playerBonuses: playerEvents.filter((event) => event.type === 'bonus' && event.success).length,
    rivalBonuses: ghostEvents.filter((event) => event.type === 'bonus' && event.success).length,
  }
}

export function recordGap(score: number, ghostScore: number): RecordGap {
  if (score > ghostScore) return { points: score - ghostScore, status: 'record' }
  if (score < ghostScore) return { points: ghostScore - score, status: 'short' }
  return { points: 0, status: 'tie' }
}