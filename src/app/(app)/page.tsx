import Link from 'next/link'
import { Activity, CalendarDays, ChevronRight, Trophy } from 'lucide-react'
import { TeamLogo } from '@/components/primitives/TeamLogo'
import { PublishedRecord } from '@/components/accuracy/PublishedRecord'

import { BarLadder, type BarLadderRow } from '@/components/charts/BarLadder'
import { EvidencePanel } from '@/components/evidence/EvidencePanel'
import { LiveSlate } from '@/components/live/LiveSlate'
import { RecentGames } from '@/components/players/RecentGames'
import { StatTile } from '@/components/primitives/StatTile'
import { TeamExplorer, type ExplorerRow } from '@/components/teams/TeamExplorer'
import {
  getGameForecasts,
  getForecastHistory,
  getLiveRecord,
  getPowerRatings,
  getSeasonProjections,
  groupByDay,
  scheduleGames,
} from '@/lib/artifacts'
import { dayLabel, pct, stamp } from '@/lib/format'
import { getGameContext } from '@/lib/history'
import { buildTrackRecord } from '@/lib/trackRecord'

export const metadata = { title: 'Today' }
export const dynamic = 'force-static'

const sectionLink =
  'font-numeric text-[11px] uppercase tracking-[0.12em] text-[var(--accent-info)]'

