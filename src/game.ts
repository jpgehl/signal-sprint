export const ROUND_MS = 45_000
export const COURSE_VERSION = 8
export const OVERDRIVE_START_MS = 39_000
export const OVERDRIVE_GATE_INTERVAL_MS = 900
export const LANE_COUNT = 3
export const START_LANE = 1
export const GATE_POINTS = 100
export const BONUS_POINTS = 150
export const PERFECT_RUN_POINTS = 250
export const LOCK_HOLD_MS = 300
export const DEEP_LOCK_HOLD_MS = 500
export const SPLIT_POINTS = 100
export const PRECISION_PERFECT_MIN_MS = 101
export const PRECISION_PERFECT_MAX_MS = 250
export const PRECISION_GREAT_MIN_MS = 251
export const PRECISION_GREAT_MAX_MS = 450
export const PRECISION_PERFECT_POINTS = 100
export const PRECISION_GREAT_POINTS = 50
export const RUNNER_TRACK_PERCENT = 82
export const MAX_TRACK_PREVIEW_MS = 8_000
export const MIN_TRACK_OBJECT_CLEARANCE_PX = 8
export const COUNTDOWN_MS = 3_000
export const COUNTDOWN_GO_MS = 700

export interface TrackMetrics {
  trackHeightPx: number
  gateRowPx: number
  bonusPx: number
}

export type Lane = 0 | 1 | 2
export type Direction = -1 | 1
export type RoundPhase = 'idle' | 'running' | 'ended'
export type GateType = 'normal' | 'lock' | 'deep-lock' | 'precision' | 'split'
export type PrecisionRating = 'perfect' | 'great' | 'safe' | 'late' | 'miss'

export type Gate = { atMs: number; safeLane: Lane } & (
  | { type: 'split'; riskLane: Lane }
  | { type: Exclude<GateType, 'split'> }
)

export function holdDuration(gate: Gate): number {
  if (gate.type === 'deep-lock') return DEEP_LOCK_HOLD_MS
  return gate.type === 'lock' ? LOCK_HOLD_MS : 0
}

export interface Bonus {
  atMs: number
  lane: Lane
  riskReward?: true
}

export interface GameState {
  phase: RoundPhase
  lane: Lane
  laneSinceMs: number
  lastLaneChangeAtMs: number | null
  lastLaneDirection: Direction | 0
  elapsedMs: number
  score: number
  gatesCleared: number
  bonusPoints: number
  combo: number
  bestCombo: number
  perfectRunBonus: number
  laneChanges: number
  events: readonly RoundEvent[]
  nextGateIndex: number
  nextBonusIndex: number
}

export interface RoundEvent {
  type: 'gate' | 'bonus'
  atMs: number
  lane: Lane
  success: boolean
  points: number
  combo: number
  perfectRun: boolean
  gateType?: GateType
  precisionBonus?: number
  precisionRating?: PrecisionRating
  stayedInLane?: boolean
  splitRoute?: 'safe' | 'risk'
  shortHold?: boolean
}

export interface LaneInput {
  atMs: number
  direction: Direction
}

export interface CourseStage {
  startMs: number
  endMs: number
  title: string
  name: string
  gateIntervalMs: number
}

export interface LaneCoachCue {
  direction: Direction
  label: string
  targetLane: Lane
}

export const COURSE_STAGES: readonly CourseStage[] = Object.freeze([
  { startMs: 0, endMs: 8_000, title: 'Warm-up', name: 'Learn controls', gateIntervalMs: 2_500 },
  { startMs: 8_000, endMs: 18_000, title: 'Acceleration', name: 'Double lane changes', gateIntervalMs: 2_000 },
  { startMs: 18_000, endMs: 30_000, title: 'Pressure', name: 'Risky bonus routes', gateIntervalMs: 1_500 },
  { startMs: 30_000, endMs: OVERDRIVE_START_MS, title: 'Surge', name: 'Rapid direction changes', gateIntervalMs: 1_150 },
  { startMs: OVERDRIVE_START_MS, endMs: ROUND_MS, title: 'Overdrive', name: 'Final sprint', gateIntervalMs: OVERDRIVE_GATE_INTERVAL_MS },
])

