import {
  COURSE, DEEP_LOCK_HOLD_MS, LOCK_HOLD_MS, MAX_SCORE, PRECISION_PERFECT_MAX_MS,
  PRECISION_PERFECT_MIN_MS, SPLIT_POINTS, unnecessaryLaneChanges, type GameState,
} from './game'

export function raceGrade(score: number) {
  const percent = score * 100 / MAX_SCORE
  if (percent >= 100) return 'S+'
  if (percent >= 95) return 'S'
  if (percent >= 85) return 'A'
  if (percent >= 70) return 'B'
  if (percent >= 50) return 'C'
  return 'D'
}

export function raceReport(game: Pick<GameState, 'events' | 'score' | 'laneChanges'>) {
  const { events, score } = game
  const precision = events.filter(e => e.gateType === 'precision')
  const perfect = precision.filter(e => e.precisionRating === 'perfect').length
  const great = precision.filter(e => e.precisionRating === 'great').length
  const stayed = precision.find(e => e.stayedInLane)
  const early = great + precision.filter(e => e.precisionRating === 'safe' && !e.stayedInLane).length
  const late = precision.filter(e => e.precisionRating === 'late').length
  const risk = events.filter(e => e.splitRoute === 'risk').length
  const signals = events.filter(e => e.type === 'bonus' && e.success).length
  const short = events.find(e => e.shortHold)
  const miss = events.find(e => e.type === 'gate' && !e.success)
  const splits = COURSE.filter(gate => gate.type === 'split').length

  function coaching() {
    if (short) {
      const deep = short.gateType === 'deep-lock'
      return `At ${short.atMs / 1000}s, hold the lane for ${deep ? DEEP_LOCK_HOLD_MS : LOCK_HOLD_MS} ms through the gate.`
    }
    if (miss) {
      const index = COURSE.findIndex(gate => gate.atMs === miss.atMs)
      const lane = ['left', 'center', 'right'][COURSE[index].safeLane]
      return `Aim for the ${lane} lane at gate ${index + 1} (${miss.atMs / 1000}s) to keep your combo.`
    }
    if (stayed) return `At ${stayed.atMs / 1000}s, staying put clears gold. Switch back ${PRECISION_PERFECT_MIN_MS}–${PRECISION_PERFECT_MAX_MS} ms before it for Perfect.`
    if (late || early) {
      return `Enter gold ${late > early ? 'earlier' : 'later'}, ${PRECISION_PERFECT_MIN_MS}–${PRECISION_PERFECT_MAX_MS} ms before crossing.`
    }
    if (risk < splits) return `Try the outside route at a Split gate for ${SPLIT_POINTS} extra points.`
    const missedSignal = events.find(e => e.type === 'bonus' && !e.success)
    if (missedSignal) return `Chase the missed signal at ${missedSignal.atMs / 1000}s.`
    return unnecessaryLaneChanges(game) > 0
      ? 'Maximum score! Cut extra moves to win a tie.'
      : 'Perfect timing and the shortest route!'
  }

  return { grade: raceGrade(score), remaining: MAX_SCORE - score, perfect, great, late, early, risk, splits,
    precisionCount: precision.length, signals, tip: coaching() }
}
