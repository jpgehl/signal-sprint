import { describe, expect, it } from 'vitest'
import { loadBest, loadMuted, saveBest, saveMuted, type StorageLike } from './records'

function createStorage(): StorageLike {
  const values = new Map<string, string>()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
  }
}

describe('personal records and sound preference storage', () => {
  it('loads and saves the best score while rejecting invalid scores', () => {
    const storage = createStorage()

    expect(loadBest(storage)).toBe(0)
    saveBest(1_250, storage)
    expect(loadBest(storage)).toBe(1_250)
    saveBest(Number.NaN, storage)
    saveBest(-1, storage)
    expect(loadBest(storage)).toBe(1_250)
  })

  it('loads and saves the mute preference', () => {
    const storage = createStorage()

    expect(loadMuted(storage)).toBe(false)
    saveMuted(true, storage)
    expect(loadMuted(storage)).toBe(true)
    saveMuted(false, storage)
    expect(loadMuted(storage)).toBe(false)
  })

  it('falls back safely when browser storage throws', () => {
    const storage: StorageLike = {
      getItem: () => { throw new Error('storage blocked') },
      setItem: () => { throw new Error('storage blocked') },
    }

    expect(loadBest(storage)).toBe(0)
    expect(loadMuted(storage)).toBe(false)
    expect(() => saveBest(100, storage)).not.toThrow()
    expect(() => saveMuted(true, storage)).not.toThrow()
  })
})