// One fixed course shared by every player so leaderboard scores stay comparable.
// Each gate follows the previous one by the interval of the stage it falls in.
export const COURSE: readonly Gate[] = Object.freeze([
  // Warm-up (3 gates, 2.5 s)
  { atMs: 2_500, safeLane: 1, type: 'normal' },
  { atMs: 5_000, safeLane: 0, type: 'normal' },
  { atMs: 7_500, safeLane: 1, type: 'normal' },
  // Acceleration (5 gates, 2.0 s)
  { atMs: 9_500, safeLane: 2, type: 'lock' },
  { atMs: 11_500, safeLane: 0, type: 'normal' },
  { atMs: 13_500, safeLane: 2, type: 'lock' },
  { atMs: 15_500, safeLane: 1, type: 'split', riskLane: 2 },
  { atMs: 17_500, safeLane: 0, type: 'lock' },
  // Pressure (8 gates, 1.5 s)
  { atMs: 19_000, safeLane: 2, type: 'precision' },
  { atMs: 20_500, safeLane: 1, type: 'split', riskLane: 0 },
  { atMs: 22_000, safeLane: 0, type: 'precision' },
  { atMs: 23_500, safeLane: 2, type: 'deep-lock' },
  { atMs: 25_000, safeLane: 0, type: 'precision' },
  { atMs: 26_500, safeLane: 1, type: 'precision' },
  { atMs: 28_000, safeLane: 2, type: 'normal' },
  { atMs: 29_500, safeLane: 1, type: 'normal' },
  // Surge (8 gates, 1.15 s)
  { atMs: 30_650, safeLane: 0, type: 'lock' },
  { atMs: 31_800, safeLane: 2, type: 'precision' },
  { atMs: 32_950, safeLane: 0, type: 'deep-lock' },
  { atMs: 34_100, safeLane: 2, type: 'precision' },
  { atMs: 35_250, safeLane: 1, type: 'lock' },
  { atMs: 36_400, safeLane: 0, type: 'precision' },
  { atMs: 37_550, safeLane: 2, type: 'deep-lock' },
  { atMs: 38_700, safeLane: 1, type: 'precision' },
  // Overdrive (6 gates, 0.9 s; one final Precision gate)
  { atMs: 39_600, safeLane: 0, type: 'lock' },
  { atMs: 40_500, safeLane: 2, type: 'normal' },
  { atMs: 41_400, safeLane: 1, type: 'lock' },
  { atMs: 42_300, safeLane: 0, type: 'normal' },
  { atMs: 43_200, safeLane: 2, type: 'lock' },
  { atMs: 44_100, safeLane: 0, type: 'precision' },
] as const satisfies readonly Gate[])

export const FINISH_MS = COURSE[COURSE.length - 1].atMs

export const BONUSES: readonly Bonus[] = Object.freeze([
  { atMs: 14_500, lane: 0 },
  { atMs: 21_250, lane: 2 },
  { atMs: 25_750, lane: 2, riskReward: true },
  { atMs: 35_825, lane: 2 },
  { atMs: 41_850, lane: 2, riskReward: true },
] as const satisfies readonly Bonus[])

export function stageAt(elapsedMs: number): CourseStage {
  return COURSE_STAGES.find((stage) => elapsedMs < stage.endMs) ?? COURSE_STAGES[COURSE_STAGES.length - 1]
}

export function safeLanePreviewCount(elapsedMs: number): 0 | 1 | 2 {
  const stageIndex = COURSE_STAGES.indexOf(stageAt(elapsedMs))
  if (stageIndex <= 1) return 2
  if (stageIndex === 2) return 1
  return 0
}

export function comboMultiplier(combo: number): number {
  if (combo >= 5) return 2
  if (combo >= 3) return 1.5
  return 1
}

export const MAX_SCORE = PERFECT_RUN_POINTS + BONUSES.length * BONUS_POINTS
  + COURSE.reduce((score, gate, i) => score + GATE_POINTS * comboMultiplier(i + 1)
    + (gate.type === 'precision' ? PRECISION_PERFECT_POINTS : gate.type === 'split' ? SPLIT_POINTS : 0), 0)

export function countdownLabel(msUntilStart: number): '3' | '2' | '1' | 'GO' | null {
  if (msUntilStart > 2_000) return '3'
  if (msUntilStart > 1_000) return '2'
  if (msUntilStart > 0) return '1'
  if (msUntilStart >= -COUNTDOWN_GO_MS) return 'GO'
  return null
}

