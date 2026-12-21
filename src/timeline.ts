import { BONUSES, comboMultiplier, COURSE, PERFECT_RUN_POINTS, ROUND_MS, type GateType, type PrecisionRating, type RoundEvent } from './game'

export interface RaceTimelineMarker {
  type: 'gate' | 'bonus'
  number: number
  atMs: number
  success: boolean
  points: number
  combo: number
  multiplier: number
  positionPercent: number
  gateType?: GateType
  precisionRating?: PrecisionRating
}

export interface RaceTimeline {
  markers: RaceTimelineMarker[]
  gatesCleared: number
  totalGates: number
  accuracyPercent: number
  missedGates: RaceTimelineMarker[]
  bonusesCollected: number
  totalBonuses: number
  missedBonuses: number
  longestCombo: { length: number; lostAtGate: number | null }
  gatesToPerfect: number
}

const NUMBER_WORDS: Record<number, string> = {
  1: 'one',
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
  9: 'nine',
  10: 'ten',
}

function numberWord(value: number): string {
  return NUMBER_WORDS[value] ?? value.toLocaleString()
}

export function raceTimeline(events: readonly RoundEvent[]): RaceTimeline {
  const gateNumbers = new Map<number, number>()
  const gateTypes = new Map<number, GateType>()
  const bonusNumbers = new Map<number, number>()
  COURSE.forEach((gate, index) => {
    gateNumbers.set(gate.atMs, index + 1)
    gateTypes.set(gate.atMs, gate.type)
  })
  BONUSES.forEach((bonus, index) => bonusNumbers.set(bonus.atMs, index + 1))

  const markers = events
    .filter((event) => (event.type === 'gate' ? gateNumbers.has(event.atMs) : bonusNumbers.has(event.atMs)))
    .map((event) => ({
      type: event.type,
      number: (event.type === 'gate' ? gateNumbers : bonusNumbers).get(event.atMs)!,
      atMs: event.atMs,
      success: event.success,
      points: event.points + (event.perfectRun ? PERFECT_RUN_POINTS : 0),
      combo: event.combo,
      multiplier: event.type === 'gate' && event.success ? comboMultiplier(event.combo) : 1,
      positionPercent: event.atMs / ROUND_MS,
      ...(event.type === 'gate' && { gateType: gateTypes.get(event.atMs) }),
      ...(event.precisionRating && { precisionRating: event.precisionRating }),
    } satisfies RaceTimelineMarker))
    .sort((a, b) => a.atMs - b.atMs)

  const gates = markers.filter((marker) => marker.type === 'gate')
  const bonuses = markers.filter((marker) => marker.type === 'bonus')
  const gatesCleared = gates.filter((gate) => gate.success).length
  let longestCombo = { length: 0, lostAtGate: null as number | null }
  let currentCombo = 0

  for (const gate of gates) {
    if (gate.success) {
      currentCombo += 1
    } else {
      if (currentCombo > longestCombo.length) {
        longestCombo = { length: currentCombo, lostAtGate: gate.number }
      }
      currentCombo = 0
    }
  }
  if (currentCombo > longestCombo.length) {
    longestCombo = { length: currentCombo, lostAtGate: null }
  }

  const totalGates = COURSE.length
  const totalBonuses = BONUSES.length

  return {
    markers,
    gatesCleared,
    totalGates,
    accuracyPercent: totalGates === 0 ? 0 : Math.round(gatesCleared / totalGates * 100),
    missedGates: gates.filter((gate) => !gate.success),
    bonusesCollected: bonuses.filter((bonus) => bonus.success).length,
    totalBonuses,
    missedBonuses: bonuses.filter((bonus) => !bonus.success).length,
    longestCombo,
    gatesToPerfect: totalGates - gatesCleared,
  }
}

export function timelineInsights(timeline: RaceTimeline): string[] {
  const insights: string[] = []

  if (timeline.longestCombo.length > 0) {
    insights.push(timeline.longestCombo.lostAtGate === null
      ? 'Your longest combo ran to the finish.'
      : `You lost your longest combo at gate ${timeline.longestCombo.lostAtGate}.`)
  }

  if (timeline.gatesToPerfect === 0) {
    insights.push(`Full clear! You earned the ${PERFECT_RUN_POINTS}-point gate bonus.`)
  } else {
    insights.push(`Clear ${numberWord(timeline.gatesToPerfect)} more ${timeline.gatesToPerfect === 1 ? 'gate' : 'gates'} to earn the full-clear bonus.`)
  }

  if (timeline.missedBonuses > 0) {
    insights.push(`You missed ${numberWord(timeline.missedBonuses)} bonus ${timeline.missedBonuses === 1 ? 'signal' : 'signals'}.`)
  }
  if (timeline.gatesCleared === 0) insights.push('No gates cleared this run.')

  return insights
}