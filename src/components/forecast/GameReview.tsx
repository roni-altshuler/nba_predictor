import Link from 'next/link'
import type { ArchiveGame } from '@/lib/history'
import { pct, stamp } from '@/lib/format'
import { seasonReviews } from '@/lib/review'

export function GameReview({ game }: { game: ArchiveGame }) {
  const { recent, first, p } = seasonReviews(game.season)(game)
  const actual = game.home_score - game.away_score
  const margin = recent ? recent.exp_margin : first ? first.expMargin : game.exp_margin
  const total = recent ? recent.exp_total : first ? first.expTotal : game.exp_total
  const side = (n: number) => n > 0 ? game.home : game.away
  const spread = (n?: number) => n === undefined ? '—' : n === 0 ? 'Even' : `${side(n)} +${Number(Math.abs(n).toFixed(1))}`
  const pick = (n: number) => n === .5 ? 'Even · 50%' : `${side(n-.5)} · ${pct(Math.max(n,1-n))}`
  const result = p === undefined || p === .5 ? null : side(p-.5) === side(actual)
  const published = recent?.generated_at ?? first?.generatedAt
  const stats = comparison(game.box_away, game.box_home)
  return <section id="game-review" className="mb-5 grid scroll-mt-20 gap-3 lg:grid-cols-2">
    <div className="card p-4 sm:p-5">
      <p className="eyebrow">{recent ? 'Latest saved pregame forecast' : first ? 'First published forecast' : p !== undefined ? 'Historical backtest' : 'Final result'}</p>
      {p !== undefined ? <>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl">{pick(p)}</h2>
          {result !== null && <strong className={result ? 'text-[var(--accent-primary-soft)]' : 'text-[var(--accent-warn-soft)]'}>{result ? 'Correct pick' : 'Missed pick'}</strong>}
        </div>
        <p className="subtle mt-1">{published ? stamp(published) : 'Reconstructed from earlier games. Excluded from the published record.'}</p>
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
    {stats.length > 0 && <div className="card p-4 sm:p-5">
      <h2 className="mb-3 flex justify-between text-lg"><span>{game.away}</span>Team stats<span>{game.home}</span></h2>
      {stats.map(({ label, left, right, share }) => <div key={label} className="mt-3">
        <div className="mb-1 flex justify-between text-sm tabular-nums"><b>{left}</b><span className="subtle">{label}</span><b>{right}</b></div>
        <div className="meter" aria-hidden="true" style={{background: share === null ? undefined : 'var(--accent-info)'}}>
          <span style={{width: `${(share ?? 0)*100}%`, background: 'var(--viz-model)'}}/>
        </div>
      </div>)}
    </div>}
  </section>
}

function comparison(away?: Record<string,number>, home?: Record<string,number>) {
  if (!away || !home) return []
  const rows = [['Field goals', 'fgm','fga'], ['Three-pointers','fg3m','fg3a'], ['Free throws','ftm','fta'], ['Rebounds','reb'], ['Assists','ast']]
  return rows.flatMap(([label, key, attempts]) => {
    const value = (box: Record<string,number>) => attempts ? box[key]/box[attempts] : box[key]
    const a = value(away), b = value(home)
    if (![a,b].every(Number.isFinite)) return []
    return [{label, left: attempts ? pct(a) : String(a), right: attempts ? pct(b) : String(b), share: a+b ? a/(a+b) : null}]
  })
}
