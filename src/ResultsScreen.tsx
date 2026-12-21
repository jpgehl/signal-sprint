import type { CSSProperties } from 'react'
import { BONUSES, COURSE, MAX_SCORE, unnecessaryLaneChanges, type GameState, type RoundEvent } from './game'
import { raceReport } from './performance'
import { type GhostRun, type RecordGap } from './ghost'
import { LeaderboardTable } from './Leaderboard.tsx'
import { MAX_STORED_ENTRIES, photoFinishRival, type BoardStanding, type LeaderboardEntry } from './leaderboard'
import { CheckpointRecap, GhostResultPanel } from './GhostRival'
import { PhotoFinish } from './PhotoFinish.tsx'
import { RaceTimeline } from './RaceTimeline'
import { explainPhotoFinish, type PhotoFinishRun } from './photoFinish'

export function ResultsScreen({
  game,
  personalRecord,
  initials,
  currentPersonalBest,
  standing,
  saveWarnings,
  onPlayAgain,
  onRematch,
  newTarget,
  rivalEvents,
  onNextPlayer,
  roundGhost,
  ghostGap,
  ghostRecord,
  ghostRanking,
  overtakes,
  rivalBonuses,
  roundRecord,
  leaderboardEntries,
  mostEfficientLabel,
  dailyWinner,
}: {
  game: GameState
  personalRecord: boolean
  initials: string
  currentPersonalBest: number
  standing: BoardStanding | null
  saveWarnings: { score: boolean; ghost: boolean }
  onPlayAgain: () => void
  onRematch?: () => void
  newTarget: boolean
  rivalEvents?: readonly RoundEvent[]
  onNextPlayer: () => void
  roundGhost: GhostRun | null
  ghostGap: RecordGap
  ghostRecord: boolean
  ghostRanking: number | null
  overtakes: number
  rivalBonuses: number
  roundRecord: LeaderboardEntry | null
  leaderboardEntries: LeaderboardEntry[]
  mostEfficientLabel: string
  dailyWinner: LeaderboardEntry | null
}) {
  const report = raceReport(game)
  const playerPhotoRun: PhotoFinishRun | null = roundRecord ? {
    label: 'YOU',
    score: game.score,
    unnecessaryLaneChanges: unnecessaryLaneChanges(game),
    recordedAt: roundRecord.recordedAt,
  } : null
  const boardRival = roundRecord ? photoFinishRival(leaderboardEntries, roundRecord.id) : null
  const photoFinishRivalRun: PhotoFinishRun | null = boardRival ? {
    label: boardRival.initials,
    score: boardRival.score,
    unnecessaryLaneChanges: boardRival.unnecessaryLaneChanges,
    recordedAt: boardRival.recordedAt,
  } : null
  const photoFinish = playerPhotoRun && photoFinishRivalRun
    ? explainPhotoFinish(playerPhotoRun, photoFinishRivalRun)
    : null

  return (
    <div className={`results-screen ${personalRecord ? 'results-record' : ''}`}>
      {personalRecord && <div className="record-burst" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ '--burst-index': index } as CSSProperties} />)}</div>}
      <p className="eyebrow">SIGNAL SPRINT · {initials}</p>
      <h1>{personalRecord ? 'NEW PERSONAL BEST' : 'RUN COMPLETE'}</h1>
      <div className="score-line">
        <b className="race-grade" aria-label={`Grade ${report.grade}`}>{report.grade}</b>
        <p className="result-score">{game.score.toLocaleString()}<span>PTS</span></p>
      </div>
      <GhostResultPanel ghost={roundGhost} gap={ghostGap} ghostRecord={ghostRecord}
        ranking={ghostRanking} saveWarning={saveWarnings.ghost} />
      <div className="result-key-stats">
        <div><strong>{game.gatesCleared}<span>/{COURSE.length}</span></strong><span>GATES</span></div>
        <div><strong>{game.bestCombo}</strong><span>BEST COMBO</span></div>
        <div><strong>{report.signals}<span>/{BONUSES.length}</span></strong><span>SIGNALS · +{game.bonusPoints}</span></div>
      </div>
      <div className="race-coach">
        <div>
          <strong>{report.perfect}/{report.precisionCount} PERFECT</strong>
          <span>{report.great} GREAT</span>
          <span>{report.risk}/{report.splits} RISK</span>
        </div>
        <p>{report.tip}</p>
        <small>{report.remaining > 0 ? `${report.remaining.toLocaleString()} PTS FROM ${MAX_SCORE.toLocaleString()}` : 'COURSE MASTERED'}</small>
      </div>
      <div className="results-actions">
        <button className="primary-button" onClick={onRematch ?? onPlayAgain}>
          {onRematch && roundGhost ? `Rematch ${roundGhost.initials}` : 'Play again'} <span aria-hidden="true">↗</span>
        </button>
        {newTarget && <button className="change-player-button race-best" type="button" onClick={onPlayAgain}>Race best</button>}
        <button className="change-player-button" type="button" onClick={onNextPlayer}>Next player</button>
      </div>
      {(saveWarnings.score || saveWarnings.ghost) && (
        <p className="save-warning" role="alert">
          {saveWarnings.score && <span>Some leaderboard records could not be saved in this browser.</span>}
          {saveWarnings.ghost && <span>The ghost replay could not be saved; the stored rival will remain unchanged.</span>}
        </p>
      )}
      <div className="results-details">
        {roundGhost && rivalEvents && <CheckpointRecap player={game.events} rival={rivalEvents} initials={roundGhost.initials} />}
        {roundGhost && <p className="duel-summary">{overtakes} {overtakes === 1 ? 'OVERTAKE' : 'OVERTAKES'} · {roundGhost.initials} TOOK {rivalBonuses}/{BONUSES.length} SIGNALS</p>}
        <RaceTimeline events={game.events} />
        <p className="personal-best">{initials} · PERSONAL BEST <strong>{currentPersonalBest.toLocaleString()}</strong></p>
        <div className="result-stats result-secondary-stats">
          <div><strong>{game.perfectRunBonus}</strong><span>FULL CLEAR BONUS</span></div>
          <div><strong>{unnecessaryLaneChanges(game)}</strong><span>EXTRA MOVES</span></div>
          <div><strong>{game.laneChanges}</strong><span>LANE CHANGES</span></div>
        </div>
        {/* Board standing is separate from the duel's score and efficiency tie. */}
        {!saveWarnings.score && (
          <div className="result-standing" aria-label="Leaderboard standing">
            {standing ? (
              <>
                <strong>#{standing.rank} ON THE BOARD</strong>
                <span>{standing.rank === 1
                  ? standing.below
                    ? standing.below.points === 0
                      ? `SAME SCORE AS ${standing.below.initials}`
                      : `+${standing.below.points.toLocaleString()} PTS AHEAD OF ${standing.below.initials}`
                    : 'TOP OF THE BOARD'
                  : standing.above?.points === 0
                    ? `SAME SCORE AS ${standing.above.initials}`
                    : `${standing.above!.points.toLocaleString()} PTS BEHIND ${standing.above!.initials}`}</span>
              </>
            ) : <strong>OUTSIDE THE TOP {MAX_STORED_ENTRIES}</strong>}
          </div>
        )}
        {!saveWarnings.score && photoFinish && <PhotoFinish result={photoFinish} />}
        <div className="results-board-heading"><span>TOP {Math.min(10, leaderboardEntries.length)} SCORES</span><span className="most-efficient-heading">{mostEfficientLabel}</span>{dailyWinner && <span>DAILY CHAMPION · {dailyWinner.initials}</span>}</div>
        <LeaderboardTable entries={leaderboardEntries} highlightedId={roundRecord?.id} />
        <a className="display-link results-display-link" href={`${window.location.pathname}?view=spectator`} target="_blank" rel="noreferrer">Open spectator display ↗</a>
      </div>
    </div>
  )
}