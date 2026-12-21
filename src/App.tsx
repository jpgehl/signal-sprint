import { useMemo, useRef, useState } from 'react'
import { createInitialState, createRoundReplay, ROUND_MS, safeLanePreviewCount, stageSpeed, upcomingSafeLanes } from './game'
import { loadGhost, type GhostRun } from './ghost'
import { boardStanding, isValidInitials, snapshotDailyChampion, snapshotPersonalBest } from './leaderboard'
import { initializeSound } from './sound'
import { useCurrentLocalDay } from './useLocalDay'
import { ATTRACT_DEMO_INPUTS, attractHighlights } from './attract'
import { AttractScreen } from './AttractScreen'
import { IntroScreen } from './IntroScreen'
import { PlayScreen } from './PlayScreen'
import { ResultsScreen } from './ResultsScreen'
import { useAttractMode } from './useAttractMode'
import { useRound } from './useRound'
import { useSoundMute } from './useSoundMute'
import { useBoothRecords } from './useBoothRecords'
import { useRoundFeedback } from './useRoundFeedback'
import { useGhostDuel } from './useGhostDuel'
import { useRoundResult } from './useRoundResult'

function App() {
  const currentLocalDay = useCurrentLocalDay()
  const { game, setGame, countdownText, setCountdownText, roundReset, setRoundReset, roundCompletionAt, laneInputs, recordLaneInput, prepareRound } = useRound()
  const { feedback, impact, speedUpStage, resetRoundFeedback } = useRoundFeedback(game, countdownText)
  const [roundGhost, setRoundGhost] = useState<GhostRun | null>(null)
  const [initials, setInitials] = useState('')
  const [recordsCleared, setRecordsCleared] = useState(false)
  const resetToPlayerEntryRef = useRef<() => void>(() => undefined)
  const { leaderboard, setLeaderboard, ghost, setGhost } = useBoothRecords(game.phase, () => {
    resetToPlayerEntryRef.current()
    setRecordsCleared(true)
  })
  const result = useRoundResult({ game, initials, leaderboard, laneInputs: laneInputs.current, roundCompletionAt, setLeaderboard, setGhost })
  const { personalRecord, ghostRecord, saveWarnings, roundRecord, resetRoundResult } = result
  const duel = useGhostDuel(game, ghost, roundGhost, roundRecord)
  const { ghostSummary, ghostGame, liveGhostGap, duelStats, ghostGap, ghostRanking, leadCue, resetForRound } = duel
  const overtakes = duelStats?.overtakes ?? 0
  const rivalBonuses = duelStats?.rivalBonuses ?? 0

  const resetToPlayerEntry = () => {
    setInitials('')
    setRoundReset(false)
    setRecordsCleared(false)
    setCountdownText(null)
    resetRoundFeedback()
    resetRoundResult()
    setRoundGhost(null)
    setGhost(loadGhost())
    setGame(createInitialState())
  }
  resetToPlayerEntryRef.current = resetToPlayerEntry
  const { attractElapsed, isAttracting, leaveAttract } = useAttractMode(game.phase, resetToPlayerEntry)

  const { muted, toggleMute } = useSoundMute()

  const startRace = (rematch?: GhostRun) => {
    if (!isValidInitials(initials)) return
    initializeSound()
    const currentGhost = loadGhost()
    setGhost(currentGhost)
    setRoundGhost(rematch ?? currentGhost)
    prepareRound()
    setRoundReset(false)
    setRecordsCleared(false)
    resetRoundFeedback()
    resetRoundResult()
    resetForRound(rematch ?? currentGhost)
  }
  const beginRound = () => startRace()

  const changePlayer = () => {
    setInitials('')
    setRecordsCleared(false)
    resetRoundResult()
    setGame(createInitialState())
  }

  const nextLanes = upcomingSafeLanes(game, safeLanePreviewCount(game.elapsedMs))
  const progress = (game.elapsedMs / ROUND_MS) * 100
  const speed = stageSpeed(game.elapsedMs)
  const currentPersonalBest = snapshotPersonalBest(leaderboard, initials)
  const resultStanding = roundRecord ? boardStanding(leaderboard.entries, roundRecord.id) : null
  const dailyWinner = snapshotDailyChampion(leaderboard, currentLocalDay)
  const mostEfficient = leaderboard.mostEfficient
  const mostEfficientLabel = mostEfficient
    ? `MOST EFFICIENT · ${mostEfficient.initials} · ${mostEfficient.unnecessaryLaneChanges ?? 'UNKNOWN'}`
    : 'MOST EFFICIENT · NONE YET'
  const replayDemo = useMemo(() => createRoundReplay(), [])
  const attractGame = isAttracting
    ? replayDemo(ghost?.inputs ?? ATTRACT_DEMO_INPUTS, attractElapsed)
    : null
  const attractStats = useMemo(() => attractHighlights(leaderboard, currentLocalDay), [leaderboard, currentLocalDay])

  return (
    <main className={`app-shell ${game.phase === 'running' || isAttracting ? 'app-shell-running' : ''} ${isAttracting ? 'app-shell-attract' : ''} ${game.phase === 'idle' && !isAttracting ? 'app-shell-intro' : ''}`}>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Signal Sprint home">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span>SIGNAL <strong>SPRINT</strong></span>
        </a>
        <span className="topbar-tag">ARCADE RUN / 01</span>
        <button className="mute-toggle" type="button" onClick={toggleMute} aria-pressed={muted} aria-label={`${muted ? 'Unmute' : 'Mute'} sound (M)`}>
          <span aria-hidden="true">{muted ? '♪̸' : '♫'}</span> {muted ? 'SOUND OFF' : 'SOUND ON'} <kbd>M</kbd>
        </button>
      </header>

      <section className={`game-panel ${game.phase === 'running' || isAttracting ? 'game-panel-running' : ''} ${game.phase === 'ended' ? 'game-panel-results' : ''} ${isAttracting ? 'game-panel-attract' : ''} ${game.phase === 'idle' && !isAttracting ? 'game-panel-intro' : ''}`} id="top" aria-live="off">
        {isAttracting && attractGame && <AttractScreen ghost={ghost} attractGame={attractGame} attractElapsed={attractElapsed} attractStats={attractStats} onLeave={leaveAttract} />}

        {game.phase === 'idle' && !isAttracting && (
          <IntroScreen
            ghostSummary={ghostSummary}
            roundReset={roundReset}
            recordsCleared={recordsCleared}
            initials={initials}
            leaderboard={leaderboard}
            mostEfficientLabel={mostEfficientLabel}
            dailyWinner={dailyWinner}
            onBeginRound={beginRound}
            onChangePlayer={changePlayer}
            onInitialsChange={setInitials}
          />
        )}

        {game.phase === 'running' && (
          <PlayScreen
            game={game}
            roundGhost={roundGhost}
            ghostGame={ghostGame}
            liveGhostGap={liveGhostGap}
            nextLanes={nextLanes}
            countdownText={countdownText}
            feedback={feedback}
            impact={impact}
            speedUpStage={speedUpStage}
            speed={speed}
            leadCue={leadCue}
            progress={progress}
            onMove={recordLaneInput}
          />
        )}

        {game.phase === 'ended' && (
          <ResultsScreen
            game={game}
            personalRecord={personalRecord}
            initials={initials}
            currentPersonalBest={currentPersonalBest}
            standing={resultStanding}
            saveWarnings={saveWarnings}
            onPlayAgain={beginRound}
            onRematch={roundGhost ? () => startRace(roundGhost) : undefined}
            rivalEvents={duel.rivalFinal?.events}
            newTarget={roundGhost !== null && ghost?.recordedAt !== roundGhost.recordedAt}
            onNextPlayer={changePlayer}
            roundGhost={roundGhost}
            ghostGap={ghostGap}
            ghostRecord={ghostRecord}
            ghostRanking={ghostRanking}
            overtakes={overtakes}
            rivalBonuses={rivalBonuses}
            roundRecord={roundRecord}
            leaderboardEntries={leaderboard.entries}
            mostEfficientLabel={mostEfficientLabel}
            dailyWinner={dailyWinner}
          />
        )}
      </section>

      <footer className="page-footer"><span>KEEP YOUR EYES ON THE NEXT GATE</span><span>SS / 001</span></footer>
    </main>
  )
}

export default App