export function stageSpeed(elapsedMs: number): number {
  const stageIndex = COURSE_STAGES.indexOf(stageAt(elapsedMs))
  return [1, 1.2, 1.45, 1.75, 2.1][stageIndex]
}

export function isPersonalRecord(score: number, bestScore: number): boolean {
  return score > bestScore
}

export function createInitialState(): GameState {
  return {
    phase: 'idle',
    lane: START_LANE,
    laneSinceMs: 0,
    lastLaneChangeAtMs: null,
    lastLaneDirection: 0,
    elapsedMs: 0,
    score: 0,
    gatesCleared: 0,
    bonusPoints: 0,
    combo: 0,
    bestCombo: 0,
    perfectRunBonus: 0,
    laneChanges: 0,
    events: [],
    nextGateIndex: 0,
    nextBonusIndex: 0,
  }
}

export function startRound(): GameState {
  return { ...createInitialState(), phase: 'running' }
}

export function insertInput(inputs: readonly LaneInput[], input: LaneInput): LaneInput[] {
  if (!inputs.length || inputs[inputs.length - 1].atMs <= input.atMs) return [...inputs, input]
  const insertionIndex = inputs.findIndex((existing) => existing.atMs > input.atMs)
  return [...inputs.slice(0, insertionIndex), input, ...inputs.slice(insertionIndex)]
}

// Input lists are immutable. Advance from the last frame unless a delayed
// event changes the processed prefix, or playback seeks backwards.
export function createRoundReplay() {
  let state = startRound()
  let previous: readonly LaneInput[] = []
  let cursor = 0
  return (inputs: readonly LaneInput[], elapsedMs: number): GameState => {
    if (elapsedMs < state.elapsedMs || (inputs !== previous && (
      inputs.length < cursor || inputs[cursor]?.atMs < state.elapsedMs ||
      inputs.some((input, i) => i < cursor && input !== previous[i])
    ))) {
      state = startRound()
      cursor = 0
    }
    previous = inputs
    while (cursor < inputs.length && inputs[cursor].atMs <= elapsedMs && state.phase === 'running') {
      const input = inputs[cursor++]
      state = moveLane(state, input.direction, input.atMs)
    }
    state = advanceTo(state, elapsedMs)
    return state
  }
}

export function replayRound(inputs: readonly LaneInput[], elapsedMs: number): GameState {
  const ordered = inputs.every((input, i) => !i || input.atMs >= inputs[i - 1].atMs)
  return createRoundReplay()(ordered ? inputs : [...inputs].sort((a, b) => a.atMs - b.atMs), elapsedMs)
}

const trackLayout = [
  ...COURSE.map(gate => ({ atMs: gate.atMs, bonus: false })),
  ...BONUSES.map(bonus => ({ atMs: bonus.atMs, bonus: true })),
].sort((a, b) => a.atMs - b.atMs)

interface TrackWindow { minimum: number; entryScale: number }
const measuredWindows = new WeakMap<TrackMetrics, Map<number, TrackWindow>>()

// CourseTrack replaces the measurement object only when its dimensions change.
function trackWindows(metrics: TrackMetrics) {
  const cached = measuredWindows.get(metrics)
  if (cached) return cached
  const runway = metrics.trackHeightPx * RUNNER_TRACK_PERCENT / 100
  const objects = trackLayout.map(({ atMs, bonus }) => ({
    atMs, heightPx: bonus ? metrics.bonusPx : metrics.gateRowPx,
  }))
  const windows = new Map<number, TrackWindow>()
  for (let i = 1; i < objects.length; i++) {
    const current = objects[i]
    windows.set(current.atMs, {
      minimum: requiredTrackWindowMs(objects[i - 1], current, runway),
      entryScale: 1 + current.heightPx / (2 * runway),
    })
  }
  measuredWindows.set(metrics, windows)
  return windows
}

function requiredTrackWindowMs(
  previous: { atMs: number; heightPx: number },
  current: { atMs: number; heightPx: number },
  runway: number,
): number {
  const averageHeight = (current.heightPx + previous.heightPx) / 2
  const clearancePx = Math.max(MIN_TRACK_OBJECT_CLEARANCE_PX, averageHeight / 2)
  return runway * (current.atMs - previous.atMs) / (averageHeight + clearancePx)
}

