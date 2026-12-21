import { describe, expect, it, vi } from 'vitest'
import { BONUSES, BONUS_POINTS, comboMultiplier, COURSE, ROUND_MS, unnecessaryLaneChanges } from './game'
import { isValidInitials, loadLeaderboardSnapshot, type LeaderboardSnapshot } from './leaderboard'
import { loadGhost } from './ghost'
import {
  ATTRACT_DEMO_INPUTS,
  ATTRACT_DEMO_LABEL,
  ATTRACT_IDLE_MS,
  ATTRACT_INTERACTION_EVENTS,
  ATTRACT_LOOP_HOLD_MS,
  attractDemoState,
  attractDemoElapsed,
  attractFeedback,
  attractHighlights,
  guardGestureClick,
  shouldEnterAttract,
} from './attract'

const snapshot: LeaderboardSnapshot = {
  entries: [
    { id: 'later', initials: 'ACE', score: 1_000, gatesCleared: 5, bonusPoints: 0, bestCombo: 3, recordedAt: '2026-12-13T12:00:00.000Z', laneChanges: 4, unnecessaryLaneChanges: 1 },
    { id: 'high', initials: 'JET', score: 1_500, gatesCleared: 7, bonusPoints: 50, bestCombo: 4, recordedAt: '2026-12-12T12:00:00.000Z', laneChanges: 3, unnecessaryLaneChanges: 0 },
  ],
  personalBests: {},
  dailyChampions: {
    '2026-12-13': { id: 'today', initials: 'ACE', score: 1_000, gatesCleared: 5, bonusPoints: 0, bestCombo: 3, recordedAt: '2026-12-13T12:00:00.000Z', laneChanges: 4, unnecessaryLaneChanges: 1 },
  },
  mostEfficient: null,
}