export default function HomePage() {
  const forecasts = getGameForecasts()
  const projections = getSeasonProjections()
  const ratings = getPowerRatings()

  const days = forecasts ? groupByDay(scheduleGames(forecasts)) : []
  const nextDay = days[0]
  const liveRecord = getLiveRecord()
  const report = buildTrackRecord(liveRecord, getForecastHistory(), forecasts?.season)
  const preseason = !!forecasts?.season_start && Date.parse(forecasts.generated_at) < Date.parse(forecasts.season_start)

  // Projections carry a team_id but no mark; the ratings artifact carries
  // both. Joined here rather than duplicating the logo URL into a second
  // artifact, which would be one more thing to keep in step.
  const brand = new Map((ratings?.teams ?? []).map((t) => [t.team_id, t]))

  // Title odds: the eight likeliest champions. Bars are a share of the
  // leader so the list has resolution; the number beside each is the claim.
  const contenders = projections
    ? [...projections.teams]
        .sort((a, b) => b.p_championship - a.p_championship)
        .slice(0, 8)
    : []
  const topOdds = contenders[0]?.p_championship || 1
  const oddsRows: BarLadderRow[] = contenders.map((team) => {
    const mark = brand.get(team.team_id)
    return {
      key: String(team.team_id),
      href: mark ? `/teams/${mark.abbreviation}` : undefined,
      logo: mark?.logo,
      abbreviation: mark?.abbreviation,
      name: team.name,
      label: mark?.abbreviation ?? team.name,
      caption: `${team.wins.toFixed(1)} W · ${pct(team.p_playoffs, 0)} playoffs`,
      fill: team.p_championship / topOdds,
      value: pct(team.p_championship),
    }
  })

  // Power ratings: bars span the PUBLISHED best-to-worst of all 30, so the
  // top-eight ladder reads on the same scale as the full table.
  const rated = ratings?.teams ?? []
  const best = rated[0]?.elo ?? 1500
  const worst = rated[rated.length - 1]?.elo ?? 1500
  const span = Math.max(best - worst, 1)
  const ratingRows: BarLadderRow[] = rated.slice(0, 8).map((team) => ({
    key: String(team.team_id),
    href: `/teams/${team.abbreviation}`,
    logo: team.logo,
    abbreviation: team.abbreviation,
    name: team.name,
    label: team.abbreviation,
    caption: team.conference?.replace(' Conference', ''),
    fill: (team.elo - worst) / span,
    value: String(Math.round(team.elo)),
    rank: team.rank,
  }))

  // The explorer: every franchise, captioned with its projected record when
  // the projection exists and its rating otherwise. The heading says which.
  const projectionById = new Map((projections?.teams ?? []).map((t) => [t.team_id, t]))
  const explorer: ExplorerRow[] = rated.map((team) => {
    const projection = projectionById.get(team.team_id)
    return {
      team,
      caption: projection
        ? `${projection.wins.toFixed(0)}–${projection.losses.toFixed(0)}`
        : String(Math.round(team.elo)),
    }
  })

  return (
    <div>
      <header className="home-banner">
        <svg viewBox="0 0 460 260" className="court" aria-hidden="true">
          <g fill="none" stroke="currentColor" strokeWidth="2.5">
            <rect x="5" y="5" width="450" height="250" rx="2"/>
            <path d="M230 5V255 M5 22H58A119 119 0 0 1 58 238H5 M455 22H402A119 119 0 0 0 402 238H455"/>
            <circle cx="230" cy="130" r="30"/><circle cx="230" cy="130" r="9"/>
            {[0,1].map(i => <g key={i} transform={i ? 'translate(460 260) rotate(180)' : undefined}>
              <path d="M5 90H97V170H5 M25 115V145 M31 108A22 22 0 0 1 31 152"/>
              <circle cx="97" cy="130" r="30"/><circle cx="32" cy="130" r="6"/>
            </g>)}
          </g>
        </svg>
        <div className="relative">
          <p className="eyebrow">{forecasts ? `NBA · ${forecasts.season - 1}–${String(forecasts.season).slice(2)}` : 'Hardwood'}</p>
          <h1>Game center</h1>
          <nav aria-label="Explore Hardwood" className="mt-3 flex gap-4">
            {[[nextDay ? '#home-games' : '/games', 'Games'], [explorer.length ? '#home-teams' : '/season', 'Teams'], ['#home-players', 'Players']].map(([href, label]) => <Link key={href} href={href} prefetch={false} className="inline-flex min-h-10 items-center gap-1 text-sm font-medium hover:underline">{label}<ChevronRight size={14}/></Link>)}
          </nav>
        </div>
        <Link href="/accuracy#published-record" className="record-link">
          <span className="eyebrow flex items-center gap-2"><Activity size={16}/> Model record</span>
          {report.accuracy !== null ? <><b className="display text-4xl">{report.accuracy.toFixed(1)}% correct</b>
            <span className="subtle">{report.correct} of {report.settled.length} first picks · View record ↗</span></> : <b>Explore model performance →</b>}
        </Link>
      </header>
      <nav aria-label="Game center views" className="game-tabs">
        <Link href="/games"><CalendarDays size={17}/>Forecasts</Link>
        <Link href="/results">Results</Link>
        <Link href="/playoffs"><Trophy size={16}/>Playoffs</Link>
      </nav>

      {nextDay ? <section id="home-games" aria-labelledby="home-games-title" className="mb-6 scroll-mt-20">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="home-games-title" className="text-2xl">{dayLabel(nextDay[0])}</h2>
          <Link href={`/games?date=${nextDay[0]}`} className={`${sectionLink} inline-flex min-h-[44px] items-center underline underline-offset-4`}>Daily slate →</Link>
        </div>
        <nav aria-label="Published game dates" className="date-rail mb-4">
          {days.slice(0, 7).map(([day]) => {
            const date = new Date(`${day}T12:00:00Z`)
            const weekday = date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
            const number = Number(day.slice(-2))
            const monthYear = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
            return <Link key={day} href={`/games?date=${day}`} aria-label={`${weekday} ${number}, ${monthYear}`} prefetch={false} className={`inline-flex min-h-[58px] min-w-[62px] flex-col items-center justify-center rounded-sm border px-3 font-numeric text-[11px] ${day === nextDay[0] ? 'border-[var(--accent-brand)] text-[var(--text-primary)]' : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'}`}><span>{weekday}</span>{' '}<span className="numeric mt-1 text-base">{number}</span></Link>
          })}
        </nav>
        <LiveSlate games={nextDay[1]} compact />
        <details className="mt-2 border-t border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
          <summary className="min-h-[44px] cursor-pointer py-3 font-numeric">Forecast timing &amp; coverage</summary>
        {forecasts ? <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
          {forecasts.season - 1}–{String(forecasts.season).slice(2)} NBA season{preseason ? ' · preseason publication' : ''}.
          {' '}Preseason exhibition forecasts are unavailable here.
          {liveRecord?.season === forecasts.season && liveRecord.n === 0 ? ' No settled regular-season forecasts yet.' : ''}
        </p> : null}
          <p className="pb-2 leading-relaxed">Generated {stamp(forecasts!.generated_at)} · results used through {stamp(forecasts!.trained_through ?? undefined)}.
            {' '}Confirmed live and final scores come from the score feed. <Link href="/accuracy" className="text-[var(--accent-info)] underline underline-offset-4">Model record</Link>.</p>
        </details>
      </section> : <EmptyState />}

      {projections && projections.games_played + projections.games_remaining > 0 && <section className="mb-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-2xl">Playoff bubble</h2>
          <Link href="/playoffs" className={sectionLink}>All teams →</Link>
        </div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {['Eastern Conference','Western Conference'].map(conf => <div key={conf} className="card p-4">
            <div className="eyebrow mb-2 flex flex-wrap justify-between gap-x-2"><span>{conf}</span><span>Make playoffs</span></div>
            {projections.teams.filter(t => t.conference === conf).sort((a,b) => b.p_playoffs-a.p_playoffs || b.wins-a.wins).slice(6,10).map((t,i) => {
              const mark = brand.get(t.team_id)
              if (!mark) return null
              return <Link key={t.team_id} className={`flex min-h-12 items-center gap-3 text-sm hover:underline ${i === 2 ? 'border-t border-dashed border-[var(--accent-warn)]' : ''}`} href={`/playoffs?team=${mark.abbreviation}`}>
                <span className="subtle w-4">{i+7}</span><TeamLogo size={25} logo={mark.logo} abbreviation={mark.abbreviation}/>
                <span className="min-w-0 flex-1 truncate">{t.name}</span>
                <span className="meter hidden w-1/5 sm:block"><span style={{width: `${100*t.p_playoffs}%`}}/></span>
                <b className="w-14 text-right tabular-nums">{pct(t.p_playoffs)}</b>
              </Link>
            })}
          </div>)}
        </div>
        <p className="subtle mt-2">Teams nearest the projected eight in each conference, ranked by playoff probability.</p>
      </section>}
      <RecentGames context={getGameContext()} teams={rated} season={ratings?.season} />

      {explorer.length ? (
        <section id="home-teams" className="mb-8 scroll-mt-20">
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-sm">Teams</h2>
            <span className="font-numeric text-[11px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">
              {projections ? 'projected record' : 'elo'}
            </span>
          </div>
          <TeamExplorer rows={explorer} />
        </section>
      ) : null}

      <PublishedRecord report={report} compact />
      <details id="home-season-outlook" className="border-t border-[var(--border-color)]">
        <summary className="min-h-[44px] cursor-pointer py-3 font-numeric text-sm text-[var(--text-secondary)]">Season outlook &amp; model evidence</summary>
        <div className="pt-3">
          {forecasts ? <section className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatTile label="Season" className="card p-3" valueClassName="mt-1 text-lg">
              {String(forecasts.season)}
            </StatTile>
            <StatTile label="Games forecast" className="card p-3" valueClassName="mt-1 text-lg">
              {forecasts.n_games.toLocaleString()}
            </StatTile>
            <StatTile label="With a line" className="card p-3" valueClassName="mt-1 text-lg">
              {forecasts.n_priced.toLocaleString()}
            </StatTile>
            <StatTile label="Flagged as value" className="card p-3" valueClassName="mt-1 text-lg">
              {forecasts.n_flagged.toLocaleString()}
            </StatTile>
          </section> : null}
          {oddsRows.length ? (
            <section className="mb-8">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-sm">Title odds</h2>
                <Link href="/season" className={sectionLink}>
                  Full projection
                </Link>
              </div>
              <BarLadder rows={oddsRows} ariaLabel="Championship odds, top eight" />
            </section>
          ) : null}

          {ratingRows.length ? (
            <section className="mb-8">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-sm">Power ratings</h2>
                <Link href="/ratings" className={sectionLink}>
                  All 30
                </Link>
              </div>
              <BarLadder rows={ratingRows} ariaLabel="Power ratings, top eight" />
            </section>
          ) : null}

          <EvidencePanel measured={projections?.measured} />
        </div>
      </details>
    </div>
  )
}

function EmptyState() {
  return <section id="home-games" className="card mb-6 scroll-mt-20 p-4" aria-labelledby="home-unavailable">
    <h2 id="home-unavailable" className="text-sm">Published schedule unavailable</h2>
    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">No games are available in this publication. This does not mean a zero win chance or a completed game.</p>
    <div className="mt-3 flex flex-wrap gap-4 text-xs text-[var(--accent-info)]">
      <Link href="/games" className="inline-flex min-h-[44px] items-center underline underline-offset-4">Browse daily slates →</Link>
      <Link href="/seasons" className="inline-flex min-h-[44px] items-center underline underline-offset-4">Completed seasons →</Link>
    </div>
  </section>
}
