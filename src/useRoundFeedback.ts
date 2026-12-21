import { useCallback, useEffect, useRef, useState } from 'react'
import { COURSE, COURSE_STAGES, OVERDRIVE_START_MS, stageAt, type GameState } from './game'
import type { FloatingFeedback } from './CourseTrack'
import { playSound, type SoundName } from './sound'

export function eventSound(event: GameState['events'][number]): SoundName | null {
  if (event.type === 'bonus') return event.success ? 'bonus' : null
  if (!event.success) return 'miss'
  return event.atMs === COURSE[COURSE.length - 1].atMs ? 'finishGate' : 'gate'
}

export function useRoundFeedback(game: GameState, countdownText: string | null) {
  const [feedback, setFeedback] = useState<FloatingFeedback[]>([])
  const [impact, setImpact] = useState<{ id: string; kind: string } | null>(null)
  const [speedUpStage, setSpeedUpStage] = useState<number | null>(null)
  const observedEventSignatures = useRef(new Map<string, string>())
  const impactSequence = useRef(0)
  const roundSequence = useRef(0)
  const lastStageIndex = useRef<number | null>(null)
  const feedbackTimers = useRef<number[]>([])
  const speedUpTimer = useRef<number | null>(null)
  const events = game.events

  const resetRoundFeedback = useCallback(() => {
    roundSequence.current += 1
    observedEventSignatures.current.clear()
    lastStageIndex.current = 0
    feedbackTimers.current.forEach((timer) => window.clearTimeout(timer))
    feedbackTimers.current = []
    if (speedUpTimer.current !== null) window.clearTimeout(speedUpTimer.current)
    speedUpTimer.current = null
    setSpeedUpStage(null)
    setFeedback([])
    setImpact(null)
  }, [])

  useEffect(() => {
    if (countdownText === 'GO') playSound('go')
    else if (countdownText !== null) playSound('countdown')
  }, [countdownText])

  useEffect(() => {
    for (const event of events) {
      const eventKey = `${event.type}-${event.atMs}`
      const signature = `${event.lane}-${event.success}-${event.points}-${event.combo}-${event.perfectRun}-${event.gateType}-${event.precisionBonus}-${event.precisionRating}-${event.shortHold}-${event.splitRoute}`
      if (observedEventSignatures.current.get(eventKey) === signature) continue
      observedEventSignatures.current.set(eventKey, signature)

      const id = `${roundSequence.current}-${eventKey}-${impactSequence.current++}`
      setFeedback((current) => [
        ...current.filter((entry) => `${entry.event.type}-${entry.event.atMs}` !== eventKey),
        { id, event },
      ])
      const timer = window.setTimeout(() => {
        setFeedback((current) => current.filter((entry) => entry.id !== id))
        feedbackTimers.current = feedbackTimers.current.filter((existing) => existing !== timer)
      }, event.atMs >= OVERDRIVE_START_MS ? 800 : 1_500)
      feedbackTimers.current.push(timer)
      const kind = event.type === 'bonus'
        ? event.success ? 'impact-bonus' : 'impact-lost'
        : event.type === 'gate' && event.atMs === COURSE[COURSE.length - 1].atMs && event.success
          ? 'impact-finish'
          : event.success ? 'impact-clear' : 'impact-miss'
      setImpact({ id: `${id}-${impactSequence.current++}`, kind })
      const sound = eventSound(event)
      if (sound) playSound(sound, event.combo, event.atMs >= OVERDRIVE_START_MS)
    }
  }, [events])

  useEffect(() => {
    if (game.phase !== 'running') return
    const stageIndex = COURSE_STAGES.indexOf(stageAt(game.elapsedMs))
    if (lastStageIndex.current !== null && stageIndex > lastStageIndex.current) {
      setSpeedUpStage(stageIndex)
      if (stageIndex === COURSE_STAGES.length - 1) playSound('overdrive')
      if (speedUpTimer.current !== null) window.clearTimeout(speedUpTimer.current)
      speedUpTimer.current = window.setTimeout(() => {
        setSpeedUpStage(null)
        speedUpTimer.current = null
      }, stageIndex === COURSE_STAGES.length - 1 ? 600 : 1_300)
    }
    lastStageIndex.current = stageIndex
  }, [game.elapsedMs, game.phase])

  useEffect(() => () => {
    feedbackTimers.current.forEach((timer) => window.clearTimeout(timer))
    if (speedUpTimer.current !== null) window.clearTimeout(speedUpTimer.current)
  }, [])

  return { feedback, impact, speedUpStage, resetRoundFeedback }
}