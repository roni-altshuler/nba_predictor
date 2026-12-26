import { EvidencePanel } from '@/components/evidence/EvidencePanel'
import { DailySlate } from '@/components/schedule/DailySlate'
import { SeasonCalendar } from '@/components/schedule/SeasonCalendar'
import {
  getGameForecasts,
  getSeasonProjections,
  groupByWeek,
  scheduleGames,
} from '@/lib/artifacts'
import { stamp } from '@/lib/format'
import { easternDay } from '@/lib/courtside'
import Link from 'next/link'

export const metadata = { title: 'Games' }
export const dynamic = 'force-static'

/** A shareable daily slate leads; weekly calendars mount when requested. */
export default function GamesPage() {
  const forecasts = getGameForecasts()
  const projections = getSeasonProjections()

  const schedule = forecasts ? scheduleGames(forecasts) : []
  if (!forecasts || !schedule.length) {
    return (
      <div className="card p-6">
        <h1 className="text-sm">No forecasts published</h1>
        <p className="mt-2 text-xs leading-relaxed text-[var(--text-tertiary)]">
          Game probabilities are unavailable in this snapshot. Explore the season archive or check back after the next published forecast.
        </p>
        <Link href="/seasons" className="mt-3 inline-flex min-h-[44px] items-center text-sm text-[var(--accent-info)] hover:underline">Browse past seasons →</Link>
      </div>
    )
  }

  const weeks = groupByWeek(schedule, forecasts.season_start)
  const anchored = weeks[0]?.anchored ?? false

  return (
    <div>
      <header className="mb-6">
        <p className="eyebrow">Season {forecasts.season - 1}–{String(forecasts.season).slice(-2)}</p>
        <h1 className="display text-5xl">Game forecasts</h1>
        <p className="mt-3 text-sm text-[var(--text-secondary)]">Open a matchup for predicted scores, team form and win probabilities.</p>
        <p className="mt-3 font-numeric text-xs text-[var(--text-tertiary)]">Generated {stamp(forecasts.generated_at)} · {forecasts.n_games.toLocaleString()} forecasts for {schedule.length.toLocaleString()} scheduled games</p>
      </header>

      <div className="mb-4 flex flex-wrap gap-2"><Link href="/results" className="action">Final scores &amp; reviews →</Link><Link className="action" href="/playoffs">Playoff race</Link></div>
      <DailySlate games={schedule} initialDay={easternDay(schedule[0].date_utc)} />

      <SeasonCalendar weeks={weeks} />

      {!anchored ? (
        <p className="mb-6 text-[11px] leading-relaxed text-[var(--text-tertiary)]">
          Week numbers are counted from the earliest fixture published here
          rather than from the season opener, because the forecast artifact
          carries no opening date. Republish it with a current
          <code className="font-numeric"> forecast_season </code>
          run to anchor them.
        </p>
      ) : null}

      <EvidencePanel measured={projections?.measured} />

      <p className="mt-4 font-numeric text-[10px] text-[var(--text-tertiary)]">
        model {forecasts.model_version} · generated {stamp(forecasts.generated_at)}
      </p>
    </div>
  )
}
