import type { GameState } from './game'
import type { AttractHighlights } from './attract'
import type { GhostRun } from './ghost'
import { ATTRACT_DEMO_LABEL, attractFeedback } from './attract'
import { comboMultiplier, stageAt, stageSpeed } from './game'
import { CourseTrack, type FloatingFeedback } from './CourseTrack'

export function AttractScreen({ ghost, attractGame, attractElapsed, attractStats, onLeave }: {
  ghost: GhostRun | null
  attractGame: GameState
  attractElapsed: number
  attractStats: AttractHighlights
  onLeave: () => void
}) {
  const feedback: FloatingFeedback[] = attractFeedback(attractGame.events, attractElapsed)
  const stage = stageAt(attractElapsed)

  return (
    <div className="attract-screen">
      <header className="attract-heading">
        <div><p className="eyebrow">{ghost ? 'ATTRACT · BEST RUN REPLAY' : 'ATTRACT · DEMO RUN'}</p><h1>{ghost ? `${ghost.initials} IS ON THE GRID` : 'WATCH THE DEMO RUN'}</h1></div>
        <div className="attract-live-score"><span>{ghost ? `${ghost.initials} · LIVE SCORE` : 'DEMO · NOT RANKED'}</span><strong>{attractGame.score.toLocaleString()}<small>PTS</small></strong></div>
      </header>
      {!ghost && <p className="attract-first-run">Demo run · not ranked · enter your initials to set the first ghost.</p>}
      <div className="attract-run-state">
        <span className="attract-stage">{stage.name.toUpperCase()}</span>
        <span className="attract-combo">COMBO {attractGame.combo} · {comboMultiplier(attractGame.combo)}×</span>
      </div>
      <div className="attract-highlights">
        <div className="attract-stat-card"><span>TODAY’S CHAMPION</span><strong>{attractStats.champion?.initials ?? 'AWAITING A RUN'}</strong><small>{attractStats.champion ? `${attractStats.champion.score.toLocaleString()} PTS` : 'BE THE FIRST TODAY'}</small></div>
        <div className="attract-stat-card"><span>HIGHEST SCORE</span><strong>{attractStats.highScore?.initials ?? 'NO SCORES YET'}</strong><small>{attractStats.highScore ? `${attractStats.highScore.score.toLocaleString()} PTS` : 'SET THE FIRST RECORD'}</small></div>
      </div>
      <CourseTrack
        game={attractGame}
        countdown={null}
        feedback={feedback}
        impact={null}
        speedUpStage={null}
        speed={stageSpeed(attractElapsed)}
        ghost={ghost}
        ghostGame={ghost ? attractGame : null}
        leadCue={null}
        mode="attract"
        runnerTag={ghost?.initials ?? ATTRACT_DEMO_LABEL}
        onMove={() => {}}
      />
      <button className="attract-invitation" type="button" onClick={onLeave}>TAP TO PLAY</button>
    </div>
  )
}