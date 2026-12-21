import { memo } from 'react'
import { RivalPreview } from './RunnerSprite'
import { ROUND_MS, type RoundEvent } from './game'
import { CHECKPOINTS, checkpointGap, formatGhostGap, type GhostRun, type GhostRunSummary, type RecordGap } from './ghost'

export function GhostHeroCard({ summary }: { summary: GhostRunSummary | null }) {
  return (
    <div className={`ghost-hero-card ${summary ? '' : 'ghost-hero-empty'}`}>
      <span className="ghost-hero-icon" aria-hidden="true"><RivalPreview /></span>
      <div className="ghost-hero-details">
        {summary ? (
          <>
            <span className="ghost-hero-label">CURRENT GHOST RIVAL</span>
            <strong className="ghost-hero-initials">{summary.initials}</strong>
            <strong className="ghost-hero-score">{summary.score.toLocaleString()} <small>PTS</small></strong>
            <span className="ghost-hero-stats">{summary.gatesCleared}/{summary.totalGates} GATES · {summary.bonusesCollected} BONUSES</span>
          </>
        ) : (
          <>
            <span className="ghost-hero-label">NO GHOST RECORDED YET</span>
            <strong className="ghost-hero-initials">SET THE PACE</strong>
            <span className="ghost-hero-stats">Your best-ranked run becomes the rival.</span>
          </>
        )}
      </div>
    </div>
  )
}

export const GhostDuelHud = memo(function GhostDuelHud({ score, ghost, ghostScore, gap }: {
  score: number
  ghost: GhostRun | null
  ghostScore: number | undefined
  gap: { label: string; tone: 'ahead' | 'behind' | 'level' } | null
}) {
  return (
    <div className={`ghost-duel ${gap?.tone ?? 'level'}`}>
      <div className="ghost-duel-score"><span>YOU</span><strong>{score.toLocaleString()}</strong></div>
      <div className="ghost-duel-score"><span>GHOST {ghost?.initials ?? ''}</span><strong>{ghostScore !== undefined ? ghostScore.toLocaleString() : 'NO GHOST'}</strong></div>
      <strong className="ghost-duel-gap">{gap?.label ?? 'SET THE RIVAL'}</strong>
      {ghostScore !== undefined && (
        <span className="duel-meter" aria-hidden="true">
          <i style={{ left: `${50 + 47 * Math.tanh((score - ghostScore) / 400)}%` }} />
        </span>
      )}
    </div>
  )
})

export function CheckpointRecap({ player, rival, initials }: {
  player: readonly RoundEvent[]
  rival: readonly RoundEvent[]
  initials: string
}) {
  return (
    <section className="duel-recap" aria-label="Ghost checkpoint gaps">
      <h2>YOUR LEAD VS {initials}</h2>
      <ol>
        {[...CHECKPOINTS, ROUND_MS].map(ms => {
          const diff = checkpointGap(player, rival, ms)
          const gap = formatGhostGap(diff)
          return (
            <li key={ms} className={gap.tone} aria-label={`${ms / 1000} seconds, ${gap.label}`}>
              <span>{ms === ROUND_MS ? 'FINISH' : `${ms / 1000}s`}</span>
              <strong>{diff === 0 ? 'EVEN' : `${diff > 0 ? '+' : ''}${diff.toLocaleString()}`}</strong>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function GhostResultPanel({ ghost, gap, ghostRecord, ranking, saveWarning }: {
  ghost: GhostRun | null
  gap: RecordGap
  ghostRecord: boolean
  ranking: number | null
  saveWarning: boolean
}) {
  const rival = ghost?.initials
  const result = !ghost
    ? ghostRecord ? 'YOU SET THE GHOST' : saveWarning ? 'GHOST NOT SAVED' : 'NO RIVAL YET'
    : gap.status === 'record' ? `YOU BEAT ${rival} BY ${gap.points.toLocaleString()} PTS`
    : gap.status === 'short' ? `${rival} WON BY ${gap.points.toLocaleString()} PTS`
    : ranking === null || ranking === 0 ? `TIED WITH ${rival}`
    : ranking < 0 ? `YOU BEAT ${rival} ON FEWER EXTRA MOVES`
    : `${rival} WON ON FEWER EXTRA MOVES`
  return (
    <section className="ghost-result-panel" aria-label="Ghost rival results">
      <strong>{result}</strong>
      {ghost && ghostRecord && <span>NEW GHOST RECORD</span>}
    </section>
  )
}
