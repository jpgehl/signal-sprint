import {
  BONUSES,
  COURSE,
  holdDuration,
  ROUND_MS,
  START_LANE,
  replayRound,
  type Direction,
  type GameState,
  type Lane,
  type LaneInput,
  type RoundEvent,
} from './game'
import {
  snapshotDailyChampion,
  topScores,
  type LeaderboardEntry,
  type LeaderboardSnapshot,
} from './leaderboard'

export const ATTRACT_IDLE_MS = 20_000
export const ATTRACT_LOOP_HOLD_MS = 3_000
export const ATTRACT_INTERACTION_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'click'] as const
export const ATTRACT_DEMO_LABEL = 'DEMO'

function createAttractDemoInputs(): readonly LaneInput[] {
  const targets = [
    ...COURSE.map((gate) => ({
      atMs: gate.atMs,
      lane: gate.type === 'split' ? gate.riskLane : gate.safeLane,
      hold: holdDuration(gate),
    })),
    ...BONUSES.map((bonus) => ({ atMs: bonus.atMs, lane: bonus.lane, hold: 0 })),
  ].sort((a, b) => a.atMs - b.atMs)
  const reactionDelays = [350, 500, 650]
  const inputs: LaneInput[] = []
  let lane: Lane = START_LANE
  let previousAtMs = 0

  targets.forEach((target, targetIndex) => {
    const steps = Math.abs(target.lane - lane)
    const direction: Direction = target.lane > lane ? 1 : -1
    // Keep every move after the previous target and before this one, even in tight sprint gaps.
    const roomMs = Math.max(0, target.atMs - previousAtMs - Math.max(0, steps - 1) * 140)
    const reactionMs = Math.min(reactionDelays[targetIndex % reactionDelays.length], Math.max(60, Math.floor(roomMs / 2)))
    const finalMoveAt = target.atMs - Math.max(target.hold + 40, reactionMs)
    previousAtMs = target.atMs

    for (let step = 0; step < steps; step += 1) {
      inputs.push({ atMs: finalMoveAt - (steps - step - 1) * 140, direction })
    }
    lane = target.lane
  })

  return Object.freeze(inputs.map((input) => Object.freeze(input)))
}

export const ATTRACT_DEMO_INPUTS = createAttractDemoInputs()

export function attractDemoState(elapsedMs: number): GameState {
  return replayRound(ATTRACT_DEMO_INPUTS, elapsedMs)
}

export function attractFeedback(
  events: readonly RoundEvent[],
  elapsedMs: number,
  windowMs = 1_200,
): Array<{ id: string; event: RoundEvent }> {
  return events
    .filter((event) => event.atMs <= elapsedMs && elapsedMs - event.atMs <= windowMs)
    .map((event) => ({ id: `attract-${event.type}-${event.atMs}`, event }))
}

export function guardGestureClick(target: EventTarget, exitEventType: string, wakingEvent?: Event): () => void {
  if (exitEventType !== 'pointerdown' && exitEventType !== 'touchstart') return () => undefined

  const disarmEvents = exitEventType === 'touchstart'
    ? ['touchstart', 'pointerdown', 'keydown']
    : ['pointerdown', 'keydown']
  let active = true
  const cleanup = () => {
    if (!active) return
    active = false
    target.removeEventListener('click', swallowClick, true)
    for (const eventName of disarmEvents) target.removeEventListener(eventName, disarm, true)
  }
  const swallowClick = (event: Event) => {
    if (!active) return
    event.preventDefault()
    event.stopImmediatePropagation()
    cleanup()
  }
  const disarm = (event: Event) => {
    if (event === wakingEvent) return
    cleanup()
  }

  target.addEventListener('click', swallowClick, { capture: true, once: true })
  for (const eventName of disarmEvents) target.addEventListener(eventName, disarm, true)

  return cleanup
}

export interface AttractHighlights {
  champion: LeaderboardEntry | null
  highScore: LeaderboardEntry | null
}

export function shouldEnterAttract(phase: string, lastInteractionAt: number, now: number): boolean {
  return phase !== 'running' && now - lastInteractionAt >= ATTRACT_IDLE_MS
}

export function attractDemoElapsed(msSinceStart: number): number {
  const loopDuration = ROUND_MS + ATTRACT_LOOP_HOLD_MS
  if (!Number.isFinite(msSinceStart) || msSinceStart < 0) return 0
  return Math.min(msSinceStart % loopDuration, ROUND_MS)
}

export function attractHighlights(snapshot: LeaderboardSnapshot, day: Date): AttractHighlights {
  return {
    champion: snapshotDailyChampion(snapshot, day),
    highScore: topScores(snapshot.entries, 1)[0] ?? null,
  }
}