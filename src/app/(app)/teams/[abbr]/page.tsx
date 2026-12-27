import Link from 'next/link'
import { notFound } from 'next/navigation'

import { RatingHistoryChart } from '@/components/charts/RatingHistoryChart'
import { BackLink } from '@/components/primitives/BackLink'
import { StatTile } from '@/components/primitives/StatTile'
import { RestoreSectionFocus } from '@/components/primitives/RestoreSectionFocus'
import { TeamLogo } from '@/components/primitives/TeamLogo'
import { RosterSnapshot } from '@/components/players/SeasonPeople'
import { TeamSchedule } from '@/components/schedule/TeamSchedule'
import { getGameForecasts, getPowerRatings, getSeasonProjections } from '@/lib/artifacts'
import { seasonLabel } from '@/lib/competitions'
import { pct, signed } from '@/lib/format'
import { getRatingHistory, getSeason } from '@/lib/history'
import { finalsFor } from '@/lib/people'
import { teamScheduleGames } from '@/lib/teamSchedule'
import { timestamp } from '@/lib/trackRecord'

export const dynamic = 'force-static'

const resultDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric',
})

export function generateStaticParams() {
  const ratings = getPowerRatings()
  return (ratings?.teams ?? []).map((t) => ({ abbr: t.abbreviation }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ abbr: string }>
}) {
  const { abbr } = await params
  const team = getPowerRatings()?.teams.find(
    (t) => t.abbreviation.toLowerCase() === abbr.toLowerCase(),
  )
  return { title: team?.name ?? abbr }
}

