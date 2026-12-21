import { compareRuns } from './ranking'

export interface PhotoFinishRun {
  label: string
  score: number
  unnecessaryLaneChanges?: number
  recordedAt: string
}

export interface PhotoFinishRow {
  label: 'Score' | 'Extra moves'
  player: number | null
  rival: number | null
}

export interface PhotoFinishExplanation {
  playerLabel: string
  rivalLabel: string
  winner: 'player' | 'rival' | null
  reason: 'efficiency' | 'earlier' | 'unrecorded' | 'level'
  rows: PhotoFinishRow[]
  explanation: string
}

function displayWinner(winner: 'player' | 'rival', player: PhotoFinishRun, rival: PhotoFinishRun): string {
  return winner === 'player' ? 'You' : rival.label || player.label
}

function winnerVerb(winner: 'player' | 'rival'): string {
  return winner === 'player' ? 'win' : 'wins'
}

export function explainPhotoFinish(
  player: PhotoFinishRun,
  rival: PhotoFinishRun,
): PhotoFinishExplanation | null {
  if (player.score !== rival.score) return null

  const comparison = compareRuns(player, rival)
  const winner = comparison < 0 ? 'player' : comparison > 0 ? 'rival' : null
  const rows: PhotoFinishRow[] = [
    { label: 'Score', player: player.score, rival: rival.score },
    {
      label: 'Extra moves',
      player: player.unnecessaryLaneChanges ?? null,
      rival: rival.unnecessaryLaneChanges ?? null,
    },
  ]

  if (player.unnecessaryLaneChanges !== undefined && rival.unnecessaryLaneChanges !== undefined
    && player.unnecessaryLaneChanges !== rival.unnecessaryLaneChanges) {
    const efficientWinner = player.unnecessaryLaneChanges < rival.unnecessaryLaneChanges ? 'player' : 'rival'
    const extraMoves = Math.abs(player.unnecessaryLaneChanges - rival.unnecessaryLaneChanges)
    const noun = extraMoves === 1 ? 'extra move' : 'extra moves'
    const winnerLabel = displayWinner(efficientWinner, player, rival)
    return {
      playerLabel: player.label,
      rivalLabel: rival.label,
      winner: efficientWinner,
      reason: 'efficiency',
      rows,
      explanation: `${winnerLabel} ${winnerVerb(efficientWinner)} with ${extraMoves} fewer ${noun}.`,
    }
  }

  if (player.unnecessaryLaneChanges === undefined || rival.unnecessaryLaneChanges === undefined) {
    const winnerLabel = winner ? displayWinner(winner, player, rival) : null
    let explanation: string
    if (player.unnecessaryLaneChanges === undefined && rival.unnecessaryLaneChanges === undefined) {
      const earlierRun = winner === 'player' ? 'your run' : 'their run'
      explanation = winnerLabel
        ? `${winnerLabel} ${winnerVerb(winner!)} because ${earlierRun} was recorded earlier; extra-move counts were not recorded.`
        : 'These runs are level on score and recorded time; extra-move counts were not recorded.'
    } else {
      const missingRun = player.unnecessaryLaneChanges === undefined ? player : rival
      explanation = winnerLabel
        ? `${winnerLabel} ${winnerVerb(winner!)} because ${missingRun.label === 'YOU' ? 'your' : `${missingRun.label}'s`} extra-move count was not recorded.`
        : `The extra-move count for ${missingRun.label === 'YOU' ? 'your run' : missingRun.label} was not recorded.`
    }

    return {
      playerLabel: player.label,
      rivalLabel: rival.label,
      winner,
      reason: 'unrecorded',
      rows,
      explanation,
    }
  }

  if (Date.parse(player.recordedAt) !== Date.parse(rival.recordedAt)) {
    const winnerLabel = displayWinner(winner!, player, rival)
    return {
      playerLabel: player.label,
      rivalLabel: rival.label,
      winner,
      reason: 'earlier',
      rows,
      explanation: `${winnerLabel} ${winner === 'player' ? 'rank' : 'ranks'} higher on the board for finishing earlier.`,
    }
  }

  return {
    playerLabel: player.label,
    rivalLabel: rival.label,
    winner: null,
    reason: 'level',
    rows,
    explanation: 'These runs are level on score, extra moves, and recorded time.',
  }
}