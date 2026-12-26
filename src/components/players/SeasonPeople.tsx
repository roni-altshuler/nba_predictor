import Link from 'next/link'

import { seasonLabel } from '@/lib/competitions'
import type { ArchiveGame } from '@/lib/history'
import { finalsFor, personName, rosterFor } from '@/lib/people'

function Source({ data }: { data: { source: string; credit: string; license: string; checked: string } }) {
  return <p className="subtle mt-3">
    Adapted from <a href={data.source}>{data.credit}</a> · <a href={data.license}>CC BY-SA 4.0</a>
    {' · '}Checked <time dateTime={data.checked}>{data.checked}</time>
  </p>
}

export function RosterSnapshot({ season, team }: {
  season: number
  team: { team_id: number; abbreviation: string; name: string }
}) {
  const roster = rosterFor(season, team)
  if (!roster) return <p className="subtle mb-3">No dated roster or head coach is available for {team.name} in {seasonLabel(season)}.</p>
  return <section className="card mb-4 p-4" aria-labelledby="roster-heading">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 id="roster-heading" className="text-lg">{seasonLabel(season)} roster</h3>
      <p className="subtle">Source updated <time dateTime={roster.asOf}>{roster.asOf}</time></p>
    </div>
    <p className="mt-2 text-sm">Head coach · <strong>{personName(roster.coach)}</strong></p>
    <details className="mt-2">
      <summary className="min-h-[44px] cursor-pointer py-3 text-sm text-[var(--accent-info)]">
        {roster.players.length} listed players
      </summary>
      <ul className="grid gap-x-6 md:grid-cols-2">
        {roster.players.map(p => <li key={p.id} className="flex items-baseline gap-3 border-t border-[var(--border-color)] py-2 text-sm">
          <span className="w-8 shrink-0 font-numeric text-[var(--text-tertiary)]">#{p.number}</span>
          <span className="min-w-0 break-words">{personName(p.id)}
            {p.twoWay && <span className="subtle"> · Two-way</span>}
          </span>
          <span className="ml-auto shrink-0 font-numeric text-xs">{p.position}</span>
        </li>)}
      </ul>
      <p className="subtle mt-3">G · Guard / F · Forward / C · Center</p>
    </details>
    <p className="subtle">This dated list includes two-way players. It cannot confirm a lineup, injuries or availability for a particular game.</p>
    <Source data={roster} />
  </section>
}

export function FinalsLeaders({ game, games }: { game: ArchiveGame; games: ArchiveGame[] }) {
  const recap = finalsFor(game)
  if (!recap) return null
  const series = games.flatMap(g => {
    const match = finalsFor(g)
    return match ? [{ id: g.id, number: match.gameNumber }] : []
  }).sort((a, b) => a.number - b.number)

  return <section aria-labelledby="finals-heading" className="card mb-4 p-4">
    <p className="eyebrow">{seasonLabel(game.season)} · NBA Finals · Game {recap.gameNumber}</p>
    <h2 id="finals-heading" className="mt-2 text-xl">Game leaders</h2>
    <p className="subtle mt-1">
      <time dateTime={game.date}>{new Date(game.date).toLocaleDateString('en-US', {
        month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York',
      })}</time> · {game.venue} · {game.away} {game.away_score} – {game.home_score} {game.home}
    </p>
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      {recap.sides.map(side => <div key={side.team}>
        <h3 className="text-base">{side.team} · Coach {personName(side.coach)}</h3>
        <dl className="mt-2">
          {(['points', 'rebounds', 'assists'] as const).map(stat => {
            const { ids, value } = side.leaders[stat]
            return <div key={stat} className="flex items-baseline justify-between gap-3 border-t border-[var(--border-color)] py-2 text-sm">
              <dt className="text-[var(--text-tertiary)]">{stat[0].toUpperCase() + stat.slice(1)}</dt>
              <dd className="text-right">{ids.map(personName).join(' & ')}{' '}
                <strong className="numeric">{value}{ids.length > 1 && ' each'}</strong>
                {stat === 'points' && <span className="subtle block">{' '}
                  {(100 * value / (side.team === game.home ? game.home_score : game.away_score)).toFixed(1)}% of team points{ids.length > 1 && ' each'}
                </span>}
              </dd>
            </div>
          })}
        </dl>
      </div>)}
    </div>
    {series.length === 5 && recap.sides.every(side => side.scoring) && (
      <details className="mt-3 border-t border-[var(--border-color)]">
        <summary className="min-h-[44px] cursor-pointer py-3 text-sm text-[var(--accent-info)]">
          Full series · starters and bench scoring
        </summary>
        <p className="subtle mb-3 mt-2">All five games through June 13, 2026. Each team started the same five players throughout. These are individual points by role. The archive cannot show which players shared the floor.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {recap.sides.map(({ team, scoring }) => scoring && <div key={team} className="min-w-0">
            <h3 className="text-base">{team} · {scoring.starters} starter points · {scoring.reserves} bench points</h3>
            <p className="subtle mb-2">Games played (GP), games started (GS) and points per appearance (PPG).</p>
            <table aria-label={`${team} full Finals series`}>
              <thead><tr>
                <th scope="col">Player</th>
                <th scope="col" className="text-right" aria-label="Games played">GP</th>
                <th scope="col" className="text-right" aria-label="Games started">GS</th>
                <th scope="col" className="text-right">PPG</th>
              </tr></thead>
              <tbody>{scoring.players.map(player => <tr key={player.id}>
                <th scope="row" className="normal-case tracking-normal text-[var(--text-primary)]">{personName(player.id)}</th>
                <td className="numeric text-right">{player.games}</td>
                <td className="numeric text-right">{player.starts}</td>
                <td className="numeric text-right">{player.ppg.toFixed(1)}</td>
              </tr>)}</tbody>
            </table>
          </div>)}
        </div>
      </details>
    )}
    <nav className="mt-3 flex flex-wrap gap-2" aria-label="Finals games">
      {series.map(item => item.id === game.id
        ? <span key={item.id} className="action" aria-current="page">Game {item.number} · current</span>
        : <Link key={item.id} className="action" prefetch={false} href={`/games/${item.id}#player-box-scores`}>Game {item.number}</Link>)}
    </nav>
    <p className="subtle mt-3">Full-game leaders. The archive has no verified possessions, substitutions or game-time injury reports for this series.</p>
    <Source data={recap.source} />
  </section>
}
