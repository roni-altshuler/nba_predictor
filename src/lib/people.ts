/** Read-only editorial snapshots. These are separate from pregame data and ESPN athlete IDs. */
import finals from '@/data/people/finals-2026.json'
import knicks from '@/data/people/ny-2027.json'
import spurs from '@/data/people/sa-2027.json'
import names from '@/data/people/people.json'
import { easternDay } from '@/lib/courtside'
import type { ArchiveGame } from '@/lib/history'
import { timestamp } from '@/lib/trackRecord'

const people: Readonly<Record<string, string>> = names
export const personName = (id: string) => Object.hasOwn(people, id) ? people[id] : null

export function rosterFor(season: number, team: { team_id: number; abbreviation: string; name: string }) {
  const roster = [knicks, spurs].find(r => r.season === season && r.teamId === team.team_id
    && r.team === team.abbreviation && r.name === team.name)
  if (!roster || !personName(roster.coach) || !roster.players.length
    || new Set(roster.players.map(p => p.id)).size !== roster.players.length
    || roster.players.some(p => !personName(p.id))) return null
  return roster
}

const teamRefs: Readonly<Record<string, typeof finals.teams.NY>> = finals.teams

// Only this five-game sample has the same starters every game. A rounded
// mean must resolve to an integer and all player points must reconcile.
function seriesScoring(team: string) {
  const { players } = teamRefs[team]
  const count = finals.games.length
  if (count !== 5 || new Set(players.map(p => p.id)).size !== players.length ||
    players.filter(p => p.starts === count).length !== 5) return null
  let starters = 0
  let reserves = 0
  for (const p of players) {
    const points = Math.round(p.ppg * p.games)
    if (!personName(p.id) || !Number.isSafeInteger(p.games) || p.games < 1 || p.games > count ||
      ![0, count].includes(p.starts) || p.starts > p.games || !Number.isSafeInteger(points) ||
      points < 0 || Number((points / p.games).toFixed(1)) !== p.ppg) return null
    if (p.starts === count) starters += points
    else reserves += points
  }
  const total = finals.games.reduce((sum, g) => sum + (g.away === team ? g.awayScore : g.homeScore), 0)
  if (starters + reserves !== total) return null
  return { starters, reserves, players }
}

/** Bind a recap to a completed event, never to team names or the current roster. */
export function finalsFor(game: ArchiveGame) {
  if (game.season !== finals.season || game.series_id !== finals.seriesId || game.type !== 3) return null
  const entry = finals.games.find(row => row.gameId === game.id)
  if (!entry || game.phase !== `NBA Finals - Game ${entry.gameNumber}` ||
    game.away !== entry.away || game.home !== entry.home ||
    game.away_id !== teamRefs[entry.away]?.teamId || game.home_id !== teamRefs[entry.home]?.teamId ||
    !timestamp(game.date) || easternDay(game.date) !== entry.day || game.venue !== entry.venue ||
    game.away_score !== entry.awayScore || game.home_score !== entry.homeScore) return null

  const sides = [
    { team: entry.away, leaders: entry.awayLeaders, coach: teamRefs[entry.away].coach, scoring: seriesScoring(entry.away) },
    { team: entry.home, leaders: entry.homeLeaders, coach: teamRefs[entry.home].coach, scoring: seriesScoring(entry.home) },
  ]
  if (sides.some(side => !personName(side.coach) ||
    side.leaders.points.value * side.leaders.points.ids.length > (side.team === game.away ? game.away_score : game.home_score) ||
    Object.values(side.leaders).some(stat =>
      !Number.isSafeInteger(stat.value) || stat.value < 0 || !stat.ids.length ||
      stat.ids.some(id => !personName(id) || !teamRefs[side.team].players.some(player => player.id === id)) || new Set(stat.ids).size !== stat.ids.length))) return null
  return { gameNumber: entry.gameNumber, sides, source: finals }
}
