import type { PhotoFinishExplanation } from './photoFinish'

export function PhotoFinish({ result }: { result: PhotoFinishExplanation }) {
  const tone = result.winner === 'player' ? 'player-wins' : result.winner === 'rival' ? 'rival-wins' : 'even'

  return (
    <section className={`photo-finish ${tone}`} aria-labelledby="photo-finish-title">
      <h2 id="photo-finish-title">LEADERBOARD TIEBREAK</h2>
      <table>
        <thead>
          <tr><th scope="col" /><th scope="col">{result.playerLabel}</th><th scope="col">{result.rivalLabel}</th></tr>
        </thead>
        <tbody>
          {result.rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td>{row.player === null ? '—' : row.label === 'Score' ? row.player.toLocaleString() : row.player}</td>
              <td>{row.rival === null ? '—' : row.label === 'Score' ? row.rival.toLocaleString() : row.rival}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{result.explanation}</p>
    </section>
  )
}