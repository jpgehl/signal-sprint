export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>

const BEST_SCORE_KEY = 'signal-sprint-best-score'
const MUTED_KEY = 'signal-sprint-muted'

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage

  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function loadBest(storage?: StorageLike): number {
  try {
    const value = getStorage(storage)?.getItem(BEST_SCORE_KEY)
    const score = value === null || value === undefined ? 0 : Number(value)
    return Number.isFinite(score) && score >= 0 ? score : 0
  } catch {
    return 0
  }
}

export function saveBest(score: number, storage?: StorageLike): void {
  if (!Number.isFinite(score) || score < 0) return

  try {
    getStorage(storage)?.setItem(BEST_SCORE_KEY, String(score))
  } catch {
    // Storage may be disabled in booth or private browsing contexts.
  }
}

export function loadMuted(storage?: StorageLike): boolean {
  try {
    return getStorage(storage)?.getItem(MUTED_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveMuted(muted: boolean, storage?: StorageLike): void {
  try {
    getStorage(storage)?.setItem(MUTED_KEY, String(muted))
  } catch {
    // Storage may be disabled in booth or private browsing contexts.
  }
}