import { useCallback, useEffect, useRef, useState } from 'react'
import { ROUND_MS, unnecessaryLaneChanges, type GameState, type LaneInput } from './game'
import { saveGhostIfRecord, type GhostRun } from './ghost'
import {
  isValidInitials,
  recordLeaderboardRun,
  snapshotPersonalBestEntry,
  type LeaderboardEntry,
  type LeaderboardSnapshot,
} from './leaderboard'
import { outranks } from './ranking'
import { createLeaderboardEntryId } from './format'
import { playSound } from './sound'

export function useRoundResult({ game, initials, leaderboard, laneInputs, roundCompletionAt, setLeaderboard, setGhost }: {
  game: GameState
  initials: string
  leaderboard: LeaderboardSnapshot
  laneInputs: readonly LaneInput[]
  roundCompletionAt: { current: number | null }
  setLeaderboard: (snapshot: LeaderboardSnapshot) => void
  setGhost: (ghost: GhostRun | null) => void
}) {
  const [personalRecord, setPersonalRecord] = useState(false)
  const [ghostRecord, setGhostRecord] = useState(false)
  const [saveWarnings, setSaveWarnings] = useState({ score: false, ghost: false })
  const [roundRecord, setRoundRecord] = useState<LeaderboardEntry | null>(null)
  const handledResult = useRef(false)

  const resetRoundResult = useCallback(() => {
    setPersonalRecord(false)
    setGhostRecord(false)
    setSaveWarnings({ score: false, ghost: false })
    setRoundRecord(null)
  }, [])

  useEffect(() => {
    // A reset can refresh the board while the previous result is still mounted.
    if (game.phase === 'running') handledResult.current = false
    if (game.phase !== 'ended' || handledResult.current) return
    handledResult.current = true
    if (!isValidInitials(initials)) return
    const previousBest = snapshotPersonalBestEntry(leaderboard, initials)
    const entry: LeaderboardEntry = {
      id: createLeaderboardEntryId(),
      initials,
      score: game.score,
      gatesCleared: game.gatesCleared,
      bonusPoints: game.bonusPoints,
      bestCombo: game.bestCombo,
      recordedAt: new Date(roundCompletionAt.current ?? Date.now()).toISOString(),
      laneChanges: game.laneChanges,
      unnecessaryLaneChanges: unnecessaryLaneChanges(game),
    }
    const leaderboardResult = recordLeaderboardRun(entry)
    setLeaderboard(leaderboardResult.snapshot)
    setRoundRecord(entry)
    const isRecord = leaderboardResult.saved && (!previousBest || outranks(entry, previousBest))
    setPersonalRecord(isRecord)
    const candidate: GhostRun = {
      initials,
      score: game.score,
      inputs: laneInputs.filter((input) => input.atMs <= ROUND_MS),
      recordedAt: entry.recordedAt,
      unnecessaryLaneChanges: unnecessaryLaneChanges(game),
    }
    const ghostResult = saveGhostIfRecord(candidate)
    setGhost(ghostResult.ghost)
    setGhostRecord(ghostResult.saved)
    setSaveWarnings({ score: !leaderboardResult.saved, ghost: ghostResult.failed })
    playSound(isRecord || ghostResult.saved ? 'record' : 'finish')
  }, [game, initials, leaderboard, laneInputs, roundCompletionAt, setGhost, setLeaderboard])

  return { personalRecord, ghostRecord, saveWarnings, roundRecord, resetRoundResult }
}