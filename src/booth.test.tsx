import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { CourseTrack } from './CourseTrack'
import { IntroScreen } from './IntroScreen'
import { COURSE_STAGES, OVERDRIVE_START_MS, replayRound, stageSpeed } from './game'
import { MAX_STORED_ENTRIES } from './leaderboard'

describe('booth displays', () => {
  it('includes personal bests outside the retained top runs in Top Players', () => {
    const best = {
      id: 'best', initials: 'WIN', score: 2000, gatesCleared: 14, bonusPoints: 0,
      bestCombo: 5, recordedAt: '2026-12-13T10:00:00.000Z',
    }
    const other = { ...best, id: 'other', initials: 'JAI', score: 1000 }
    const entries = Array.from({ length: MAX_STORED_ENTRIES }, (_, i) => ({ ...best, id: String(i) }))
    vi.stubGlobal('window', { location: { pathname: '/signal-sprint/' } })
    try {
      const html = renderToStaticMarkup(<IntroScreen
        ghostSummary={null} roundReset={false} recordsCleared={false} initials=""
        leaderboard={{ entries, personalBests: { WIN: entries[0], JAI: other }, dailyChampions: {}, mostEfficient: null }}
        mostEfficientLabel="" dailyWinner={null}
        onBeginRound={vi.fn()} onChangePlayer={vi.fn()} onInitialsChange={vi.fn()}
      />)
      expect(html).toMatch(/intro-top-players"[^>]*>.*<strong>WIN<\/strong>.*<strong>JAI<\/strong>/)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  function trackAt(ms: number) {
    const game = replayRound([], ms)
    return renderToStaticMarkup(<CourseTrack
      game={game} countdown={null} impact={null} speedUpStage={COURSE_STAGES.length - 1}
      speed={stageSpeed(ms)} ghost={null} ghostGame={null} leadCue={null} onMove={vi.fn()}
      feedback={game.events.slice(-2).map(event => ({ event, id: String(event.atMs) }))}
    />)
  }

  it('announces the final sprint at the start of Overdrive', () => {
    expect(trackAt(OVERDRIVE_START_MS)).toContain('OVERDRIVE <span>FINAL SPRINT</span>')
  })

  it('marks the earlier miss when the same lane earns points 900 ms later', () => {
    const html = trackAt(41_400)
    expect(html).toMatch(/score-miss" data-superseded="true"[^>]*>MISS/)
    expect(html).toMatch(/score-success" style="[^"]*">\+100/)
  })
})
