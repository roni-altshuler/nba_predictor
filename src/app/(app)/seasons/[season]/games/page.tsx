import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ResultsExplorer } from '@/components/schedule/ResultsExplorer'
import { type Exhibition, getAllStar, getPreseason, getSeason, getSeasonsIndex, teamMetaFromStandings } from '@/lib/history'
import { seasonReviews } from '@/lib/review'
import { easternDay } from '@/lib/courtside'
import { competition, seasonLabel, type ResultRow } from '@/lib/competitions'


export const dynamicParams = false

export function generateStaticParams() {
  const index = getSeasonsIndex()
  return (index?.seasons ?? []).map((s) => ({ season: String(s.season) }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ season: string }>
}) {
  const { season } = await params
  const value = Number(season)
  return { title: `${value - 1}-${String(value).slice(2)} results` }
}

export default async function SeasonGamesPage({
  params,
}: {
  params: Promise<{ season: string }>
}) {
  const { season } = await params
  const file = getSeason(season)
  if (!file) notFound()

  const teams = teamMetaFromStandings(file.standings)
  const review = seasonReviews(file.season)
  const rows: ResultRow[] = file.games.map(g => {
    const { p, source } = review(g)
    return { id: g.id, day: easternDay(g.date), home: g.home, away: g.away, h: g.home_score, a: g.away_score,
      ot: g.ot, stage: competition(g.type, g.phase), phase: g.phase === 'Final' ? '' : g.phase ?? '', p, source }
  })
  const weekend: Exhibition[] = getAllStar()?.seasons.find(s => s.season === file.season)?.events ?? []
  for (const g of [...weekend, ...Object.values(getPreseason()).filter(e => e.season === file.season)]) {
    const stage = g.label === 'Preseason' ? 'preseason' : 'allstar'
    const keys = [g.home, g.away].map(side => {
      const key = side.abbreviation || side.name
      teams[key] ??= { name: side.name, abbreviation: key, logo: side.logo, conference: '' }
      return key
    })
    rows.push({ id: g.id, day: easternDay(g.date), home: keys[0], away: keys[1],
      h: g.home_score, a: g.away_score, ot: g.ot ?? 0,
      stage, phase: stage === 'preseason' ? '' : g.label })
  }
  return <>
    <header className="arena-head">
      <div>
        <p className="eyebrow">NBA · {seasonLabel(file.season)}</p>
        <h1>Game results</h1>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link className="action" href={`/seasons/${file.season}`}>Season overview</Link>
        <Link className="action" href="/games">Upcoming games →</Link>
      </div>
    </header>
    <ResultsExplorer key={season} seasons={getSeasonsIndex()?.seasons.map(s => s.season) ?? [file.season]}
      year={file.season} teams={teams} rows={rows.sort((a, b) => b.day.localeCompare(a.day))} />
  </>
}