export function trackPreviewWindowMs(elapsedMs: number, metrics?: TrackMetrics | null): number {
  if (!metrics || ![metrics.trackHeightPx, metrics.gateRowPx, metrics.bonusPx].every((value) => Number.isFinite(value) && value > 0)) {
    return MAX_TRACK_PREVIEW_MS
  }

  const runway = metrics.trackHeightPx * RUNNER_TRACK_PERCENT / 100
  if (runway <= 0) return MAX_TRACK_PREVIEW_MS

  let windowMs = MAX_TRACK_PREVIEW_MS
  const time = Number.isFinite(elapsedMs) ? elapsedMs : 0
  for (const [atMs, { minimum, entryScale }] of trackWindows(metrics)) {
    windowMs = Math.min(windowMs, Math.max(minimum, (atMs - time) / entryScale))
  }

  return windowMs
}

export function isInTrackPreview(
  atMs: number,
  elapsedMs: number,
  windowMs: number,
  objectPx: number,
  metrics?: TrackMetrics | null,
): boolean {
  const timeUntilObject = atMs - elapsedMs
  const validWindow = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : MAX_TRACK_PREVIEW_MS
  const runway = metrics && Number.isFinite(metrics.trackHeightPx) && metrics.trackHeightPx > 0
    ? metrics.trackHeightPx * RUNNER_TRACK_PERCENT / 100
    : 0
  const halfHeightRatio = runway > 0 && Number.isFinite(objectPx) && objectPx > 0
    ? objectPx / (2 * runway)
    : 0

  if (runway > 0 && metrics && Number.isFinite(objectPx) && objectPx > 0) {
    const limit = trackWindows(metrics).get(atMs)
    if (limit && validWindow > limit.minimum) return false
  }

  return timeUntilObject >= -1_000 && timeUntilObject <= validWindow * (1 + halfHeightRatio)
}

export function trackPositionPercent(atMs: number, elapsedMs: number, windowMs = MAX_TRACK_PREVIEW_MS): number {
  const validWindow = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : MAX_TRACK_PREVIEW_MS
  return RUNNER_TRACK_PERCENT - ((atMs - elapsedMs) / validWindow) * RUNNER_TRACK_PERCENT
}

export function advanceTo(state: GameState, elapsedMs: number): GameState {
  if (state.phase !== 'running') return state

  const requestedTime = Number.isFinite(elapsedMs) ? elapsedMs : state.elapsedMs
  const targetTime = Math.max(state.elapsedMs, Math.min(ROUND_MS, requestedTime))
  let next = state

  while (true) {
    const gate = COURSE[next.nextGateIndex]
    const bonus = BONUSES[next.nextBonusIndex]
    const gateIsNext = gate !== undefined && gate.atMs <= targetTime
    const bonusIsNext = bonus !== undefined && bonus.atMs <= targetTime

    if (!gateIsNext && !bonusIsNext) break

    if (gateIsNext && (!bonusIsNext || gate.atMs <= bonus.atMs)) {
      const risk = gate.type === 'split' && next.lane === gate.riskLane
      const correctLane = next.lane === gate.safeLane || risk
      const shortHold = correctLane && next.laneSinceMs > gate.atMs - holdDuration(gate)
      const cleared = correctLane && !shortHold
      const precisionLeadMs = next.lastLaneChangeAtMs === null
        ? null
        : gate.atMs - next.lastLaneChangeAtMs
      const precisionRating = gate.type === 'precision'
        ? cleared ? ratePrecisionEntry(precisionLeadMs) : 'miss'
        : undefined
      const precisionBonus = precisionRating === 'perfect'
        ? PRECISION_PERFECT_POINTS
        : precisionRating === 'great' ? PRECISION_GREAT_POINTS : 0
      const combo = cleared ? next.combo + 1 : 0
      const gatesCleared = next.gatesCleared + (cleared ? 1 : 0)
      const perfectRunBonus = cleared && gatesCleared === COURSE.length ? PERFECT_RUN_POINTS : next.perfectRunBonus
      const points = cleared ? GATE_POINTS * comboMultiplier(combo) + precisionBonus + (risk ? SPLIT_POINTS : 0) : 0
      const event: RoundEvent = {
        type: 'gate',
        atMs: gate.atMs,
        lane: next.lane,
        success: cleared,
        points,
        combo,
        perfectRun: perfectRunBonus > next.perfectRunBonus,
        gateType: gate.type,
        precisionBonus,
        ...(precisionRating && { precisionRating }),
        ...(precisionRating === 'safe' && next.laneSinceMs <= (COURSE[next.nextGateIndex - 1]?.atMs ?? 0)
          && { stayedInLane: true }),
        ...(shortHold && { shortHold }),
        ...(gate.type === 'split' && cleared && { splitRoute: risk ? 'risk' : 'safe' }),
      }
      next = {
        ...next,
        score: next.score + points + (event.perfectRun ? PERFECT_RUN_POINTS : 0),
        gatesCleared,
        combo,
        bestCombo: Math.max(next.bestCombo, combo),
        perfectRunBonus,
        events: [...next.events, event],
        nextGateIndex: next.nextGateIndex + 1,
      }
    } else if (bonusIsNext) {
      const collected = next.lane === bonus.lane
      const event: RoundEvent = {
        type: 'bonus',
        atMs: bonus.atMs,
        lane: bonus.lane,
        success: collected,
        points: collected ? BONUS_POINTS : 0,
        combo: next.combo,
        perfectRun: false,
      }
      next = {
        ...next,
        score: next.score + event.points,
        bonusPoints: next.bonusPoints + event.points,
        events: [...next.events, event],
        nextBonusIndex: next.nextBonusIndex + 1,
      }
    }
  }

  if (next === state && targetTime === state.elapsedMs) return state
  return {
    ...next,
    elapsedMs: targetTime,
    phase: targetTime >= ROUND_MS ? 'ended' : 'running',
  }
}

