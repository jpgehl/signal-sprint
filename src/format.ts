import type { Lane } from './game'

export function formatClock(elapsedMs: number, roundMs: number): string {
  const secondsLeft = Math.ceil((roundMs - elapsedMs) / 1_000)
  return `00:${String(Math.max(0, secondsLeft)).padStart(2, '0')}`
}

export function laneName(lane: Lane): string {
  return `Lane ${lane + 1}`
}

export function createLeaderboardEntryId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}