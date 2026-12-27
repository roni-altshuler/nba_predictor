'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { CompactGameCard } from '@/components/forecast/CompactGameCard'
import { useLiveScores } from '@/components/live/LiveScores'
import type { SlateGame } from '@/lib/artifacts'
import type { Publication } from '@/lib/ingestion'
import { easternDay } from '@/lib/courtside'
import { dayLabel } from '@/lib/format'
import { ForecastTiming, useScheduleClock } from './ForecastTiming'

/** Only seven dates carry full cards. Later dates need just their last start. The full
 * season is already available on /games. A clock tick never re-runs the model. */
export function HomeSlate({ days, laterStarts, publication }: {
  laterStarts: number[]
  days: [string, SlateGame[]][]
  publication: Publication
}) {
  const games = useMemo(() => days.flatMap(([, rows]) => rows), [days])
  const tips = useMemo(() => games.map(g => Date.parse(g.date_utc)).concat(laterStarts), [games, laterStarts])
  const now = useScheduleClock(tips, publication)
  // Keep the existing score overlay scoped to one Eastern slate.
  const today = now === null ? days[0]?.[0] : easternDay(new Date(now).toISOString())
  const scoreSlate = days.find(([day]) => day === today)?.[1] ?? []
  const live = useLiveScores(scoreSlate.map(g => ({ id: g.game_id, dateUtc: g.date_utc })))
  const upcoming = (g: SlateGame) => (now === null || Date.parse(g.date_utc) > now)
    && !['in', 'post'].includes(live[g.game_id]?.state)
  const selected = days.find(([, rows]) => rows.some(upcoming))
  const later = now === null ? undefined : laterStarts.find(tip => tip > now)
  const day = selected?.[0] ?? (later ? easternDay(new Date(later).toISOString()) : undefined)
  const rows = selected?.[1].filter(upcoming) ?? []
  const confirmed = scoreSlate.filter(g => {
    const score = live[g.game_id]
    return score && (score.state === 'in' || (score.state === 'post' && score.completed))
  })

  return <>
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <div>
        <p className="eyebrow">{now === null ? 'Published schedule' : 'Upcoming'}</p>
        <h2 id="home-games-title" className="mt-1 text-2xl">{day ? dayLabel(day) : 'No later starts in this preview'}</h2>
      </div>
      <Link href={day ? `/games?date=${day}` : '/games'} prefetch={false}
        className="inline-flex min-h-[44px] items-center text-sm font-semibold text-[var(--accent-info)] underline underline-offset-4">
        {day ? 'Daily slate →' : 'Full schedule →'}
      </Link>
    </div>
    <nav aria-label="Published game dates" className="date-rail mt-2">
      {days.map(([key]) => {
        const date = new Date(`${key}T12:00:00Z`)
        const weekday = date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
        const number = Number(key.slice(-2))
        const monthYear = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
        return <Link key={key} href={`/games?date=${key}`} aria-label={`${weekday} ${number}, ${monthYear}`} prefetch={false}
          aria-current={day === key ? 'date' : undefined}
          className={`inline-flex min-h-[58px] min-w-[62px] flex-col items-center justify-center rounded-sm border px-3 font-numeric text-[11px] ${day === key ? 'border-[var(--accent-brand)] text-[var(--text-primary)]' : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'}`}>
          <span>{weekday}</span>{' '}<span className="numeric mt-1 text-base">{number}</span>
        </Link>
      })}
    </nav>
    <ForecastTiming publication={publication} now={now} />
    {selected ? <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-upcoming={now === null ? undefined : day}>
      {rows.map(game => <CompactGameCard key={game.game_id} game={game} />)}
    </div> : day ? <p className="subtle">Open the daily slate for the next scheduled matchups.</p>
      : <p className="subtle">No later starts in this saved schedule. Browse <Link className="underline" href="/results">results</Link>.</p>}
    {confirmed.length > 0 && <section className="mt-5" aria-label="Confirmed scores">
      <h3 className="eyebrow mb-3">Scoreboard</h3>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {confirmed.map(game => <CompactGameCard key={game.game_id} game={game} live={live[game.game_id]} />)}
      </div>
    </section>}
  </>
}
