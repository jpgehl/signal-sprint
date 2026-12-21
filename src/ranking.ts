export interface RankedRun {
  score: number
  unnecessaryLaneChanges?: number
  recordedAt: string
}

function compareEfficiency(a: RankedRun, b: RankedRun): number {
  const aUnnecessary = a.unnecessaryLaneChanges
  const bUnnecessary = b.unnecessaryLaneChanges
  if (aUnnecessary === undefined && bUnnecessary !== undefined) return 1
  if (aUnnecessary !== undefined && bUnnecessary === undefined) return -1
  return (aUnnecessary ?? 0) - (bUnnecessary ?? 0)
}

export function comparePerformance(a: RankedRun, b: RankedRun): number {
  return b.score - a.score || compareEfficiency(a, b)
}

export function compareRuns(a: RankedRun, b: RankedRun): number {
  return comparePerformance(a, b)
    || Date.parse(a.recordedAt) - Date.parse(b.recordedAt)
}

export function outranks(a: RankedRun, b: RankedRun): boolean {
  return compareRuns(a, b) < 0
}

export function compareEfficiencyRuns(a: RankedRun, b: RankedRun): number {
  return compareEfficiency(a, b)
    || b.score - a.score
    || Date.parse(a.recordedAt) - Date.parse(b.recordedAt)
}