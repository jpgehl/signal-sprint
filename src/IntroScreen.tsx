import { useState, type ChangeEvent } from 'react'
import { BONUSES, COURSE, ROUND_MS } from './game'
import { isValidInitials, normalizeInitials, topPlayers as bestPlayerRuns, type LeaderboardEntry, type LeaderboardSnapshot } from './leaderboard'
import type { GhostRunSummary } from './ghost'
import { GhostHeroCard } from './GhostRival'

export function IntroScreen({
  ghostSummary,
  roundReset,
  recordsCleared,
  initials,
  leaderboard,
  mostEfficientLabel,
  dailyWinner,
  onBeginRound,
  onChangePlayer,
  onInitialsChange,
}: {
  ghostSummary: GhostRunSummary | null
  roundReset: boolean
  recordsCleared: boolean
  initials: string
  leaderboard: LeaderboardSnapshot
  mostEfficientLabel: string
  dailyWinner: LeaderboardEntry | null
  onBeginRound: () => void
  onChangePlayer: () => void
  onInitialsChange: (initials: string) => void
}) {
  const [activeCell, setActiveCell] = useState(0)
  const topPlayers = bestPlayerRuns(Object.values(leaderboard.personalBests), 5)

  const updateInitials = (event: ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeInitials(event.target.value)
    onInitialsChange(normalized)
    setActiveCell(Math.min(event.target.selectionStart ?? normalized.length, 2))
  }

  return (
    <div className="intro-screen">
      <div className="intro-hero">
        <p className="eyebrow">SIGNAL SPRINT</p>
        {roundReset && <p className="round-reset-notice">Round reset after leaving this screen.</p>}
        {recordsCleared && <p className="round-reset-notice">Records were reset by the organizer.</p>}
        <h1 className="intro-title">{ghostSummary ? <>Can you beat the<br /><span>ghost?</span></> : <>Set the<br /><span>ghost.</span></>}</h1>
        <ul className="intro-facts" aria-label="Round format">
          <li><strong>{ROUND_MS / 1_000}</strong> SECONDS</li>
          <li><strong>{COURSE.length}</strong> GATES</li>
          <li><strong>{BONUSES.length}</strong> BONUS SIGNALS</li>
        </ul>
        <GhostHeroCard summary={ghostSummary} />
      </div>
      <div className="intro-entry">
        <label className="initials-label" htmlFor="player-initials">YOUR INITIALS</label>
        <div className="initials-entry">
          <div className="initials-cells" aria-hidden="true">
            {Array.from({ length: 3 }, (_, index) => (
              <span className="initials-cell" data-active={index === activeCell} key={index}>{initials[index] ?? ''}</span>
            ))}
          </div>
          <input
            className="initials-input initials-input-overlay"
            id="player-initials"
            value={initials}
            onChange={updateInitials}
            onFocus={(event) => setActiveCell(Math.min(event.currentTarget.selectionStart ?? initials.length, 2))}
            onSelect={(event) => setActiveCell(Math.min(event.currentTarget.selectionStart ?? initials.length, 2))}
            maxLength={3}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            aria-label="Enter three-character player initials"
            aria-describedby="initials-help"
          />
        </div>
        <p className="initials-help" id="initials-help">Use three letters or numbers. Same initials share a personal best.</p>
        <button className="primary-button start-race-button" onClick={onBeginRound} disabled={!isValidInitials(initials)}>Start race <span aria-hidden="true">→</span></button>
        <div className="intro-controls">
          <span className="keycap">←</span><span className="keycap">→</span>
          <span>Move one lane per press · Touch controls supported</span>
        </div>
      </div>
      <div className="intro-board">
        <section className="intro-champion" aria-label="Today's champion">
          <p className="intro-section-label">TODAY'S CHAMPION</p>
          {dailyWinner
            ? <strong>{dailyWinner.initials}<span> · </span>{dailyWinner.score.toLocaleString()} <small>PTS</small></strong>
            : <strong className="intro-champion-empty">AWAITING A CHAMPION</strong>}
        </section>
        <section className="intro-top-board" aria-labelledby="intro-top-players-title">
          <h2 className="intro-section-label" id="intro-top-players-title">TOP PLAYERS</h2>
          {topPlayers.length > 0 ? (
            <ol className="intro-top-players">
              {topPlayers.map((player, index) => (
                <li key={player.id}>
                  <span className="intro-rank">{String(index + 1).padStart(2, '0')}</span>
                  <strong>{player.initials}</strong>
                  <span className="intro-player-score">{player.score.toLocaleString()}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="intro-board-empty">Be the first on the board.</p>
          )}
        </section>
        <p className="intro-efficient">{mostEfficientLabel}</p>
        <div className="intro-board-actions">
          <a className="display-link intro-display-link" href={`${window.location.pathname}?view=spectator`} target="_blank" rel="noreferrer">Open spectator display ↗</a>
          {initials && <button className="change-player-button" type="button" onClick={onChangePlayer}>Change player</button>}
        </div>
      </div>
    </div>
  )
}