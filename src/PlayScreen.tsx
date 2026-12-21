import {
  BONUSES,
  comboMultiplier,
  COURSE,
  COURSE_STAGES,
  OVERDRIVE_START_MS,
  ROUND_MS,
  stageAt,
  type GameState,
  type Direction,
  type Lane,
} from './game'
import { CHECKPOINTS, checkpointGap, formatGhostGap, type GhostRun } from './ghost'
import { CourseTrack, type FloatingFeedback } from './CourseTrack'
import { GhostDuelHud } from './GhostRival'
import { formatClock, laneName } from './format'

export function PlayScreen({
  game,
  roundGhost,
  ghostGame,
  liveGhostGap,
  nextLanes,
  countdownText,
  feedback,
  impact,
  speedUpStage,
  speed,
  leadCue,
  progress,
  onMove,
}: {
  game: GameState
  roundGhost: GhostRun | null
  ghostGame: GameState | null
  liveGhostGap: { label: string; tone: 'ahead' | 'behind' | 'level' } | null
  nextLanes: Lane[]
  countdownText: string | null
  feedback: FloatingFeedback[]
  impact: { id: string; kind: string } | null
  speedUpStage: number | null
  speed: number
  leadCue: { kind: 'overtake' | 'lead-lost'; id: number; rival: string } | null
  progress: number
  onMove: (direction: Direction, timestamp: number) => void
}) {
  const stage = stageAt(game.elapsedMs)
  const mark = CHECKPOINTS.find(ms => game.elapsedMs >= ms && game.elapsedMs < ms + (ms >= OVERDRIVE_START_MS ? 850 : 2_000))
  const checkpoint = mark && ghostGame && roundGhost
    ? formatGhostGap(checkpointGap(game.events, ghostGame.events, mark))
    : null
  return (
    <div className={`play-screen${game.elapsedMs >= OVERDRIVE_START_MS ? ' play-screen-overdrive' : ''}`}>
      <div className="play-heading">
        <div>
          <p className="eyebrow" role="status">
            {checkpoint && mark && roundGhost
              ? <span className={`checkpoint-call ${checkpoint.tone}`}>{mark / 1000}S CHECKPOINT · {roundGhost.initials} · {checkpoint.label}</span>
              : <>STAGE {COURSE_STAGES.indexOf(stage) + 1}/{COURSE_STAGES.length} · {stage.title.toUpperCase()} · {stage.name.toUpperCase()}</>}
          </p>
          <h1 className="play-heading-title sr-only">Stay in the signal.</h1>
        </div>
        {stage === COURSE_STAGES[0] && (
          <p className="keyboard-hint"><span className="keycap">←</span><span className="keycap">→</span> to switch lanes</p>
        )}
      </div>

      <div className="game-hud">
        <div className="hud-stat"><span>TIME</span><strong>{formatClock(game.elapsedMs, ROUND_MS)}</strong></div>
        <div className="hud-stat"><span>COMBO</span><strong>{game.combo} · {comboMultiplier(game.combo)}×</strong></div>
        <GhostDuelHud score={game.score} ghost={roundGhost} ghostScore={ghostGame?.score} gap={liveGhostGap} />
        {nextLanes.length > 0 && (
          <div className="safe-preview">
            <span>{nextLanes.length === 1 ? 'NEXT SAFE LANE' : 'NEXT SAFE LANES'}</span>
            <div>
              {nextLanes.map((lane, index) => <strong key={`${index}-${lane}`}>{laneName(lane)}</strong>)}
            </div>
          </div>
        )}
      </div>

      <CourseTrack
        game={game}
        countdown={countdownText}
        feedback={feedback}
        impact={impact}
        speedUpStage={speedUpStage}
        speed={speed}
        ghost={roundGhost}
        ghostGame={ghostGame}
        leadCue={leadCue}
        onMove={onMove}
      />
      <div className="progress-track" aria-label={`${Math.floor(progress)} percent complete`}><span style={{ width: `${progress}%` }} /></div>
      <div className="play-footer"><span>RUNNER {laneName(game.lane).toUpperCase()}</span><span>{COURSE.length} GATES <b>·</b> {BONUSES.length} BONUSES</span></div>
    </div>
  )
}