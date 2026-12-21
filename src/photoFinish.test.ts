import { describe, expect, it } from 'vitest'
import { explainPhotoFinish, type PhotoFinishRun } from './photoFinish'

const player: PhotoFinishRun = {
  label: 'YOU',
  score: 4_650,
  unnecessaryLaneChanges: 2,
  recordedAt: '2026-12-13T12:00:00.000Z',
}

const earlierRival: PhotoFinishRun = {
  label: 'ACE',
  score: 4_650,
  unnecessaryLaneChanges: 0,
  recordedAt: '2026-12-13T11:00:00.000Z',
}

describe('photo-finish explanation', () => {
  it('explains a score tie won by fewer extra moves', () => {
    const result = explainPhotoFinish(player, earlierRival)!

    expect(result).toMatchObject({
      winner: 'rival',
      reason: 'efficiency',
      rows: [
        { label: 'Score', player: 4_650, rival: 4_650 },
        { label: 'Extra moves', player: 2, rival: 0 },
      ],
      explanation: 'ACE wins with 2 fewer extra moves.',
    })
  })

  it('explains when the player wins on efficiency and uses singular wording', () => {
    const result = explainPhotoFinish(
      { ...player, unnecessaryLaneChanges: 0 },
      { ...earlierRival, unnecessaryLaneChanges: 1 },
    )!

    expect(result.winner).toBe('player')
    expect(result.explanation).toBe('You win with 1 fewer extra move.')
  })

  it('uses the earlier recorded run when extra moves are equal', () => {
    const sameEfficiency = { ...earlierRival, unnecessaryLaneChanges: 2 }

    expect(explainPhotoFinish(player, sameEfficiency)).toMatchObject({
      winner: 'rival',
      reason: 'earlier',
      explanation: 'ACE ranks higher on the board for finishing earlier.',
    })
    expect(explainPhotoFinish({ ...player, recordedAt: '2026-12-13T10:00:00.000Z' }, sameEfficiency)).toMatchObject({
      winner: 'player',
      reason: 'earlier',
      explanation: 'You rank higher on the board for finishing earlier.',
    })
  })

  it('shows missing legacy efficiency as unrecorded', () => {
    const result = explainPhotoFinish(
      { ...player, unnecessaryLaneChanges: undefined },
      earlierRival,
    )!

    expect(result).toMatchObject({
      winner: 'rival',
      reason: 'unrecorded',
      rows: [{ label: 'Score', player: 4_650, rival: 4_650 }, { label: 'Extra moves', player: null, rival: 0 }],
      explanation: 'ACE wins because your extra-move count was not recorded.',
    })
  })

  it('reports an exact tie when score, efficiency, and timestamp all match', () => {
    const result = explainPhotoFinish(player, { ...player, label: 'ACE' })!

    expect(result).toMatchObject({
      winner: null,
      reason: 'level',
      explanation: 'These runs are level on score, extra moves, and recorded time.',
    })
  })

  it('does not show a photo finish for different scores', () => {
    expect(explainPhotoFinish(player, { ...earlierRival, score: 4_649 })).toBeNull()
  })
})