import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { stridePhase, strideSide, turnLean } from './runnerMotion'
import type { GameState } from './game'

const reducedMotion = typeof window === 'undefined' ? undefined : window.matchMedia?.('(prefers-reduced-motion: reduce)')
function subscribeMotion(refresh: () => void) {
  reducedMotion?.addEventListener('change', refresh)
  return () => reducedMotion?.removeEventListener('change', refresh)
}
const useReducedMotion = () => useSyncExternalStore(subscribeMotion, () => reducedMotion?.matches ?? false, () => false)

type Side = ReturnType<typeof strideSide>
const path = (...points: Side['hip'][]) => 'M' + points.map(p => p.x + ' ' + p.y).join('L')

function Leg({ pose, side }: { pose: Side; side: number }) {
  const { hip, knee, ankle, kick } = pose
  const calf = Math.hypot(ankle.x - knee.x, ankle.y - knee.y)
  const angle = Math.atan2(knee.x - ankle.x, ankle.y - knee.y) * 180 / Math.PI
  return (
    <g fill="none">
      <path d={path(hip, knee, ankle)} stroke="var(--suit)" strokeWidth="6" />
      <path d={path(hip, knee)} stroke="var(--kit)" strokeWidth="7.4" />
      <circle cx={hip.x} cy={hip.y + 1} r="4.7" fill="var(--kit)" />
      <path d={path(hip, knee)} stroke="currentColor" strokeWidth="2.3" transform={`translate(${side * 2.6} 0)`} />
      <g transform={`translate(${knee.x} ${knee.y}) rotate(${angle}) scale(${side} ${calf / 18})`}>
        <path d="M-3 0Q-5 5-2 12L-2 18H2L2 14Q6 6 3 0Z" fill="var(--kit)" stroke="var(--suit)" />
        <path d="M2 1Q4 6 1 13L1 8L-1 4Z" fill="currentColor" />
        <path d="M-2 14H2" stroke="var(--flash)" strokeWidth="1.6" />
      </g>
      <g transform={`translate(${ankle.x} ${ankle.y}) rotate(${-16 + 46 * kick})`}>
        <path d="M-3-3H2Q3 0 6 0Q8 3 3 4H-3Q-5 3-3-3Z" fill="var(--flash)" stroke="var(--suit)" strokeWidth="1.3" />
        <path d="M-3 3Q1 4 6 2" stroke="currentColor" strokeWidth="2.6" />
        <ellipse cy="2" rx="3.2" ry={1 + 3.2 * kick} fill="var(--flash)" opacity={kick} />
      </g>
    </g>
  )
}

function Arm({ pose }: { pose: Side }) {
  const { shoulder, elbow, hand } = pose
  return (
    <g fill="none">
      <path d={path(shoulder, elbow, hand)} stroke="var(--suit)" strokeWidth="6.6" />
      <path d={path(shoulder, elbow)} stroke="currentColor" strokeWidth="5" />
      <path d={path(elbow, hand)} stroke="var(--kit)" strokeWidth="5" />
      <path d={path(elbow, hand)} stroke="var(--flash)" strokeWidth="2" />
      <circle cx={hand.x} cy={hand.y} r="3.1" fill="currentColor" />
    </g>
  )
}

function Sprinter({ phase, lean }: { phase: number; lean: number }) {
  const jersey = useId()
  const left = strideSide(phase, -1)
  const right = strideSide(phase, 1)
  const sway = Math.sin(2 * Math.PI * (phase + 0.08))
  const load = Math.cos(4 * Math.PI * (phase - 0.1))
  const hipY = 38.5 + 1.85 * load
  return (
    <svg className="runner-sprite" viewBox="0 0 64 80" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={jersey} x1="0" y1="0" x2="1" y2=".3">
          <stop stopColor="var(--flash)" />
          <stop offset=".34" stopColor="currentColor" />
          <stop offset="1" stopColor="var(--kit)" />
        </linearGradient>
      </defs>
      <ellipse cx="31" cy="74" rx={13 + load * 2} ry="3" fill="var(--suit)" opacity={0.55 + 0.22 * load} />
      <g transform={`translate(${31 - 1.6 * sway} ${hipY}) rotate(${lean * 0.35})`}>
        <Leg pose={right} side={1} />
        <Leg pose={left} side={-1} />
        <g transform={`rotate(${lean * 0.65 + 5 * sway})`}>
          <Arm pose={right} />
          <Arm pose={left} />
          <path d="M-7-2Q-6-9-10-16Q-13-22-4-24L3-26L11-24Q17-22 13-16Q7-10 7-2Z"
            fill={`url(#${jersey})`} stroke="var(--suit)" strokeWidth="1.4" />
          <path d="M-9-18L1-13L13-19Q7-10 7 1H-7Q-6-10-9-18Z" fill="var(--kit)" />
          <path d="M-6-13L1-18L9-14L1-15Z" fill="var(--flash)" />
          <path d="M-4-9L1-12L6-10" stroke="currentColor" strokeWidth="2.4" fill="none" />
          <path d="M-7-2H7" stroke="currentColor" strokeWidth="2" />
          <g transform={`translate(4 -29) rotate(${-4 * sway - lean * 0.45})`}>
            <path d="M-4 7L-3 1H4L3 7Z" fill="var(--suit)" />
            <path d="M-6-1Q-6-7 1-7Q7-7 6 0L4 5L-2 6Q-6 4-6-1Z"
              fill="var(--kit)" stroke="currentColor" strokeWidth="1.5" />
            <path d="M-6 0Q0 2 6-1L6 1Q0 4-6 2Z" fill="var(--flash)" />
            <path d="M-4-4L0-5" stroke="var(--flash)" strokeWidth="1.6" />
          </g>
        </g>
      </g>
    </svg>
  )
}

export function RunnerSprite({ game, rival }: { game: GameState; rival: boolean }) {
  const still = useReducedMotion()
  return <Sprinter phase={still ? 0.2 : stridePhase(game.elapsedMs, rival)} lean={still ? 0 : turnLean(game)} />
}

// The entry screen has no race clock. Keep its animation local to the portrait.
export function RivalPreview() {
  const still = useReducedMotion()
  const [time, setTime] = useState(0)
  useEffect(() => {
    if (still) return
    let frame: number
    let last = -Infinity
    function tick(now: number) {
      if (now - last >= 1000 / 30) {
        last = now
        setTime(now)
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [still])
  return <Sprinter phase={still ? 0.2 : (time / 660) % 1} lean={0} />
}
