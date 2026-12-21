import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import {
  BONUS_POINTS,
  BONUSES,
  comboMultiplier,
  COURSE,
  COURSE_STAGES,
  isInTrackPreview,
  laneCoachCue,
  holdDuration,
  SPLIT_POINTS,
  PERFECT_RUN_POINTS,
  PRECISION_GREAT_MAX_MS,
  PRECISION_GREAT_MIN_MS,
  PRECISION_GREAT_POINTS,
  PRECISION_PERFECT_MAX_MS,
  PRECISION_PERFECT_MIN_MS,
  PRECISION_PERFECT_POINTS,
  OVERDRIVE_START_MS,
  RUNNER_TRACK_PERCENT,
  trackPositionPercent,
  trackPreviewWindowMs,
  type Direction,
  type GameState,
  type RoundEvent,
  type TrackMetrics,
} from './game'
import type { GhostRun } from './ghost'
import { isActivationKey } from './input'
import { laneName } from './format'
import { RunnerSprite } from './RunnerSprite'

export interface FloatingFeedback {
  id: string
  event: RoundEvent
}

interface CourseTrackProps {
  game: GameState
  countdown: string | null
  feedback: FloatingFeedback[]
  impact: { id: string; kind: string } | null
  speedUpStage: number | null
  speed: number
  ghost: GhostRun | null
  ghostGame: GameState | null
  leadCue: { kind: 'overtake' | 'lead-lost'; id: number; rival: string } | null
  mode?: 'play' | 'attract'
  runnerTag?: string
  onMove: (direction: Direction, timestamp: number) => void
}

