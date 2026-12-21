import { useEffect, useState } from 'react'
import {
  LEADERBOARD_SIZE,
  loadLeaderboardSnapshot,
  resetLeaderboard,
  snapshotDailyChampion,
  subscribeLeaderboard,
  topScores,
  type LeaderboardEntry,
  type LeaderboardSnapshot,
} from './leaderboard'
import { useCurrentLocalDay } from './useLocalDay'

interface LeaderboardTableProps {
  entries: readonly LeaderboardEntry[]
  limit?: number
  highlightedId?: string
  emptyMessage?: string
}

export function LeaderboardTable({ entries, limit = LEADERBOARD_SIZE, highlightedId, emptyMessage = 'No scores yet — set the first one.' }: LeaderboardTableProps) {
  const rows = topScores(entries, limit)

  return (
    <div className="leaderboard-table-wrap">
      <table className="leaderboard-table">
        <thead><tr><th scope="col">RANK</th><th scope="col">PLAYER</th><th scope="col">SCORE</th><th scope="col">EXTRA</th></tr></thead>
        <tbody>
          {rows.map((entry, index) => (
            <tr className={entry.id === highlightedId ? 'leaderboard-highlight' : ''} key={entry.id}>
              <td>{(index + 1).toString().padStart(2, '0')}</td>
              <th scope="row">{entry.initials}</th>
              <td>{entry.score.toLocaleString()}</td>
              <td>{entry.unnecessaryLaneChanges ?? '—'}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td className="leaderboard-empty" colSpan={4}>{emptyMessage}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

function useLiveLeaderboard(): LeaderboardSnapshot {
  const [snapshot, setSnapshot] = useState(loadLeaderboardSnapshot)

  useEffect(() => subscribeLeaderboard(setSnapshot), [])

  return snapshot
}

function ChampionCard({ snapshot }: { snapshot: LeaderboardSnapshot }) {
  const champion = snapshotDailyChampion(snapshot, useCurrentLocalDay())

  return (
    <div className="champion-card">
      <span>DAILY CHAMPION</span>
      {champion
        ? <strong>{champion.initials}<small>{champion.score.toLocaleString()} PTS</small></strong>
        : <strong className="champion-empty">AWAITING A RUN</strong>}
    </div>
  )
}

function MostEfficientCard({ snapshot }: { snapshot: LeaderboardSnapshot }) {
  const entry = snapshot.mostEfficient

  return (
    <div className="champion-card most-efficient-card">
      <span>MOST EFFICIENT RUN</span>
      {entry
        ? <strong>{entry.initials}<small>{entry.unnecessaryLaneChanges === undefined ? 'LEGACY · UNKNOWN MOVES' : `${entry.unnecessaryLaneChanges} EXTRA MOVES`} · {entry.score.toLocaleString()} PTS</small></strong>
        : <strong className="champion-empty">AWAITING A FULL CLEAR</strong>}
    </div>
  )
}

function DisplayHeader({ label }: { label: string }) {
  return (
    <header className="display-header">
      <a className="brand" href={window.location.pathname}>
        <span className="brand-mark" aria-hidden="true">S</span><span>SIGNAL <strong>SPRINT</strong></span>
      </a>
      <span>{label}</span>
      <span className="live-indicator"><i /> LIVE · LOCAL SCORES</span>
    </header>
  )
}

export function SpectatorDisplay() {
  const snapshot = useLiveLeaderboard()

  return (
    <main className="display-shell spectator-shell">
      <DisplayHeader label="BOOTH SPECTATOR FEED" />
      <div className="spectator-layout">
        <section className="spectator-board">
          <p className="eyebrow">TOP {LEADERBOARD_SIZE} · ALL-TIME</p>
          <h1>THE GRID<span>.</span></h1>
          <LeaderboardTable entries={snapshot.entries} />
        </section>
        <aside className="spectator-aside">
          <ChampionCard snapshot={snapshot} />
          <MostEfficientCard snapshot={snapshot} />
          <div className="spectator-note"><span>ONE COURSE.</span><span>ONE DAY.</span><strong>WHO TAKES THE SIGNAL?</strong></div>
          <a className="display-link" href={`${window.location.pathname}`}>Open game display ↗</a>
        </aside>
      </div>
    </main>
  )
}

export function OrganizerPanel() {
  const [snapshot, setSnapshot] = useState(loadLeaderboardSnapshot)
  const [confirmation, setConfirmation] = useState('')
  const [resetDone, setResetDone] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)

  useEffect(() => subscribeLeaderboard(setSnapshot), [])

  const confirmReset = () => {
    if (confirmation !== 'RESET') return
    const result = resetLeaderboard()
    setSnapshot(result.snapshot)
    if (result.cleared) {
      setConfirmation('')
      setResetError(null)
      setResetDone(true)
    } else {
      setResetDone(false)
      setResetError(`Reset could not be saved. The readable storage still contains ${result.snapshot.entries.length} stored runs, ${Object.keys(result.snapshot.personalBests).length} player bests, ${result.mostEfficientRemains ? 'a Most Efficient Run' : 'no Most Efficient Run'}, and ${result.ghostRemains ? 'a ghost replay' : 'no ghost replay'}.`)
    }
  }

  return (
    <main className="display-shell organizer-shell">
      <DisplayHeader label="ORGANIZER CONTROLS" />
      <section className="organizer-panel">
        <p className="eyebrow">LOCAL BOOTH DATA</p>
        <h1>Leaderboard control<span>.</span></h1>
        <p className="organizer-copy">Scores are stored in this browser and shared with open game and spectator displays on this device.</p>
        <div className="organizer-summary">
          <div>
            <span>STORED RUNS</span><strong>{snapshot.entries.length}</strong>
            <span>PLAYER BESTS</span><strong>{Object.keys(snapshot.personalBests).length}</strong>
          </div>
          <ChampionCard snapshot={snapshot} />
          <MostEfficientCard snapshot={snapshot} />
        </div>
        <div className="organizer-reset">
          <h2>Reset leaderboard</h2>
          <p>This clears every locally stored score and efficiency record for this browser. This action cannot be undone.</p>
          <label htmlFor="reset-confirmation">Type <strong>RESET</strong> to enable the reset button</label>
          <input
            id="reset-confirmation"
            value={confirmation}
            onChange={(event) => {
              setConfirmation(event.target.value.toUpperCase())
              setResetDone(false)
              setResetError(null)
            }}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="reset-button" disabled={confirmation !== 'RESET'} onClick={confirmReset}>
            Confirm reset
          </button>
          {resetDone && <p className="reset-success" role="status">Leaderboard cleared for this browser.</p>}
          {resetError && <p className="reset-error" role="alert">{resetError}</p>}
        </div>
        <a className="display-link" href={window.location.pathname}>Return to game ↗</a>
      </section>
    </main>
  )
}