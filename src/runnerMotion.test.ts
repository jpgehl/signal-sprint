import { describe, expect, it } from 'vitest'
import { COURSE_STAGES, moveLane, replayRound, startRound } from './game'
import { stridePhase, strideSide, turnLean } from './runnerMotion'

describe('runner animation', () => {
  it('accelerates smoothly across stage boundaries and offsets the rival', () => {
    const advance = (ms: number, dt: number) =>
      (stridePhase(ms + dt, false) - stridePhase(ms, false) + 1) % 1
    let rate = 0
    for (const { startMs } of COURSE_STAGES) {
      const next = advance(startMs, 100)
      expect(next).toBeGreaterThan(rate)
      if (startMs > 0) expect(advance(startMs - 1, 2)).toBeCloseTo((rate + next) / 100, 6)
      expect((stridePhase(startMs, true) - stridePhase(startMs, false) + 1) % 1).toBeCloseTo(0.35)
      rate = next
    }
  })

  it('alternates footfalls and opposing arm swings with a continuous loop', () => {
    const left = strideSide(0.125, -1)
    const right = strideSide(0.125, 1)
    expect(left.ankle.y).toBeGreaterThan(right.ankle.y + 10)
    expect(left.hand.y).toBeLessThan(right.hand.y)
    expect(strideSide(0.625, -1).ankle.y).toBeCloseTo(right.ankle.y)
    expect(strideSide(1, -1)).toEqual(strideSide(0, -1))
  })

  it('leans only into actual lane changes and replays them identically', () => {
    const inputs = [{ atMs: 100, direction: -1 }, { atMs: 130, direction: -1 }, { atMs: 500, direction: 1 }] as const
    expect(turnLean(replayRound(inputs, 90))).toBe(0)
    expect(turnLean(replayRound(inputs, 165))).toBeCloseTo(-15)
    expect(turnLean(replayRound(inputs, 420))).toBe(0)
    expect(turnLean(replayRound(inputs, 565))).toBeCloseTo(15)
    expect(turnLean(replayRound(inputs, 565))).toBe(turnLean({ ...moveLane(startRound(), 1, 500), elapsedMs: 565 }))
  })
})
