'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense, useState } from 'react'
import { ChevronRight, Trophy } from 'lucide-react'
import { TeamLogo } from '@/components/primitives/TeamLogo'
import { gameDate, pct } from '@/lib/format'
import type { TeamProjection } from '@/lib/artifacts'
import type { PlayoffPoint } from '@/lib/history'

export interface RaceTeam extends TeamProjection {
  code: string
  logo?: string | null
  next: { id: string; label: string; date: string; probability: number }[]
}
type Props = { year: number; teams: RaceTeam[]; points: PlayoffPoint[] }

function odds(value: number) {
  if (value > 0 && value < .001) return '<0.1%'
  if (value < 1 && value > .999) return '>99.9%'
  return pct(value)
}

export function PlayoffRace(props: Props) {
  return <Suspense fallback={<p role="status">Loading playoff odds…</p>}><Race {...props} /></Suspense>
}

function Race({ teams, year, points }: Props) {
  const params = useSearchParams()
  if (!teams.length) return null
  const conferences = [...new Set(teams.map(t => t.conference))].sort()
  const ranked = (conference: string) => teams.filter(t => t.conference === conference)
    .sort((a, b) => b.p_playoffs - a.p_playoffs || b.wins - a.wins)
  const selected = teams.find(t => t.code === params.get('team')) ?? ranked(conferences[0])[7] ?? teams[0]
  const table = ranked(selected.conference)
  const choose = (team: RaceTeam) => {
    const url = new URL(window.location.href)
    url.searchParams.set('team', team.code)
    window.history.pushState(null, '', url)
  }
  return <>
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {conferences.map(c => <button key={c} className="action" aria-pressed={selected.conference === c}
        onClick={() => choose(ranked(c)[7] ?? ranked(c)[0])}>{c.split(' ')[0]}<span className="hidden sm:inline"> Conference</span></button>)}
      <Link href="/bracket" className="action ml-auto">Bracket <ChevronRight size={14}/></Link>
    </div>
    <a className="action mb-3 xl:hidden" href="#team-path">{selected.code} odds &amp; simulator ↓</a>
    <div className="mb-6 grid items-start gap-4 xl:grid-cols-[1fr_1.14fr]">
      <section className="card min-w-0 overflow-hidden">
        <div className="race-row eyebrow"><span>#</span><span>Playoff odds</span><span>W–L</span><span>In</span></div>
        {table.map((t, i) => <div key={t.code}>
          {i === 8 && <p className="cut-line">Outside the projected eight</p>}
          <button className="race-row" aria-pressed={selected.code === t.code}
            onClick={() => {
              choose(t)
              if (window.matchMedia('(max-width: 1279px)').matches) document.getElementById('team-path')?.scrollIntoView({ block: 'start' })
            }}>
            <span className="subtle">{i+1}</span>
            <span className="flex min-w-0 items-center gap-2">
              <TeamLogo size={26} logo={t.logo} abbreviation={t.code}/>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate">{t.name}</span>
                <span className="meter mt-1"><span style={{width: `${100*t.p_playoffs}%`}}/></span>
              </span>
            </span>
            <span className="subtle">{t.current_wins}–{t.current_losses}</span>
            <strong className="tabular-nums">{odds(t.p_playoffs)}</strong>
          </button>
        </div>)}
        <p className="subtle p-4">The eight likeliest qualifiers in this conference include play-in winners. Rank reflects qualification odds. Actual seeding depends on results and tiebreakers.</p>
      </section>
      <section id="team-path" className="min-w-0 scroll-mt-20">
        <label className="field mb-3 xl:hidden">Follow a team
          <select value={selected.code} onChange={e => choose(teams.find(t => t.code === e.target.value)!)}>
            {teams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>
        <TeamPath key={selected.code} year={year} team={selected} points={points}/>
      </section>
    </div>
  </>
}

function TeamPath({ team: t, year, points }: { team: RaceTeam; year: number; points: PlayoffPoint[] }) {
  const direct = Math.min(1, Object.entries(t.seed_distribution).reduce((sum,[seed,p]) => +seed <= 6 ? sum+p : sum, 0))
  const rounds: [string, number][] = [['First round', t.p_playoffs], ['Conference semifinals', t.p_conf_semis],
    ['Conference finals', t.p_conf_finals], ['NBA Finals', t.p_conference_title], ['Champions', t.p_championship]]
  const data = points.filter(p => Number.isFinite(p.probabilities[t.code]))
  return <div className="grid gap-4">
    <div className="card p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <TeamLogo logo={t.logo} abbreviation={t.code} size={44}/>
        <div className="min-w-0" aria-live="polite"><h2 className="text-xl"><Link href={`/teams/${t.code}`}>{t.name} ↗</Link></h2>
          <p className="subtle">{t.current_wins}–{t.current_losses} · {t.games_left} games left</p></div>
        <div className="ml-auto text-right"><strong className="display text-3xl">{odds(t.p_playoffs)}</strong><p className="eyebrow">Playoffs</p></div>
      </div>
      {data.length > 1 && <OddsHistory code={t.code} data={data}/>}
      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--border-color)] pt-4">
        {[[t.wins.toFixed(1),'Projected wins'],[odds(direct),'Top six'],[odds(t.p_play_in),'Play-in']].map(([value,label]) =>
          <div key={label}><b className="text-lg">{value}</b><div className="subtle">{label}</div></div>)}
      </div>
    </div>
    <WinTarget team={t} />
    <div className="card p-4 sm:p-5">
      <h3 className="mb-4 flex items-center gap-2 text-lg"><Trophy size={18}/> Path to the title</h3>
      {rounds.map(([name, p]) => <div key={name} className="mb-2 grid grid-cols-[minmax(104px,1.2fr)_1fr_4rem] items-center gap-2 text-xs">
        <span>{name}</span><span className="meter"><span style={{width: `${100*p}%`}}/></span><b className="text-right tabular-nums">{odds(p)}</b>
      </div>)}
      {t.next.length > 0 && <p className="eyebrow mb-1 mt-5">Next games · {t.code} win chance</p>}
      {t.next.map(g => <Link key={g.id} className="flex min-h-11 items-center gap-3 border-b border-[var(--border-color)] text-sm hover:underline" prefetch={false} href={`/games/${g.id}`}>
        <span className="subtle">{gameDate(g.date)}</span>{g.label}<span className="ml-auto">{odds(g.probability)}</span><ChevronRight size={14}/></Link>)}
      <Link className="action mt-4" href={`/seasons/${year}/games?team=${t.code}`}>{t.code} results →</Link>
    </div>
  </div>
}

