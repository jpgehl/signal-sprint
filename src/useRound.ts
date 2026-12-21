import { useCallback, useEffect, useRef, useState } from 'react'
import {
  COUNTDOWN_MS,
  countdownLabel,
  createInitialState,
  createRoundReplay,
  FINISH_MS,
  insertInput,
  keyToDirection,
  OVERDRIVE_START_MS,
  ROUND_MS,
  startRound,
  type Direction,
  type LaneInput,
} from './game'
import { playSound } from './sound'

export function useRound() {
  const [game, setGame] = useState(createInitialState)
  const [countdownText, setCountdownText] = useState<string | null>(null)
  const [roundReset, setRoundReset] = useState(false)
  const roundStartedAt = useRef<number | null>(null)
  const roundCompletionAt = useRef<number | null>(null)
  const laneInputs = useRef<LaneInput[]>([])

  const [replay] = useState(createRoundReplay)

  const recordLaneInput = useCallback((direction: Direction, timestamp: number) => {
    const startedAt = roundStartedAt.current
    const eventTimestamp = Number.isFinite(timestamp) ? timestamp : performance.now()
    if (startedAt === null || eventTimestamp < startedAt) return

    const atMs = eventTimestamp - startedAt
    if (atMs >= FINISH_MS) return
    const laneBefore = replay(laneInputs.current, atMs).lane
    laneInputs.current = insertInput(laneInputs.current, { atMs, direction })
    const next = replay(laneInputs.current, Math.max(0, performance.now() - startedAt))
    if (next.lane !== laneBefore) playSound('move', 0, atMs >= OVERDRIVE_START_MS)
    setGame(next)
  }, [replay])

  const prepareRound = useCallback(() => {
    roundStartedAt.current = performance.now() + COUNTDOWN_MS
    roundCompletionAt.current = Date.now() + COUNTDOWN_MS + ROUND_MS
    laneInputs.current = []
    setCountdownText('3')
    setGame(startRound())
  }, [])

  useEffect(() => {
    if (game.phase !== 'running') return

    let frameId = 0
    const tick = () => {
      const startedAt = roundStartedAt.current
      if (startedAt === null) return
      const now = performance.now()
      const countdown = countdownLabel(startedAt - now)
      setCountdownText((current) => current === countdown ? current : countdown)
      if (now >= startedAt) setGame(replay(laneInputs.current, now - startedAt))
      frameId = requestAnimationFrame(tick)
    }

    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [game.phase, replay])

  useEffect(() => {
    if (game.phase !== 'running') return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') event.preventDefault()
      const direction = keyToDirection(event.key, event.repeat)
      if (direction !== null) recordLaneInput(direction, event.timeStamp)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [game.phase, recordLaneInput])

  useEffect(() => {
    if (game.phase !== 'running') return

    const handleVisibilityChange = () => {
      if (!document.hidden) return
      roundStartedAt.current = null
      roundCompletionAt.current = null
      laneInputs.current = []
      setCountdownText(null)
      setGame(createInitialState())
      setRoundReset(true)
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [game.phase])

  return {
    game,
    setGame,
    countdownText,
    setCountdownText,
    roundReset,
    setRoundReset,
    roundStartedAt,
    roundCompletionAt,
    laneInputs,
    recordLaneInput,
    prepareRound,
  }
}