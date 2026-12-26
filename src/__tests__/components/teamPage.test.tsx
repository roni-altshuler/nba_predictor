import { render, screen, within } from '@testing-library/react'
import TeamPage from '@/app/(app)/teams/[abbr]/page'

jest.mock('next/navigation', () => ({
  useRouter: () => ({ back: jest.fn() }), useSearchParams: () => new URLSearchParams(),
}))
jest.mock('@/lib/artifacts', () => ({
  getPowerRatings: () => ({
    season: 2027,
    teams: [{ team_id: 27, abbreviation: 'SA', name: 'San Antonio Spurs', rank: 1, elo: 1600 }],
  }),
  // A stale projection and schedule must not be attached to a newer outlook.
  getSeasonProjections: () => ({
    season: 2026,
    teams: [{ team_id: 27, name: 'San Antonio Spurs', wins: 50, losses: 32, seed_distribution: {} }],
  }),
  getGameForecasts: () => ({ season: 2026, games: [], generated_at: '2026-04-01T12:00:00Z' }),
}))
jest.mock('@/lib/history', () => ({
  ...jest.requireActual('@/lib/history'),
  getRatingHistory: () => null,
  getSeason: (season: number) => mockSeasons.get(season) ?? null,
}))

// Small synthetic archives. The ESPN number is deliberately different from the team key.
function result(id: string, season: number, date: string) {
  return {
    id, season, date, home_id: 27, home: 'SA', away_id: 2, away: 'BOS',
    home_score: 105, away_score: 102, venue: 'Frost Bank Center' as string | null,
  }
}

function archive(season: number, games: ReturnType<typeof result>[]) {
  const current = season === 2027
  return {
    season, champion: current ? null : 'NY', games,
    standings: [{
      team_id: 27, espn_id: '24', abbreviation: 'SA', conference_rank: 1,
      wins: current ? 26 : 62, losses: current ? 6 : 20, played: current ? 32 : 82,
      home_wins: current ? 12 : 33, home_losses: current ? 4 : 8,
      away_wins: current ? 14 : 29, away_losses: current ? 2 : 12,
      point_diff: current ? 317 : 681,
    }],
  }
}

const mockSeasons = new Map<number, ReturnType<typeof archive>>()
const show = async () => render(await TeamPage({ params: Promise.resolve({ abbr: 'sa' }) }))
const cards = () => within(screen.getByRole('region', { name: 'Explore players' }))
  .getAllByRole('link', { name: /Player box score/ }).filter(a => a.querySelector('time'))

beforeEach(() => {
  mockSeasons.clear()
  mockSeasons.set(2026, archive(2026, [result('100', 2026, '2026-06-15T00:00:00Z')]))
})

test('separates regular-season records and shows the three latest team games with Eastern dates', async () => {
  mockSeasons.set(2027, archive(2027, [
    result('101', 2027, '2026-12-01T23:00:00Z'),
    result('103', 2027, '2027-01-01T01:00:00Z'),
    { ...result('102', 2027, '2026-12-30T01:00:00Z'), venue: null },
    { ...result('104', 2027, '2027-01-03T01:00:00Z'), home_id: 24 },
    result('105', 2026, '2027-01-04T01:00:00Z'),
  ]))
  await show()
  const current = screen.getByRole('region', { name: /Current season · 2026–27/ })
  const previous = screen.getByRole('region', { name: /Last season · 2025–26/ })
  expect(current).toHaveTextContent('26–6')
  expect(current).toHaveTextContent('Point differential per game+9.9')
  expect(previous).toHaveTextContent('62–20')
  expect(previous).toHaveTextContent('Point differential per game+8.3')
  expect(screen.queryByText('Net rating')).toBeNull()
  expect(screen.queryByText('50.0–32.0')).toBeNull()
  expect(screen.queryByText(/Apr 1, 2026/)).toBeNull()
  expect(screen.getByRole('link', { name: 'Game results' })).toHaveAttribute('href', '/seasons/2027/games?team=SA')
  const recent = cards()
  expect(recent.map(a => a.getAttribute('href'))).toEqual(['103', '102', '101'].map(id => `/games/${id}#player-box-scores`))
  expect(recent[0]).toHaveTextContent('2026–27 · Final')
  expect(recent[0]).toHaveTextContent('Dec 31, 2026 ET')
  expect(recent[0]).toHaveTextContent('Frost Bank Center')
  expect(recent[1]).toHaveTextContent('Venue unavailable')
})

test('before opening night, the last completed season keeps its own label and results link', async () => {
  await show()
  expect(screen.queryByRole('heading', { name: /Current season/ })).toBeNull()
  expect(screen.getByRole('link', { name: 'Game results · 2025–26' })).toHaveAttribute('href', '/seasons/2026/games?team=SA')
  expect(cards()[0]).toHaveTextContent('2025–26 · Final')
  expect(cards()[0]).toHaveTextContent('Jun 14, 2026 ET')
})

test('a finished ratings season is labeled complete, and an unfinished prior archive is not promoted', async () => {
  mockSeasons.set(2027, { ...archive(2027, [result('108', 2027, '2027-06-15T01:00:00Z')]), champion: 'SA' })
  mockSeasons.get(2026)!.champion = null
  await show()
  expect(screen.getByRole('heading', { name: /Completed season · 2026–27/ })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: /Last season/ })).toBeNull()
  expect(cards()).toHaveLength(1)
})

test('a wrong archive year or another team with the same abbreviation cannot supply records or games', async () => {
  const wrongTeam = archive(2027, [result('106', 2027, '2026-12-25T01:00:00Z')])
  wrongTeam.standings[0].team_id = 24
  mockSeasons.set(2027, wrongTeam)
  mockSeasons.set(2026, archive(2025, [result('107', 2025, '2025-03-15T01:00:00Z')]))
  await show()
  expect(screen.queryByText('Point differential per game')).toBeNull()
  expect(screen.queryByRole('link', { name: /Game results/ })).toBeNull()
  expect(screen.getByText('No completed games are published for this team.')).toBeInTheDocument()
})
