'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { ArrowUpRight, RotateCcw } from 'lucide-react'
import { TeamLogo } from '@/components/primitives/TeamLogo'
import { competitions, includesGame, seasonLabel, upset, type ResultRow } from '@/lib/competitions'
import { gameDate, pct } from '@/lib/format'

type Props = {
  rows: ResultRow[]
  teams: Record<string, { name: string; logo: string | null }>
  year: number
  seasons: number[]
}

const months = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const pageSize = 30

export function ResultsExplorer(props: Props) {
  return <Suspense fallback={<p role="status">Loading results…</p>}><Explorer {...props} /></Suspense>
}

function Explorer({ rows, teams, year, seasons }: Props) {
  const router = useRouter()
  const params = useSearchParams()
  const [limit, setLimit] = useState(pageSize)
  const team = params.get('team') || ''
  const stage = params.get('competition') || ''
  const month = params.get('month') || ''
  const date = params.get('date') || ''
  const style = params.get('show') || ''
  const base = `/seasons/${year}/games`
  function choose(key: string, value: string) {
    const next = new URLSearchParams(params.toString())
    if (value) next.set(key, value)
    else next.delete(key)
    if (key === 'month') next.delete('date')
    if (key === 'date') next.delete('month')
    setLimit(pageSize)
    if (key === 'year') {
      for (const k of ['date', 'month', 'year']) next.delete(k)
      return router.push(`/seasons/${value}/games?${next}`, { scroll: false })
    }
    window.history.pushState(null, '', key ? `${base}?${next}` : base)
  }
  const games = rows.filter(r => (!team || team === r.home || team === r.away)
    && includesGame(stage, r.stage, r.phase) && (!date || r.day === date) && r.day.startsWith(month)
    && (style === 'ot' ? r.ot > 0 : style === 'close' ? Math.abs(r.h - r.a) <= 5 : style === 'upset' ? upset(r) : true))
  const won = (r: ResultRow) => (r.home === team) === (r.h > r.a)
  const wins = games.filter(won).length
  const total = games.reduce((sum, r) => sum + r.h + r.a, 0)
  const options = Object.entries(teams).sort((a,b) => a[1].name.localeCompare(b[1].name))
  return <>
    <section aria-label="Filter results" className="card grid grid-cols-2 gap-3 p-4 lg:grid-cols-4">
      <label className="field">Season<select value={year} onChange={e => choose('year', e.target.value)}>
        {seasons.map(y => <option key={y} value={y}>{seasonLabel(y)}</option>)}
      </select></label>
      <label className="field">Competition<select value={stage} onChange={e => choose('competition', e.target.value)}>
        <option value="">All competitions</option>
        {Object.entries(competitions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field">Team<select value={team} onChange={e => choose('team', e.target.value)}>
        <option value="">All teams</option>
        {team && !teams[team] && <option value={team}>{team} · unavailable</option>}
        {options.map(([key, t]) => <option key={key} value={key}>{t.name}</option>)}
      </select></label>
      <label className="field">Month<select value={month} onChange={e => choose('month', e.target.value)}>
        <option value="">All months</option>
        {[...new Set(rows.map(r => r.day.slice(0, 7)))].map(m => <option key={m} value={m}>{months.format(new Date(m + '-01'))}</option>)}
      </select></label>
      <div className="col-span-full flex flex-wrap items-center gap-2">
        {([['close','Within 5 points'],['ot','Overtime'],['upset','Upsets']] as const).map(([key, name]) =>
          <button key={key} className="action" aria-pressed={style === key} onClick={() => choose('show', style === key ? '' : key)}>{name}</button>)}
        {date && <button className="action" onClick={() => choose('date','')}>{date} ×</button>}
        <button className="action ml-auto" onClick={() => choose('','')}><RotateCcw size={14}/> Reset</button>
      </div>
    </section>
    <p className="subtle mt-3">Published picks use the latest saved forecast within 72 hours of tip-off. Original picks use the first saved call. Backtests are historical estimates. Upsets are wins below a 35% chance.</p>
    <div aria-live="polite" className="my-5 flex flex-wrap items-baseline gap-x-5 gap-y-1">
      <h2 className="text-xl">{games.length.toLocaleString()} {games.length === 1 ? 'final' : 'finals'}</h2>
      {games.length > 0 && <span className="subtle">{team && `${team} · ${wins}–${games.length - wins} in this view · `}{(total/games.length).toFixed(1)} points per game combined</span>}
    </div>
    {team && games.length > 0 && <div className="card mb-5 p-4">
      <p className="eyebrow">Last {Math.min(games.length, 20)} in this view · oldest first</p>
      <div className="mt-3 flex flex-wrap gap-1">{games.slice(0,20).reverse().map(r =>
        <Link key={r.id} prefetch={false} href={`/games/${r.id}`} title={`${r.day} · ${r.away} ${r.a}–${r.h} ${r.home}`}
          aria-label={`${r.day}, ${won(r) ? 'win' : 'loss'} against ${r.home === team ? r.away : r.home}`}
          className={`grid size-9 place-content-center rounded text-sm font-bold ${won(r) ? 'bg-[var(--accent-primary-soft)] text-black' : 'bg-[var(--muted-bg)]'}`}>{won(r) ? 'W' : 'L'}</Link>)}</div>
    </div>}
    {!games.length && <div className="card p-6"><h3>No results in this view</h3>
      <p className="subtle my-3">This combination has no recorded games for {seasonLabel(year)}.</p>
      <button className="action" onClick={() => choose('','')}>Show the whole season</button></div>}
    {games.length > 0 && <div className="card divide-y divide-[var(--border-color)] overflow-hidden">
      {games.slice(0, limit).map(r => {
        const picked = r.p === undefined || r.p === 0.5 ? null : r.p > .5 ? r.home : r.away
        const correct = picked === (r.h > r.a ? r.home : r.away)
        return <Link key={r.id} href={`/games/${r.id}`} prefetch={false} className="result-row">
          <span className="subtle min-w-0">{gameDate(r.day+'T12:00:00Z')}<span className="block truncate text-[var(--text-secondary)]">{r.phase || competitions[r.stage]}{r.ot ? ' · OT' : ''}</span></span>
          <span className="flex items-center justify-center gap-2 text-sm font-bold">
            <span className="w-12 truncate text-right">{r.away}</span><TeamLogo abbreviation={r.away} logo={teams[r.away]?.logo} size={28}/>
            <span className="scoreline"><b data-winner={r.a > r.h}>{r.a}</b> – <b data-winner={r.h > r.a}>{r.h}</b></span>
            <TeamLogo abbreviation={r.home} logo={teams[r.home]?.logo} size={28}/><span className="w-12 truncate">{r.home}</span>
          </span>
          <span className="subtle text-right">{r.source ?? 'Result only'}
            {r.p !== undefined && <span className="block font-medium text-[var(--text-primary)]">{picked ? `${picked} ${pct(Math.max(r.p, 1-r.p))}` : 'Even'}
              {picked && <span className={correct ? 'text-[var(--accent-primary-soft)]' : 'text-[var(--accent-warn-soft)]'}>{correct ? ' · Hit' : ' · Miss'}</span>}</span>}
          </span><ArrowUpRight size={16} className="hidden lg:block" />
        </Link>
      })}
    </div>}
    {limit < games.length && <button className="action mt-4 w-full" onClick={() => setLimit(limit + pageSize)}>Show {Math.min(pageSize, games.length - limit)} more games</button>}
  </>
}
