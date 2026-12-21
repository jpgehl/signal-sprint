import { BONUSES, COURSE, START_LANE, holdDuration, type LaneInput } from './game'

// Independent test route with time for each keypress, including two-lane turns.
export function routeInputs(precisionMs = 400, risk = false, includeLastSignal = true): LaneInput[] {
  const targets = [
    ...COURSE.map(gate => ({
      atMs: gate.atMs,
      lane: risk && gate.type === 'split' ? gate.riskLane : gate.safeLane,
      lead: gate.type === 'precision' ? precisionMs : Math.max(150, holdDuration(gate) + 100),
    })),
    ...BONUSES.filter(b => includeLastSignal || b.atMs !== 41_850)
      .map(b => ({ ...b, lead: 200 })),
  ].sort((a, b) => a.atMs - b.atMs)
  const inputs: LaneInput[] = []
  let lane: number = START_LANE
  for (const target of targets) {
    let atMs = target.atMs - target.lead - 150 * (Math.abs(target.lane - lane) - 1)
    while (lane !== target.lane) {
      const direction = target.lane < lane ? -1 : 1
      inputs.push({ atMs, direction })
      lane += direction
      atMs += 150
    }
  }
  return inputs
}
