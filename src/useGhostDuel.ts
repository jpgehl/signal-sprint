import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createRoundReplay, ROUND_MS, type GameState } from './game'
import {
  advanceLeadTracker,
  compareWithGhost,
  formatGhostGap,
  ghostDuelStats,
  ghostRunSummary,
  ghostStateAt,
  INITIAL_LEAD_TRACKER,
  recordGap,
  type GhostRun,
  type LeadTracker,
} from './ghost'
import type { LeaderboardEntry } from './leaderboard'
import { comparePerformance } from './ranking'
import { playSound } from './sound'

export function useGhostDuel(game: GameState, ghost: GhostRun | null, roundGhost: GhostRun | null, roundRecord: LeaderboardEntry | null) {
  const [leadCue, setLeadCue] = useState<{ kind: 'overtake' | 'lead-lost'; id: number; rival: string } | null>(null)
  const leadTracker = useRef<LeadTracker | null>(null)
  const leadCueTimer = useRef<number | null>(null)
  const leadCueSequence = useRef(0)
  const ghostSummary = useMemo(() => ghost ? ghostRunSummary(ghost) : null, [ghost])
  const rivalFinal = useMemo(() => roundGhost ? ghostStateAt(roundGhost, ROUND_MS) : null, [roundGhost])
  const replay = useMemo(() => createRoundReplay(), [roundGhost])
  const ghostGame = game.phase === 'running' && roundGhost
    ? replay(roundGhost.inputs, game.elapsedMs)
    : game.phase === 'ended' ? rivalFinal : null
  const comparison = ghostGame ? compareWithGhost(game, ghostGame) : null
  const diff = comparison?.diff
  const nextLeader = comparison?.leader
  const liveGhostGap = useMemo(() => diff === undefined ? null : formatGhostGap(diff), [diff])
  const completedGame = game.phase === 'ended' ? game : null
  const duelStats = useMemo(
    () => completedGame && rivalFinal ? ghostDuelStats(completedGame.events, rivalFinal.events) : null,
    [completedGame, rivalFinal],
  )
  const ghostGap = recordGap(game.score, roundGhost?.score ?? 0)
  const ghostRanking = roundRecord && roundGhost
    ? comparePerformance(roundRecord, roundGhost)
    : null

  const resetForRound = useCallback((nextGhost: GhostRun | null) => {
    leadTracker.current = nextGhost ? INITIAL_LEAD_TRACKER : null
    if (leadCueTimer.current !== null) window.clearTimeout(leadCueTimer.current)
    leadCueTimer.current = null
    setLeadCue(null)
  }, [])

  useEffect(() => {
    if (game.phase !== 'running' || !roundGhost || !nextLeader) return
    if (leadTracker.current === null) {
      leadTracker.current = { leader: nextLeader, lastAhead: nextLeader === 'tie' ? null : nextLeader }
      return
    }
    const { tracker, cue } = advanceLeadTracker(leadTracker.current, nextLeader)
    leadTracker.current = tracker
    if (cue === null) return
    if (leadCueTimer.current !== null) window.clearTimeout(leadCueTimer.current)
    leadCueTimer.current = null
    if (cue === 'clear') {
      setLeadCue(null)
      return
    }
    setLeadCue({ kind: cue, id: ++leadCueSequence.current, rival: roundGhost.initials })
    playSound(cue === 'overtake' ? 'overtake' : 'leadLost')
    leadCueTimer.current = window.setTimeout(() => {
      setLeadCue(null)
      leadCueTimer.current = null
    }, 850)
  }, [game.phase, nextLeader, roundGhost])

  useEffect(() => () => {
    if (leadCueTimer.current !== null) window.clearTimeout(leadCueTimer.current)
  }, [])

  return {
    ghostSummary,
    rivalFinal,
    ghostGame,
    liveGhostGap,
    duelStats,
    ghostGap,
    ghostRanking,
    leadCue,
    resetForRound,
  }
}