function ratePrecisionEntry(leadMs: number | null): PrecisionRating {
  if (leadMs === null || leadMs < 1 || leadMs > PRECISION_GREAT_MAX_MS) return 'safe'
  if (leadMs >= PRECISION_GREAT_MIN_MS) return 'great'
  if (leadMs >= PRECISION_PERFECT_MIN_MS) return 'perfect'
  return 'late'
}

export function moveLane(state: GameState, direction: Direction, elapsedMs: number): GameState {
  const advanced = advanceTo(state, elapsedMs)
  if (advanced.phase !== 'running' || advanced.elapsedMs >= FINISH_MS) return advanced

  const nextLane = Math.max(0, Math.min(LANE_COUNT - 1, advanced.lane + direction)) as Lane
  return {
    ...advanced,
    lane: nextLane,
    laneSinceMs: nextLane === advanced.lane ? advanced.laneSinceMs : advanced.elapsedMs,
    lastLaneChangeAtMs: nextLane === advanced.lane ? advanced.lastLaneChangeAtMs : advanced.elapsedMs,
    lastLaneDirection: nextLane === advanced.lane ? advanced.lastLaneDirection : direction,
    laneChanges: advanced.laneChanges + (nextLane === advanced.lane ? 0 : 1),
  }
}

export function minimumLaneChanges(events: readonly RoundEvent[]): number {
  const targets = events
    .filter((event) => event.success)
    .sort((a, b) => a.atMs - b.atMs)
  let lane: Lane = START_LANE
  let changes = 0

  for (const target of targets) {
    changes += Math.abs(target.lane - lane)
    lane = target.lane
  }

  return changes
}

export function unnecessaryLaneChanges(state: Pick<GameState, 'laneChanges' | 'events'>): number {
  return Math.max(0, state.laneChanges - minimumLaneChanges(state.events))
}

export function keyToDirection(key: string, repeat: boolean): Direction | null {
  if (repeat) return null
  if (key === 'ArrowLeft') return -1
  if (key === 'ArrowRight') return 1
  return null
}

export function laneCoachCue(state: GameState): LaneCoachCue | null {
  if (state.phase !== 'running' || state.elapsedMs >= COURSE_STAGES[0].endMs || state.nextGateIndex === 0) return null

  const gate = COURSE[state.nextGateIndex]
  if (!gate || gate.atMs >= COURSE_STAGES[0].endMs || gate.safeLane === state.lane) return null

  const direction: Direction = gate.safeLane < state.lane ? -1 : 1
  return {
    direction,
    label: direction === -1 ? '← MOVE LEFT' : 'MOVE RIGHT →',
    targetLane: gate.safeLane,
  }
}

export function upcomingSafeLanes(state: GameState, count: number): Lane[] {
  return COURSE.slice(state.nextGateIndex, state.nextGateIndex + count).map((gate) => gate.safeLane)
}