export function CourseTrack({ game, countdown, feedback, impact, speedUpStage, speed, ghost, ghostGame, leadCue, mode = 'play', runnerTag, onMove }: CourseTrackProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const gateProbeRef = useRef<HTMLDivElement>(null)
  const bonusProbeRef = useRef<HTMLDivElement>(null)
  const keyboardActivation = useRef<{ button: HTMLButtonElement; atMs: number } | null>(null)
  const [trackMetrics, setTrackMetrics] = useState<TrackMetrics | null>(null)
  const isOverdrive = game.elapsedMs >= OVERDRIVE_START_MS
  const overdriveBanner = speedUpStage === COURSE_STAGES.length - 1
  const coachCue = mode === 'play' ? laneCoachCue(game) : null
  const nextGate = COURSE[game.nextGateIndex]
  const hold = nextGate ? holdDuration(nextGate) : 0
  const holding = hold > 0 && game.lane === nextGate.safeLane
  const charged = holding && game.elapsedMs - game.laneSinceMs >= hold
  const cue = nextGate?.type === 'split' ? `SPLIT · SAFE OR RISK +${SPLIT_POINTS}`
    : hold ? `${nextGate.type === 'deep-lock' ? 'DEEP LOCK' : 'LOCK'} · ${charged ? 'STAY' : 'HOLD ' + hold + ' MS'}`
    : nextGate?.type === 'precision' ? `GOLD · ENTER ${PRECISION_PERFECT_MIN_MS}–${PRECISION_PERFECT_MAX_MS} MS EARLY`
    : 'LIVE COURSE FEED'
  const previewWindowMs = trackPreviewWindowMs(game.elapsedMs, trackMetrics)
  const visibleGates = COURSE.filter((gate) => isInTrackPreview(
    gate.atMs, game.elapsedMs, previewWindowMs, trackMetrics?.gateRowPx ?? 0, trackMetrics,
  ))
  const visibleBonuses = BONUSES.filter((bonus) => isInTrackPreview(
    bonus.atMs, game.elapsedMs, previewWindowMs, trackMetrics?.bonusPx ?? 0, trackMetrics,
  ))

  useEffect(() => {
    const track = trackRef.current
    const gateProbe = gateProbeRef.current
    const bonusProbe = bonusProbeRef.current
    if (!track || !gateProbe || !bonusProbe) return

    const measure = () => {
      const nextMetrics = {
        trackHeightPx: track.offsetHeight,
        gateRowPx: gateProbe.offsetHeight,
        bonusPx: bonusProbe.offsetHeight,
      }
      setTrackMetrics((current) => current
        && current.trackHeightPx === nextMetrics.trackHeightPx
        && current.gateRowPx === nextMetrics.gateRowPx
        && current.bonusPx === nextMetrics.bonusPx
        ? current
        : nextMetrics)
    }

    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }

    const observer = new ResizeObserver(measure)
    observer.observe(track)
    observer.observe(gateProbe)
    observer.observe(bonusProbe)
    return () => observer.disconnect()
  }, [])
  const ghostEvents = ghostGame?.events
  const ghostBonusTimes = useMemo(() => new Set(ghostEvents
    ?.filter(event => event.type === 'bonus' && event.success)
    .map(event => event.atMs) ?? []), [ghostEvents])
  const recentBonus = BONUSES.find(bonus => ghostBonusTimes.has(bonus.atMs)
    && game.elapsedMs - bonus.atMs < 1_400)
  const moveFromKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>, direction: Direction) => {
    if (!isActivationKey(event.key)) return
    event.preventDefault()
    if (event.repeat) return
    keyboardActivation.current = { button: event.currentTarget, atMs: event.timeStamp }
    onMove(direction, event.timeStamp)
  }
  const moveFromClick = (event: ReactMouseEvent<HTMLButtonElement>, direction: Direction) => {
    if (event.detail !== 0) return
    const previousActivation = keyboardActivation.current
    if (previousActivation?.button === event.currentTarget
      && event.timeStamp >= previousActivation.atMs
      && event.timeStamp - previousActivation.atMs < 1_000) {
      keyboardActivation.current = null
      return
    }
    onMove(direction, event.timeStamp)
  }

  return (
    <div className={`track-frame${isOverdrive ? ' track-frame-overdrive' : ''}`} aria-label="Three-lane course">
      <div className="arena-readout">
        <span className={charged ? 'cue-ready' : 'course-cue'}>{cue}</span>
        {leadCue ? (
          <span key={leadCue.id} className={leadCue.kind === 'overtake' ? 'track-overtake-flash' : 'lead-lost'} role="status">
            {leadCue.kind === 'overtake' ? `OVERTAKE · ${leadCue.rival}` : `${leadCue.rival} AHEAD`}
          </span>
        ) : <strong>SPEED {speed.toFixed(1)}×</strong>}
      </div>
      <div ref={trackRef} className={`course-track${isOverdrive ? ' course-track-overdrive' : ''}`} style={{ '--arena-duration': `${2.4 / speed}s` } as CSSProperties}>
        <div className="track-surface">
          <div ref={gateProbeRef} className="gate-row track-probe" aria-hidden="true" />
          <div ref={bonusProbeRef} className="bonus-token track-probe" aria-hidden="true" />
          <div className="lane-columns" aria-hidden="true">
            {Array.from({ length: 3 }, (_, lane) => <div className="lane-column" key={lane} />)}
          </div>
          {visibleGates.map((gate) => {
            const gateNumber = COURSE.indexOf(gate) + 1
            const isFinish = gateNumber === COURSE.length
            const duration = holdDuration(gate)
            const gateDescription = gate.type === 'split'
              ? `or take ${laneName(gate.riskLane)} for ${SPLIT_POINTS} extra points`
              : duration ? `hold in the correct lane for ${duration} milliseconds`
              : gate.type === 'precision'
                ? `change into the correct lane ${PRECISION_PERFECT_MIN_MS} to ${PRECISION_PERFECT_MAX_MS} milliseconds before crossing for ${PRECISION_PERFECT_POINTS} extra points, or ${PRECISION_GREAT_MIN_MS} to ${PRECISION_GREAT_MAX_MS} milliseconds before for ${PRECISION_GREAT_POINTS} extra points`
                : 'enter the open lane'
            const gateLabel = isFinish ? 'FINISH' : gate.type === 'deep-lock' ? `DEEP ${duration}MS`
              : duration ? `LOCK ${duration}MS` : gate.type === 'precision' ? 'PRECISION'
              : gate.type === 'split' ? 'SAFE' : 'OPEN'

            return (
              <div
                className={`gate-row gate-row-${gate.type}${isFinish ? ' gate-row-finish' : ''}`}
                key={`gate-${gate.atMs}`}
                style={{ top: `${trackPositionPercent(gate.atMs, game.elapsedMs, previewWindowMs)}%` }}
                role="img"
                aria-label={`Gate ${gateNumber}${isFinish ? ', finish gate' : ''}, ${gate.type} type, safe lane ${laneName(gate.safeLane)}; ${gateDescription}`}
                title={`Gate ${gateNumber}${isFinish ? ' · FINISH' : ''} · ${gate.type.toUpperCase()} · ${gateDescription}`}
              >
                {Array.from({ length: 3 }, (_, lane) => {
                  const risk = gate.type === 'split' && lane === gate.riskLane
                  const safe = lane === gate.safeLane
                  return (
                    <div className={`gate-cell ${risk ? 'gate-risk' : safe ? 'gate-open' : 'gate-blocked'}`} key={lane}>
                      {risk ? `RISK +${SPLIT_POINTS}` : safe ? gateLabel : 'GATE'}
                      {safe && holding && nextGate === gate && (
                        <i className="hold-meter" style={{ transform: `scaleX(${Math.min(1, (game.elapsedMs - game.laneSinceMs) / hold)})` }} />
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
          {visibleBonuses.map((bonus) => (
            <div
              className={`bonus-token${bonus.riskReward ? ' bonus-token-risk' : ''} ${ghostBonusTimes.has(bonus.atMs) ? 'bonus-ghost-collected' : ''}`}
              key={`bonus-${bonus.atMs}`}
              style={{
                left: `${((bonus.lane + 0.5) / 3) * 100}%`,
                top: `${trackPositionPercent(bonus.atMs, game.elapsedMs, previewWindowMs)}%`,
              }}
              role="img"
              aria-label={`${bonus.riskReward ? 'Risk detour' : 'Bonus signal'} for ${BONUS_POINTS} points in lane ${bonus.lane + 1}`}
              title={`${bonus.riskReward ? 'RISK DETOUR · ' : ''}+${BONUS_POINTS}`}
            >
              {bonus.riskReward
                ? <><span className="bonus-risk-label">RISK</span><span>+{BONUS_POINTS}</span></>
                : `+${BONUS_POINTS}`}
              {ghostBonusTimes.has(bonus.atMs) && <span className="bonus-ghost-badge">{ghost?.initials} TOOK IT</span>}
            </div>
          ))}
          {recentBonus && mode === 'play' && !isOverdrive && (
            <div className="ghost-bonus-history" key={recentBonus.atMs}>
              <span>{ghost?.initials} BONUS · LANE {recentBonus.lane + 1}</span>
            </div>
          )}
          {mode !== 'attract' && ghost && ghostGame && (
            <div
              className={ghostGame.lane === game.lane ? 'ghost-runner ghost-runner-shared' : 'ghost-runner'}
              style={{ left: `${((ghostGame.lane + 0.5) / 3) * 100}%`, top: `${RUNNER_TRACK_PERCENT}%` }}
              aria-hidden="true"
            >
              <span className="ghost-runner-tag">{ghost.initials}</span>
              <RunnerSprite game={ghostGame} rival />
            </div>
          )}
          <div
            className={`runner ${mode === 'attract' ? 'attract-runner' : ''}`}
            style={{ left: `${((game.lane + 0.5) / 3) * 100}%`, top: `${RUNNER_TRACK_PERCENT}%` }}
            role="img"
            aria-label={`Runner in ${laneName(game.lane)}`}
          >
            {mode === 'attract' && (runnerTag || ghost) && <span className="attract-runner-tag">{runnerTag ?? ghost?.initials}</span>}
            <RunnerSprite game={game} rival={mode === 'attract'} />
          </div>
        </div>
        <div className="feedback-layer" aria-live="polite">
          {feedback.map(({ id, event }) => (
            <div
              className={`score-float ${event.success ? 'score-success' : event.type === 'bonus' ? 'score-skipped' : 'score-miss'}`}
              key={id}
              data-superseded={feedback.some(({ event: other }) => other.lane === event.lane && other.atMs > event.atMs) || undefined}
              style={{ left: `${((event.lane + 0.5) / 3) * 100}%`, top: `${RUNNER_TRACK_PERCENT}%` }}
            >
              {event.success
                ? event.points > 0 ? `+${event.points - (event.precisionBonus ?? 0) - (event.splitRoute === 'risk' ? SPLIT_POINTS : 0)}${event.combo >= 3 && event.type === 'gate' ? ` · ${comboMultiplier(event.combo)}×` : ''}` : 'BONUS LOST'
                : event.shortHold ? 'HOLD LONGER' : event.type === 'gate' ? 'MISS' : 'SKIPPED'}
              {event.splitRoute && <span className="route-feedback">{event.splitRoute === 'risk' ? `RISK +${SPLIT_POINTS}` : 'SAFE'}</span>}
              {event.type === 'gate' && event.gateType === 'precision' && event.success && event.precisionRating && (
                <span className={`precision-feedback-${event.precisionRating}`}>
                  {event.precisionRating.toUpperCase()}{(event.precisionBonus ?? 0) > 0 ? ` +${event.precisionBonus}` : ''}
                </span>
              )}
              {event.perfectRun && <span>+{PERFECT_RUN_POINTS} FULL CLEAR</span>}
            </div>
          ))}
        </div>
        {impact && (!isOverdrive || impact.kind === 'impact-finish' || impact.kind === 'impact-miss') && <div className={`arena-impact ${impact.kind}`} key={impact.id} aria-hidden="true" />}
        {speedUpStage !== null && (
          <div className={`speed-up-banner${overdriveBanner ? ' speed-up-banner-overdrive' : ''}`} key={speedUpStage}>
            {overdriveBanner ? <>OVERDRIVE <span>{ghost ? `FINAL DUEL · ${ghost.initials}` : COURSE_STAGES[speedUpStage].name.toUpperCase()}</span></> : <>SPEED UP <span>STAGE {speedUpStage + 1}</span></>}
          </div>
        )}
        {countdown && <div className={`countdown-overlay ${countdown === 'GO' ? 'countdown-go' : ''}`} key={countdown}>{countdown}</div>}
        {coachCue && (
          <div
            className="lane-coach"
            style={{
              '--target-lane-center': `${((coachCue.targetLane + 0.5) / 3) * 100}%`,
              '--coach-nudge': coachCue.direction === -1 ? '-3px' : '3px',
            } as CSSProperties}
            aria-live="polite"
            aria-atomic="true"
          >
            {coachCue.label}
          </div>
        )}
      </div>
      <div className="lane-labels" aria-hidden="true">
        {[0, 1, 2].map((lane) => <span key={lane}>{lane + 1}</span>)}
      </div>
      {mode !== 'attract' && <div className="touch-controls" aria-label="Touch lane controls">
        <button
          type="button"
          onPointerDown={(event) => { event.preventDefault(); onMove(-1, event.timeStamp) }}
          onKeyDown={(event) => moveFromKeyboard(event, -1)}
          onKeyUp={(event) => { if (isActivationKey(event.key)) event.preventDefault() }}
          onClick={(event) => moveFromClick(event, -1)}
          aria-label="Move left"
          className={coachCue?.direction === -1 ? 'touch-hint' : undefined}
        >‹<span>LEFT</span></button>
        <button
          type="button"
          onPointerDown={(event) => { event.preventDefault(); onMove(1, event.timeStamp) }}
          onKeyDown={(event) => moveFromKeyboard(event, 1)}
          onKeyUp={(event) => { if (isActivationKey(event.key)) event.preventDefault() }}
          onClick={(event) => moveFromClick(event, 1)}
          aria-label="Move right"
          className={coachCue?.direction === 1 ? 'touch-hint' : undefined}
        >›<span>RIGHT</span></button>
      </div>}
    </div>
  )
}