import { providerId } from '@/lib/athleteIdentity'
import type { GameBoxScore, TeamBoxScore } from '@/lib/espn'
import type { ArchiveGame, SeasonFile } from '@/lib/history'

const counts = ['fgm', 'fga', 'fg3m', 'fg3a', 'ftm', 'fta', 'reb', 'ast']

function validCounts(t: Record<string, number>) {
  return counts.every(key => Number.isSafeInteger(t[key]) && t[key] >= 0)
    && t.fg3m <= t.fgm && t.fgm <= t.fga && t.fg3m <= t.fg3a && t.fg3a <= t.fga
    && t.ftm <= t.fta
}

/** The review and stored table must agree on whether the pair can be shown. */
export function storedTeamTotals(game: ArchiveGame) {
  const { box_away: away, box_home: home } = game
  if (!away || !home || counts.some(key => away[key] == null || home[key] == null)) {
    return { status: 'missing' } as const
  }
  if (!validCounts(away) || !validCounts(home)) return { status: 'invalid' } as const
  const points = (t: Record<string, number>) => 2 * t.fgm + t.fg3m + t.ftm
  if (points(away) !== game.away_score || points(home) !== game.home_score) {
    return { status: 'score-mismatch' } as const
  }
  return { status: 'valid', away, home } as const
}

/** Pick one source for the whole table. Player lines can arrive without totals. */
export function resolveTeamTotals(game: ArchiveGame, season: SeasonFile, box: GameBoxScore | null) {
  const stored = storedTeamTotals(game).status === 'valid'
  const fallback = { stored, provider: null, conflict: false }
  if (!box || box.teams.length < 2) return fallback

  const side = (id: number) => {
    const espnId = providerId(season.standings.find(t => t.team_id === id)?.espn_id)
    return box.teams.find(t => t.teamId === espnId)
  }
  const away = side(game.away_id)
  const home = side(game.home_id)
  if (box.gameId !== game.id || game.season !== season.season || box.teams.length !== 2 ||
      !away || !home || away === home) return { ...fallback, conflict: true }

  const labels = away.labels.filter(label => label !== 'MIN' && label !== '+/-'
    && away.totals[label]?.trim() && home.totals[label]?.trim())
  if (!labels.length) return fallback

  // Compare the same team and stat, never ESPN's response order or warehouse IDs.
  const disagrees = (team: TeamBoxScore, saved: Record<string, number> | undefined, points: number) => {
    // A provider-only table still needs defensible makes, attempts and points.
    const shots: Record<string, [number, number]> = {}
    for (const label of ['FG', '3PT', 'FT']) {
      const line = team.totals[label]?.trim()
      if (!line) continue
      if (!/^\d+-\d+$/.test(line)) return true
      const [made, attempted] = line.split('-').map(Number)
      if (!Number.isSafeInteger(made) || !Number.isSafeInteger(attempted) || made > attempted) return true
      shots[label] = [made, attempted]
    }
    const { FG, '3PT': three, FT } = shots
    if (FG && three && (three[0] > FG[0] || three[1] > FG[1])) return true
    if (FG && three && FT && 2 * FG[0] + three[0] + FT[0] !== points) return true
    const expected: Record<string, string> = { PTS: String(points) }
    if (stored && saved) Object.assign(expected, {
      FG: `${saved.fgm}-${saved.fga}`, '3PT': `${saved.fg3m}-${saved.fg3a}`,
      FT: `${saved.ftm}-${saved.fta}`, REB: String(saved.reb), AST: String(saved.ast),
    })
    return Object.entries(expected).some(([key, value]) =>
      team.totals[key]?.trim() && team.totals[key].trim() !== value)
  }
  if (disagrees(away, game.box_away, game.away_score) || disagrees(home, game.box_home, game.home_score)) {
    return { ...fallback, conflict: true }
  }
  if (stored && !['FG', '3PT', 'FT', 'REB', 'AST'].every(label => labels.includes(label))) return fallback
  return { stored, provider: { away, home, labels }, conflict: false }
}