export default async function TeamPage({
  params,
}: {
  params: Promise<{ abbr: string }>
}) {
  const { abbr } = await params
  const key = abbr.toUpperCase()

  const ratings = getPowerRatings()
  const team = ratings?.teams.find((t) => t.abbreviation.toUpperCase() === key)
  if (!team || !ratings) notFound()

  const projections = getSeasonProjections()
  const projection = projections?.season === ratings.season
    ? projections.teams.find(t => t.team_id === team.team_id && t.name === team.name)
    : undefined

  const slate = getGameForecasts()
  const forecasts = slate?.season === ratings.season ? slate : null
  const upcoming = teamScheduleGames(forecasts?.games ?? [], team.team_id)

  const history = getRatingHistory()

  // The league band for the emphasis chart: 10th/90th percentile per season,
  // computed from the same rating history so it cannot disagree with the line.
  const band =
    history?.seasons.map((_, i) => {
      const column = Object.values(history.teams)
        .map((series) => series[i])
        .filter((v): v is number => v != null)
        .sort((a, b) => a - b)
      if (column.length < 5) return null
      const at = (q: number) => column[Math.floor(q * (column.length - 1))]
      return { low: at(0.1), high: at(0.9) }
    }) ?? []

  // The newest archive can be this season in progress or last season before opening night.
  const archives = [ratings.season, ratings.season - 1].flatMap(season => {
    const file = getSeason(season)
    const previous = season < ratings.season
    if (file?.season !== season || (previous && !file.champion)) return []
    const record = file.standings.find(s => s.team_id === team.team_id && s.abbreviation === team.abbreviation)
    if (!record || record.played <= 0) return []
    const label = previous ? 'Last season' : file.champion ? 'Completed season' : 'Current season'
    const games = file.games.filter(g => g.season === season && timestamp(g.date) && (
      (g.home_id === record.team_id && g.home === record.abbreviation) ||
      (g.away_id === record.team_id && g.away === record.abbreviation)
    ))
    return [{ season, label, record, games }]
  })
  const completed = archives.flatMap(archive => archive.games)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || b.id.localeCompare(a.id))
  const playerGames = completed.slice(0, 3)
  const finalsGame = completed.find(g => finalsFor(g))
  const resultsSeason = playerGames[0]?.season

  return (
    <div>
      <header className="mb-6">
        <BackLink href="/ratings" label="Power ratings" />
        <div className="mt-3 flex items-center gap-4">
          <TeamLogo
            logo={team.logo}
            abbreviation={team.abbreviation}
            name={team.name}
            size={56}
          />
          <div>
            <h1 className="text-2xl">{team.name}</h1>
            <p className="mt-1 text-xs text-[var(--text-tertiary)]">
              {team.conference} · power rating #{team.rank}
            </p>
            <p className="mt-2 font-numeric text-xs text-[var(--text-secondary)]">
              {seasonLabel(ratings.season)} regular-season outlook
            </p>
          </div>
        </div>
        <nav aria-label="Team sections" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--border-color)] pt-2 font-numeric text-xs text-[var(--accent-info)]">
          <Link className="action" href={`/playoffs?team=${team.abbreviation}`}>Playoff path</Link>
          {resultsSeason && <Link className="action" href={`/seasons/${resultsSeason}/games?team=${team.abbreviation}`}>Game results{resultsSeason !== ratings.season && ` · ${seasonLabel(resultsSeason)}`}</Link>}
          <a href="#team-schedule" className="inline-flex min-h-[44px] items-center underline underline-offset-4">Schedule</a>
          <a href="#team-season-outlook" className="inline-flex min-h-[44px] items-center underline underline-offset-4">Season</a>
          <a href="#team-players" className="inline-flex min-h-[44px] items-center underline underline-offset-4">Players</a>
          {history && history.seasons.length > 2 ? <a href="#team-rating-history" className="inline-flex min-h-[44px] items-center underline underline-offset-4">Ratings</a> : null}
        </nav>
      </header>

      <section id="team-season-outlook" aria-label="Season projection" className="mb-8 grid scroll-mt-20 grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Elo" className="card p-3" valueClassName="mt-1 text-lg">
          {String(Math.round(team.elo))}
        </StatTile>
        {projection ? (
          <>
            <StatTile
              label="Projected"
              className="card p-3"
              valueClassName="mt-1 text-lg"
            >
              {`${projection.wins.toFixed(1)}–${projection.losses.toFixed(1)}`}
            </StatTile>
            <StatTile
              label="Playoffs"
              className="card p-3"
              valueClassName="mt-1 text-lg"
            >
              {pct(projection.p_playoffs, 0)}
            </StatTile>
            <StatTile
              label="Title"
              className="card p-3"
              valueClassName="mt-1 text-lg"
            >
              {pct(projection.p_championship)}
            </StatTile>
          </>
        ) : (
          <StatTile
            label="Projection"
            className="card p-3"
            valueClassName="mt-1 text-lg"
          >
            —
          </StatTile>
        )}
      </section>

      <TeamSchedule games={upcoming} team={team.abbreviation}
        season={forecasts?.season ?? null} generatedAt={forecasts?.generated_at ?? null}
        trainedThrough={forecasts?.trained_through} />

      {archives.map(({ season, label, record }) => (
        <section key={season} aria-labelledby={`team-record-${season}`} className="mb-8">
          <h2 id={`team-record-${season}`} className="mb-3 text-sm">
            {label} ·{' '}
            <Link
              href={`/seasons/${season}`}
              className="text-[var(--accent-info)] hover:underline"
            >
              {seasonLabel(season)}
            </Link> · Regular season
          </h2>
          <div className="card grid grid-cols-2 gap-4 p-4 sm:grid-cols-3 lg:grid-cols-5">
            <StatTile label="Record">{`${record.wins}–${record.losses}`}</StatTile>
            <StatTile label="Home">{`${record.home_wins}–${record.home_losses}`}</StatTile>
            <StatTile label="Away">{`${record.away_wins}–${record.away_losses}`}</StatTile>
            <StatTile label="Point differential per game">{signed(record.point_diff / record.played)}</StatTile>
            <StatTile label="Conference">
              {record.conference_rank ? `#${record.conference_rank}` : '—'}
            </StatTile>
          </div>
        </section>
      ))}

      <section aria-labelledby="team-players" className="mb-8">
        <h2 id="team-players" tabIndex={-1} className="mb-3 scroll-mt-20 text-sm">Explore players</h2>
        <RestoreSectionFocus id="team-players" />
        <RosterSnapshot season={ratings.season} team={team} />
        {finalsGame && (
          <Link href={`/games/${finalsGame.id}#player-box-scores`} prefetch={false} className="action mb-4">
            {seasonLabel(finalsGame.season)} Finals · {finalsGame.away} at {finalsGame.home} · Game leaders →
          </Link>
        )}
        <p className="mb-3 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
          Open a completed game to see its players and stats when ESPN has a box score.
        </p>
        {playerGames.length ? <div className="grid gap-3 sm:grid-cols-3">{playerGames.map(game => (
          <Link key={game.id} href={`/games/${game.id}#player-box-scores`} prefetch={false} className="card flex min-w-0 flex-col gap-3 p-4">
            <span className="font-numeric text-[11px] text-[var(--text-tertiary)]">{seasonLabel(game.season)} · Final</span>
            <time dateTime={game.date} className="text-sm">{resultDate.format(new Date(game.date))} ET</time>
            <span className="font-numeric text-sm">{game.away} {game.away_score} – {game.home_score} {game.home}</span>
            <span className="break-words text-xs text-[var(--text-secondary)]">{game.venue?.trim() || 'Venue unavailable'}</span>
            <span className="mt-auto text-xs text-[var(--accent-info)]">Player box score →</span>
          </Link>
        ))}</div> : <p className="card p-4 text-sm text-[var(--text-secondary)]">No completed games are published for this team.</p>}
      </section>

      {history && history.seasons.length > 2 ? (
        <section id="team-rating-history" className="mb-8 scroll-mt-20">
          <h2 className="mb-3 text-sm">Rating history</h2>
          <div className="card p-4">
            <RatingHistoryChart
              seasons={history.seasons}
              values={history.teams[team.abbreviation] ?? []}
              band={band}
              label={team.name}
            />
          </div>
        </section>
      ) : null}

      {projection && Object.keys(projection.seed_distribution).length ? (
        <section className="mb-8">
          <h2 className="mb-3 text-sm">Where they finish</h2>
          <div className="card p-4">
            <SeedDistribution distribution={projection.seed_distribution} />
          </div>
        </section>
      ) : null}

    </div>
  )
}

