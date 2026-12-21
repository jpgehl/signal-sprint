import { useCallback, useEffect, useRef, useState } from 'react'
import { ATTRACT_INTERACTION_EVENTS, attractDemoElapsed, guardGestureClick, shouldEnterAttract } from './attract'
import type { RoundPhase } from './game'

export function useAttractMode(phase: RoundPhase, resetToPlayerEntry: () => void) {
  const [attractStartedAt, setAttractStartedAt] = useState<number | null>(null)
  const [attractElapsed, setAttractElapsed] = useState(0)
  const lastInteractionAt = useRef(Date.now())
  const previousPhase = useRef(phase)
  const active = useRef(false)
  const gestureCleanup = useRef<(() => void) | null>(null)
  const resetRef = useRef(resetToPlayerEntry)
  resetRef.current = resetToPlayerEntry

  const leaveAttract = useCallback(() => {
    if (!active.current) return
    active.current = false
    lastInteractionAt.current = Date.now()
    setAttractStartedAt(null)
    setAttractElapsed(0)
    resetRef.current()
    requestAnimationFrame(() => document.getElementById('player-initials')?.focus())
  }, [])

  const enterAttract = useCallback(() => {
    if (active.current || phase === 'running') return
    active.current = true
    setAttractElapsed(0)
    setAttractStartedAt(Date.now())
    resetRef.current()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }, [phase])

  useEffect(() => {
    if (previousPhase.current === 'running' && phase !== 'running') lastInteractionAt.current = Date.now()
    previousPhase.current = phase
  }, [phase])

  useEffect(() => {
    if (phase === 'running' || attractStartedAt !== null) return

    const noteInteraction = () => { lastInteractionAt.current = Date.now() }
    const idleTimer = window.setInterval(() => {
      if (shouldEnterAttract(phase, lastInteractionAt.current, Date.now())) enterAttract()
    }, 500)
    for (const eventName of ATTRACT_INTERACTION_EVENTS) window.addEventListener(eventName, noteInteraction, true)
    return () => {
      window.clearInterval(idleTimer)
      for (const eventName of ATTRACT_INTERACTION_EVENTS) window.removeEventListener(eventName, noteInteraction, true)
    }
  }, [phase, attractStartedAt, enterAttract])

  useEffect(() => {
    if (attractStartedAt === null) return

    let frameId = 0
    const tick = () => {
      setAttractElapsed(attractDemoElapsed(Date.now() - attractStartedAt))
      frameId = requestAnimationFrame(tick)
    }
    frameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frameId)
  }, [attractStartedAt])

  useEffect(() => {
    if (attractStartedAt === null) return

    const exitOnInteraction = (event: Event) => {
      if (!active.current) return
      if (event.cancelable) event.preventDefault()
      event.stopImmediatePropagation()
      gestureCleanup.current?.()
      gestureCleanup.current = guardGestureClick(window, event.type, event)
      leaveAttract()
    }

    for (const eventName of ATTRACT_INTERACTION_EVENTS) window.addEventListener(eventName, exitOnInteraction, true)
    return () => {
      for (const eventName of ATTRACT_INTERACTION_EVENTS) window.removeEventListener(eventName, exitOnInteraction, true)
    }
  }, [attractStartedAt, leaveAttract])

  useEffect(() => () => gestureCleanup.current?.(), [])

  return {
    attractStartedAt,
    attractElapsed,
    isAttracting: attractStartedAt !== null,
    leaveAttract,
  }
}