describe('attract mode helpers', () => {
  it('enters after twenty idle seconds but never interrupts a live round', () => {
    expect(shouldEnterAttract('idle', 10_000, 10_000 + ATTRACT_IDLE_MS - 1)).toBe(false)
    expect(shouldEnterAttract('ended', 10_000, 10_000 + ATTRACT_IDLE_MS)).toBe(true)
    expect(shouldEnterAttract('running', 0, ATTRACT_IDLE_MS * 10)).toBe(false)
  })

  it('treats assistive-technology clicks as interactions', () => {
    expect(ATTRACT_INTERACTION_EVENTS).toContain('click')
  })

  it('does not suppress a click after a keyboard wake', () => {
    const target = new EventTarget()
    const cleanup = guardGestureClick(target, 'keydown')
    const click = new Event('click', { cancelable: true })

    target.dispatchEvent(click)

    expect(click.defaultPrevented).toBe(false)
    cleanup()
  })

  it('suppresses only the click from a pointer wake gesture', async () => {
    const target = new EventTarget()
    const cleanup = guardGestureClick(target, 'pointerdown')
    await Promise.resolve()

    const wakeClick = new Event('click', { cancelable: true })
    target.dispatchEvent(wakeClick)
    const nextClick = new Event('click', { cancelable: true })
    target.dispatchEvent(nextClick)

    expect(wakeClick.defaultPrevented).toBe(true)
    expect(nextClick.defaultPrevented).toBe(false)
    cleanup()
  })

  it('does not disarm when the waking pointer event reaches the capture listener', () => {
    const target = new EventTarget()
    const wakePointer = new Event('pointerdown')
    const cleanup = guardGestureClick(target, 'pointerdown', wakePointer)
    target.dispatchEvent(wakePointer)
    const click = new Event('click', { cancelable: true })
    target.dispatchEvent(click)

    expect(click.defaultPrevented).toBe(true)
    cleanup()
  })

  it('disarms the pointer wake click guard when a new gesture begins', async () => {
    const target = new EventTarget()
    const cleanup = guardGestureClick(target, 'pointerdown')
    await Promise.resolve()
    target.dispatchEvent(new Event('pointerdown'))
    const click = new Event('click', { cancelable: true })
    target.dispatchEvent(click)

    expect(click.defaultPrevented).toBe(false)
    cleanup()
  })

  it('replays a full round, holds on the finish, then loops from the start', () => {
    expect(attractDemoElapsed(0)).toBe(0)
    expect(attractDemoElapsed(ROUND_MS - 1)).toBe(ROUND_MS - 1)
    expect(attractDemoElapsed(ROUND_MS)).toBe(ROUND_MS)
    expect(attractDemoElapsed(ROUND_MS + ATTRACT_LOOP_HOLD_MS - 1)).toBe(ROUND_MS)
    expect(attractDemoElapsed(ROUND_MS + ATTRACT_LOOP_HOLD_MS)).toBe(0)
    expect(attractDemoElapsed(ROUND_MS * 2 + ATTRACT_LOOP_HOLD_MS)).toBe(ROUND_MS)
  })

  it('runs a fixed demo route that clears gates, collects bonuses, builds a combo, and finishes strong', () => {
    expect(ATTRACT_DEMO_INPUTS).toEqual([...ATTRACT_DEMO_INPUTS].sort((a, b) => a.atMs - b.atMs))
    expect(ATTRACT_DEMO_INPUTS.every((input) => input.atMs >= 0 && input.atMs < ROUND_MS
      && (input.direction === -1 || input.direction === 1))).toBe(true)

    const opening = attractDemoState(9_000)
    expect(opening.gatesCleared).toBe(3)
    expect(opening.events.filter((event) => event.type === 'gate').every((event) => event.success)).toBe(true)

    const bonusRun = attractDemoState(BONUSES[0].atMs)
    expect(bonusRun.bonusPoints).toBe(BONUS_POINTS)
    expect(bonusRun.events.find((event) => event.type === 'bonus')?.success).toBe(true)

    const comboRun = attractDemoState(22_000)
    expect(comboRun.bestCombo).toBeGreaterThanOrEqual(5)
    expect(comboMultiplier(comboRun.combo)).toBe(2)

    const finish = attractDemoState(ROUND_MS)
    expect(finish.phase).toBe('ended')
    expect(finish.gatesCleared).toBe(COURSE.length)
    expect(finish.events.filter((event) => event.type === 'gate' && event.atMs >= 40_000).every((event) => event.success)).toBe(true)
    expect(unnecessaryLaneChanges(finish)).toBe(0)
  })

  it('keeps demo score feedback transient and the demo out of leaderboard persistence', () => {
    const demo = attractDemoState(8_500)
    expect(attractFeedback(demo.events, 0)).toEqual([])
    expect(attractFeedback(demo.events, 8_500)).toEqual([
      { id: 'attract-gate-7500', event: demo.events.find((event) => event.type === 'gate' && event.atMs === 7_500) },
    ])
    expect(attractFeedback(demo.events, 10_201)).toEqual([])
    expect(isValidInitials(ATTRACT_DEMO_LABEL)).toBe(false)

    const setItem = vi.fn()
    const storage = { getItem: () => null, setItem, removeItem: () => undefined }
    const finish = attractDemoState(ROUND_MS)
    expect(finish.score).toBeGreaterThan(0)
    expect(loadLeaderboardSnapshot(storage).entries).toEqual([])
    expect(loadGhost(storage)).toBeNull()
    expect(setItem).not.toHaveBeenCalled()
  })

  it('selects the current daily champion and the highest ranked score', () => {
    expect(attractHighlights(snapshot, new Date(2026, 11, 13))).toEqual({
      champion: snapshot.dailyChampions['2026-12-13'],
      highScore: snapshot.entries[1],
    })
    expect(attractHighlights({ ...snapshot, entries: [], dailyChampions: {}, personalBests: {}, mostEfficient: null }, new Date(2026, 11, 13)))
      .toEqual({ champion: null, highScore: null })
  })
})