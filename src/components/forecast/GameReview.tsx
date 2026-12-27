import Link from 'next/link'
import type { ArchiveGame } from '@/lib/history'
import { pct, stamp } from '@/lib/format'
import { seasonReviews } from '@/lib/review'
import { storedTeamTotals } from '@/lib/teamTotals'

const unavailable = {
  missing: 'The archive does not include complete totals for both teams.',
  invalid: 'The archived team counts are inconsistent.',
  'score-mismatch': 'The archived shooting totals do not match the final score.',
}

export function GameReview({ game }: { game: ArchiveGame }) {
  const { recent, first, held, p } = seasonReviews(game.season)(game)
  const actual = game.home_score - game.away_score
  const margin = recent ? recent.exp_margin : first ? first.expMargin : game.exp_margin
  const total = recent ? recent.exp_total : first ? first.expTotal : game.exp_total
  const side = (n: number) => n > 0 ? game.home : game.away
  const spread = (n?: number) => n === undefined ? '—' : n === 0 ? 'Even' : `${side(n)} +${Number(Math.abs(n).toFixed(1))}`
  const pick = (n: number) => n === .5 ? 'Even · 50%' : `${side(n-.5)} · ${pct(Math.max(n,1-n))}`
  const result = p === undefined || p === .5 ? null : side(p-.5) === side(actual)
  const published = recent?.generated_at ?? first?.generatedAt
  const totals = storedTeamTotals(game)
  return <section id="game-review" className="mb-5 grid scroll-mt-20 gap-3 lg:grid-cols-2">
    <div className="card p-4 sm:p-5">
      <p className="eyebrow">{recent ? 'Saved pregame forecast' : first ? 'First saved forecast' : p !== undefined ? 'Historical backtest' : 'Final result'}</p>
      {held && <p className="subtle mt-1">Later estimates are excluded while we verify their timestamps.</p>}
      {p !== undefined ? <>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl">{pick(p)}</h2>
          {result !== null && <strong className={result ? 'text-[var(--accent-primary-soft)]' : 'text-[var(--accent-warn-soft)]'}>{result ? 'Correct pick' : 'Missed pick'}</strong>}
        </div>
        <p className="subtle mt-1">{published ? stamp(published) : 'Reconstructed from earlier games. Excluded from the published record.'}</p>
        <p className="subtle mt-1">Win chances · {game.away} {pct(1 - p)} / {game.home} {pct(p)}. One game cannot establish calibration.</p>
        <div className="my-4 grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-2 text-right text-sm tabular-nums">
          <span/><span className="subtle">Forecast</span><span className="subtle">Final</span>
          <span className="text-left">Margin</span><span>{spread(margin)}</span><b>{spread(actual)}</b>
          <span className="text-left">Total points</span><span>{total?.toFixed(1) ?? '—'}</span><b>{game.home_score + game.away_score}</b>
        </div>
        {first && <p className="subtle border-t border-[var(--border-color)] pt-3">
          The <Link className="underline" href="/accuracy">published record</Link> uses the first pick, {pick(first.probability)} on {stamp(first.generatedAt)}.
        </p>}
      </> : <p className="my-3 text-sm">No published or reconstructed prediction is available for this game.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {[game.away,game.home].map(team => <Link key={team} className="action" href={`/seasons/${game.season}/games?team=${team}`}>{team} season →</Link>)}
      </div>
    </div>
    {totals.status === 'valid' ? <div className="card p-4 sm:p-5">
      <h2 className="mb-3 flex justify-between text-lg"><span>{game.away}</span>Team stats<span>{game.home}</span></h2>
      <p className="subtle mb-3">
        {game.away} scored {game.away_score - totals.away.ftm} points from the field and {totals.away.ftm} at the line.{' '}
        {game.home} scored {game.home_score - totals.home.ftm} from the field and {totals.home.ftm} at the line.
      </p>
      {comparison(totals.away, totals.home).map(({ label, left, right, share }) => <div key={label} className="mt-3">
        <div className="mb-1 flex justify-between text-sm tabular-nums"><b>{left}</b><span className="subtle">{label}</span><b>{right}</b></div>
        <div className="meter" aria-hidden="true" style={{background: share === null ? undefined : 'var(--accent-info)'}}>
          <span style={{width: `${(share ?? 0)*100}%`, background: 'var(--viz-model)'}}/>
        </div>
      </div>)}
    </div> : <div className="card p-4 sm:p-5">
      <h2 className="mb-2 text-lg">Stored team stats unavailable</h2>
      <p className="subtle">{unavailable[totals.status]}</p>
    </div>}
  </section>
}

function comparison(away: Record<string,number>, home: Record<string,number>) {
  const rows = [['Field goals', 'fgm','fga'], ['Three-pointers','fg3m','fg3a'], ['Free throws','ftm','fta'], ['Rebounds','reb'], ['Assists','ast']]
  return rows.flatMap(([label, key, attempts]) => {
    const value = (box: Record<string,number>) => attempts ? box[key]/box[attempts] : box[key]
    const a = value(away), b = value(home)
    if (![a,b].every(Number.isFinite)) return []
    return [{label, left: attempts ? pct(a) : String(a), right: attempts ? pct(b) : String(b), share: a+b ? a/(a+b) : null}]
  })
}
