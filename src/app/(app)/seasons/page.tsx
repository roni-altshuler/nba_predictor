import Link from 'next/link'

import { getSeasonsIndex } from '@/lib/history'
import { num, stamp } from '@/lib/format'

export const metadata = { title: 'Seasons' }
export const dynamic = 'force-static'

export default function SeasonsPage() {
  const index = getSeasonsIndex()

  if (!index) {
    return (
      <div className="card p-6">
        <h1 className="text-sm">No archive published</h1>
        <p className="mt-2 text-xs text-[var(--text-tertiary)]">
          Run <code className="font-numeric">build_history</code> to generate one.
        </p>
      </div>
    )
  }

  return (
    <div>
      <header className="mb-6">
        <p className="eyebrow">NBA · {index.seasons.length} seasons</p>
        <h1 className="display text-5xl">Season archive</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Explore past standings, game results and playoff brackets. Select a team in the standings for its game log.
        </p>
        <Link className="action mt-4" href="/results">Explore results by competition →</Link>
      </header>

      <p className="subtle mb-6">
        Model scores in this table are historical backtests. The first {index.warmup_seasons} seasons are used for training.{' '}
        <Link
          href="/about#backtest"
          className="text-[var(--accent-info)] hover:underline"
        >
          Why a backtest is never a live record
        </Link>
      </p>

      <div className="card overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th scope="col">Season</th>
              <th scope="col">Champion</th>
              <th scope="col">Best record</th>
              <th scope="col" className="numeric text-right">Games</th>
              <th scope="col" className="numeric text-right">Model Brier</th>
              <th scope="col" className="numeric text-right">Market Brier</th>
            </tr>
          </thead>
          <tbody>
            {index.seasons.map((season) => (
              <tr key={season.season}>
                <td>
                  <Link
                    href={`/seasons/${season.season}`}
                    className="numeric text-[var(--accent-info)] hover:underline"
                  >
                    {season.label}
                  </Link>
                </td>
                <td>
                  {season.champion ? (
                    <Link
                      href={`/seasons/${season.season}/games?team=${season.champion}&competition=playoffs`}
                      className="text-[var(--text-primary)] hover:underline"
                    >
                      {season.champion}
                    </Link>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="text-[var(--text-secondary)]">
                  {season.best_record
                    ? `${season.best_record.team} ${season.best_record.wins}–${season.best_record.losses}`
                    : '—'}
                </td>
                <td className="numeric text-right"><Link className="underline" href={`/seasons/${season.season}/games`}>{season.games.toLocaleString()}</Link></td>
                <td className="numeric text-right">
                  {season.model_brier != null ? num(season.model_brier, 4) : '—'}
                </td>
                <td className="numeric text-right">
                  {season.market_brier != null ? num(season.market_brier, 4) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-[11px] text-[var(--text-tertiary)]">
        A blank market column means no published price existed in the source
        for that season — shown as absent rather than filled in.
      </p>
      <p className="mt-4 font-numeric text-[10px] text-[var(--text-tertiary)]">
        archive generated {stamp(index.generated_at)}
      </p>
    </div>
  )
}
