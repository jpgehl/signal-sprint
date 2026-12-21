import type { CSSProperties } from 'react'
import { ROUND_MS, type RoundEvent } from './game'
import { raceTimeline, timelineInsights } from './timeline'

function formatTimelineTime(atMs: number): string {
  return `${atMs / 1_000}s`
}

export function RaceTimeline({ events }: { events: readonly RoundEvent[] }) {
  const timeline = raceTimeline(events)
  const insights = timelineInsights(timeline)

  return (
    <section className="race-timeline" aria-labelledby="race-timeline-title">
      <h2 id="race-timeline-title">YOUR RACE</h2>
      <div className="race-timeline-axis" aria-hidden="true">
        {[0, 15, 30, ROUND_MS / 1_000].map((second) => (
          <span key={second}>{second}s</span>
        ))}
      </div>
      <div className="race-timeline-plot" aria-hidden="true">
        <div className="race-timeline-row race-timeline-bonuses">
          {timeline.markers.filter((marker) => marker.type === 'bonus').map((marker) => (
            <span
              className={`race-timeline-marker race-timeline-bonus ${marker.success ? 'is-success' : 'is-missed'}`}
              key={`bonus-${marker.number}`}
              style={{ '--timeline-position': `${marker.positionPercent * 100}%` } as CSSProperties}
            />
          ))}
        </div>
        <div className="race-timeline-row race-timeline-gates">
          {timeline.markers.filter((marker) => marker.type === 'gate').map((marker) => (
            <span
              className={`race-timeline-marker race-timeline-gate gate-type-${marker.gateType ?? 'normal'} ${marker.success ? 'is-success' : 'is-missed'}`}
              key={`gate-${marker.number}`}
              style={{
                '--timeline-position': `${marker.positionPercent * 100}%`,
                '--timeline-combo': marker.multiplier,
              } as CSSProperties}
            >
              {marker.success ? '✓' : '✗'}
            </span>
          ))}
        </div>
      </div>
      <div className="race-timeline-legend" aria-hidden="true">
        <span><i className="race-timeline-legend-gate" /> GATE</span>
        <span><i className="race-timeline-legend-lock" /> LOCK</span>
        <span><i className="race-timeline-legend-deep" /> DEEP LOCK</span>
        <span><i className="race-timeline-legend-split" /> SPLIT</span>
        <span><i className="race-timeline-legend-precision" /> PRECISION</span>
        <span><i className="race-timeline-legend-bonus" /> BONUS</span>
        <span><i className="race-timeline-legend-miss" /> MISSED</span>
      </div>
      <ol className="sr-only">
        {timeline.markers.map((marker) => (
          <li key={`${marker.type}-${marker.number}`}>
            {marker.type === 'gate' ? `Gate ${marker.number} (${marker.gateType ?? 'normal'})` : `Bonus signal ${marker.number}`} at {formatTimelineTime(marker.atMs)}: {marker.success
              ? marker.type === 'gate'
                ? `cleared for ${marker.points} points${marker.precisionRating ? `, precision ${marker.precisionRating}` : ''}`
                : `collected for ${marker.points} points`
              : `missed, ${marker.points} points`}
          </li>
        ))}
      </ol>
      <div className="race-timeline-stats">
        <strong>{timeline.accuracyPercent}% <span>ACCURACY</span></strong>
      </div>
      {timeline.missedGates.length > 0 && (
        <div className="race-timeline-misses" aria-label="Missed gates">
          {timeline.missedGates.map((gate) => (
            <span className="race-timeline-miss" key={gate.number}>G{gate.number} · {formatTimelineTime(gate.atMs)}</span>
          ))}
        </div>
      )}
      <ul className="race-timeline-insights">
        {insights.map((insight) => <li key={insight}>{insight}</li>)}
      </ul>
    </section>
  )
}