function WinTarget({team}: {team: RaceTeam}) {
  const bins = team.qualification_by_wins ?? {}
  const targets = Object.keys(bins).map(Number).filter(w => bins[w][0] >= 50).sort((a,b) => a-b)
  const [wins, setWins] = useState(() => targets.reduce((best,w) => Math.abs(team.wins-w) < Math.abs(team.wins-best) ? w : best, targets[0]))
  if (targets.length < 2) return null
  const [total, made] = bins[wins]
  return <section className="card p-4 sm:p-5">
    <p className="eyebrow">What if · season simulator</p>
    <div className="mt-2 flex items-center justify-between gap-3" aria-live="polite">
      <h3 className="text-lg">If {team.code} finishes with {wins} wins</h3>
      <strong className="display text-3xl text-[var(--accent-primary-soft)]">{odds(made/total)}</strong>
    </div>
    <input type="range" aria-label="Final wins" aria-valuetext={`${wins} wins`} min={0} max={targets.length-1} value={targets.indexOf(wins)}
      onChange={e => setWins(targets[+e.target.value])} className="w-full"/>
    <p className="subtle">{made.toLocaleString()} of {total.toLocaleString()} simulations with {wins} wins reached the playoffs. Only totals with at least 50 simulations are shown.</p>
  </section>
}

export function ArchivedOdds({ points, teams }: { points: PlayoffPoint[]; teams: {code: string; name: string}[] }) {
  const [code, setCode] = useState(teams[0]?.code)
  const data = points.filter(p => Number.isFinite(p.probabilities[code]))
  if (!teams.length) return null
  return <section className="card mb-6 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl">Published playoff odds</h2>
      <label className="field">
        <span className="sr-only">Playoff odds team</span>
        <select value={code} onChange={e => setCode(e.target.value)}>
          {teams.map(team => <option key={team.code} value={team.code}>{team.name}</option>)}
        </select>
      </label>
    </div>
    {data.length > 1 ? <OddsHistory key={code} data={data} code={code}/> : <p>No saved history for this team.</p>}
  </section>
}

export function OddsHistory({ data, code }: { data: PlayoffPoint[]; code: string }) {
  const [cursor, setCursor] = useState(data.length-1)
  const point = data[cursor]
  const p = point.probabilities[code]
  const change = (p - data[0].probabilities[code]) * 100
  const start = Date.parse(data[0].date)
  const duration = Date.parse(data.at(-1)!.date) - start
  const x = (i: number) => ((Date.parse(data[i].date) - start) / duration)*400
  const y = (d: PlayoffPoint) => 108 - d.probabilities[code]*100
  const line = data.map((d,i) => `${x(i)},${y(d)}`).join(' ')
  const label = `${gameDate(point.generated_at)} · ${odds(p)}`
  return <div className="mt-5">
    <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
      <strong aria-live="polite">{label}</strong><span className="subtle">{change > 0 ? '+' : ''}{change.toFixed(1)} pts since {data[0].date.slice(5).replace('-', '/')}</span>
    </div>
    <div className="relative mt-2">
      <svg viewBox="0 0 400 116" className="h-28 w-full" preserveAspectRatio="none" aria-label={`Playoff odds over ${data.length} published updates`} role="img">
        {[8,58,108].map(h => <path key={h} d={`M0 ${h} H400`} stroke="var(--border-hover)" strokeDasharray="4 4"/>)}
        <polygon points={`0,108 ${line} 400,108`} fill="var(--accent-primary)" opacity=".15"/>
        <polyline points={line} stroke="var(--accent-primary-soft)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" fill="none"/>
        <path d={`M${x(cursor)} 0 V116`} stroke="var(--accent-info)"/>
        <circle cx={x(cursor)} cy={y(point)} r={4} fill="var(--text-primary)"/>
      </svg>
      <input className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" type="range" min={0} max={duration/86400000} value={(Date.parse(point.date)-start)/86400000}
        aria-label="Playoff forecast date" aria-valuetext={label} onChange={e => {
          const target = start + +e.target.value*86400000
          const next = data.findIndex(d => Date.parse(d.date) >= target)
          setCursor(next === cursor && target < Date.parse(point.date) ? Math.max(0, cursor-1) : next)
        }}/>
    </div>
    <div className="subtle flex justify-between gap-1"><span>{gameDate(data[0].generated_at)}</span><span>Drag to explore</span><span>{gameDate(data.at(-1)!.generated_at)}</span></div>
  </div>
}
