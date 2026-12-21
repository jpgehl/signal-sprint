import { COURSE_STAGES, stageSpeed, type GameState } from './game'

// One cycle includes both footfalls. Integrate each stage separately so a
// speed change accelerates the next step without skipping part of the stride.
export function stridePhase(elapsedMs: number, rival: boolean): number {
  let cycles = rival ? 0.35 : 0
  for (const stage of COURSE_STAGES) {
    if (elapsedMs <= stage.startMs) break
    const seconds = (Math.min(elapsedMs, stage.endMs) - stage.startMs) / 1_000
    cycles += seconds * (1.58 + 0.58 * (stageSpeed(stage.startMs) - 1))
  }
  return cycles % 1
}

export function turnLean(game: Pick<GameState, 'elapsedMs' | 'lastLaneChangeAtMs' | 'lastLaneDirection'>): number {
  if (game.lastLaneChangeAtMs === null) return 0
  const age = game.elapsedMs - game.lastLaneChangeAtMs
  if (age <= 0 || age >= 260) return 0
  return game.lastLaneDirection * 15 * Math.sin(Math.PI * Math.sqrt(age / 260))
}

// Sagittal angles from vertical, in degrees. Keys run from foot strike through
// push-off, heel recovery, high knee and forward reach to the next strike.
const thigh = [33, 15, -18, -22, 6, 46, 70, 56]
const shin = [-9, -23, -33, -82, -112, -81, -36, 5]

function cyclicAngle(keys: number[], phase: number) {
  const position = phase * keys.length
  const index = Math.floor(position)
  const t = position - index
  const at = (offset: number) => keys[(index + offset + keys.length) % keys.length]
  const slopeA = (at(1) - at(-1)) / 2
  const slopeB = (at(2) - at(0)) / 2
  return at(0) + (at(1) - at(0)) * t * t * (3 - 2 * t)
    + t * (1 - t) * ((1 - t) * slopeA - t * slopeB)
}

type Point = { x: number; y: number }

// Project fixed-length limbs onto a slightly elevated rear three-quarter view.
function joint(root: Point, length: number, degrees: number, lateral: number): Point {
  const angle = degrees * Math.PI / 180
  const forward = length * Math.sin(angle)
  return {
    x: root.x + lateral + forward * 0.26,
    y: root.y + length * Math.cos(angle) * 0.9 - forward * 0.44,
  }
}

export function strideSide(phase: number, side: -1 | 1) {
  const step = (phase + (side === 1 ? 0.5 : 0)) % 1
  const swing = Math.cos(2 * Math.PI * (step - 0.28))
  const hip = { x: side * 4.6, y: 0 }
  const knee = joint(hip, 17, cyclicAngle(thigh, step), side * 0.8)
  const ankle = joint(knee, 18, cyclicAngle(shin, step), -side * 0.65)
  const shoulder = { x: 2 + side * 9, y: -19 }
  const elbow = joint(shoulder, 13, -13 + 53 * swing, side * (5.1 + 1.2 * swing))
  const hand = joint(elbow, 12, 74 + 58 * swing, -side * (1.8 + 0.7 * swing))
  const kick = Math.max(0, -Math.cos(2 * Math.PI * (step - 0.02)))
  return { hip, knee, ankle, shoulder, elbow, hand, kick }
}
