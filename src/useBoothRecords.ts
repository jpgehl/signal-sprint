import { useEffect, useRef, useState } from 'react'
import { loadGhost, subscribeGhost } from './ghost'
import { loadLeaderboardSnapshot, subscribeLeaderboard } from './leaderboard'
import type { RoundPhase } from './game'

export function useBoothRecords(phase: RoundPhase, onOrganizerClear: () => void) {
  const [leaderboard, setLeaderboard] = useState(loadLeaderboardSnapshot)
  const [ghost, setGhost] = useState(loadGhost)
  const latest = useRef({ phase, onOrganizerClear })
  latest.current = { phase, onOrganizerClear }

  useEffect(() => {
    const unsubscribeLeaderboard = subscribeLeaderboard(setLeaderboard, () => {
      if (latest.current.phase === 'ended') latest.current.onOrganizerClear()
    })
    const unsubscribeGhost = subscribeGhost(setGhost)
    return () => {
      unsubscribeLeaderboard()
      unsubscribeGhost()
    }
  }, [])

  return { leaderboard, setLeaderboard, ghost, setGhost }
}