/**
 * Seed likelihood as a sequential ramp — one hue, more-is-darker, never a
 * rainbow. The number is printed beside every bar because colour alone
 * never carries a value on this site.
 */
function SeedDistribution({
  distribution,
}: {
  distribution: Record<string, number>
}) {
  const entries = Object.entries(distribution)
    .map(([seed, p]) => ({ seed: Number(seed), p }))
    .sort((a, b) => a.seed - b.seed)
  const max = Math.max(...entries.map((e) => e.p), 0.01)

  return (
    <div className="space-y-1.5">
      {entries.map(({ seed, p }) => (
        <div key={seed} className="flex items-center gap-3">
          <span className="w-8 shrink-0 font-numeric text-[11px] text-[var(--text-tertiary)]">
            #{seed}
          </span>
          <div className="prob-track flex-1">
            <div
              className="h-full"
              style={{
                width: `${(p / max) * 100}%`,
                background: rampStep(p / max),
              }}
            />
          </div>
          <span className="w-12 shrink-0 text-right font-numeric text-[11px] text-[var(--text-secondary)]">
            {pct(p, 1)}
          </span>
        </div>
      ))}
      <p className="pt-2 text-[11px] text-[var(--text-tertiary)]">
        Conference seed at the end of the regular season. Seeds 1–6 qualify
        directly; 7–10 enter the play-in.
      </p>
    </div>
  )
}

function rampStep(t: number): string {
  if (t > 0.8) return 'var(--viz-seq-5)'
  if (t > 0.6) return 'var(--viz-seq-4)'
  if (t > 0.4) return 'var(--viz-seq-3)'
  if (t > 0.2) return 'var(--viz-seq-2)'
  return 'var(--viz-seq-1)'
}
