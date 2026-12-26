import { fireEvent, render, screen, within } from '@testing-library/react'
import GamePage from '@/app/(app)/games/[id]/page'
import { QuarterFlow } from '@/components/charts/QuarterFlow'
import { RosterSnapshot } from '@/components/players/SeasonPeople'
import { getArchivedGame } from '@/lib/history'
import { finalsFor, personName, rosterFor } from '@/lib/people'

jest.mock('next/navigation', () => ({ useRouter: () => ({ back: jest.fn() }), useSearchParams: () => new URLSearchParams() }))
jest.mock('@/lib/espn', () => ({ getEspnBoxScore: async () => null, getEspnWinProbability: async () => null }))

const ny = { team_id: 20, abbreviation: 'NY', name: 'New York Knicks' }
const sa = { team_id: 27, abbreviation: 'SA', name: 'San Antonio Spurs' }
const archived = (id: string) => getArchivedGame(id)!.game
const openGame = async (id: string) => render(await GamePage({ params: Promise.resolve({ id }) }))

test.each([
  [ny, '2026-12-23', 'Mike Brown', '1393038758'],
  [sa, '2026-12-20', 'Mitch Johnson', '1392571248'],
] as const)('browses a credited snapshot for %s', (team, date, coach, revision) => {
  const { container } = render(<RosterSnapshot season={2027} team={team} />)
  expect(screen.getByText(date)).toBeInTheDocument()
  expect(screen.getByText(coach)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Wikipedia contributors' })).toHaveAttribute('href', expect.stringContaining('oldid=' + revision))
  expect(screen.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/')
  expect(container.querySelector('details')).not.toHaveAttribute('open')
  fireEvent.click(screen.getByText('17 listed players'))
  expect(container.querySelector('details')).toHaveAttribute('open')
  expect(screen.getAllByRole('listitem')).toHaveLength(17)
  expect(screen.getAllByText(/Two-way/)).toHaveLength(3)
  if (team === ny) {
    expect(screen.getByText('#0').closest('li')).toHaveTextContent('Andre Drummond')
    expect(screen.getByText('#00').closest('li')).toHaveTextContent('Jordan Clarkson')
  }
})

test('a dated roster does not follow a name to another season or ID namespace', () => {
  expect(rosterFor(2026, ny)).toBeNull()
  expect(rosterFor(2027, { ...ny, team_id: 18 })).toBeNull()
  expect(rosterFor(2027, { ...sa, abbreviation: 'NY' })).toBeNull()
  expect(rosterFor(2027, { ...sa, name: ny.name })).toBeNull()
  expect(personName('espn:18')).toBeNull()
  expect(personName('constructor')).toBeNull()
  render(<RosterSnapshot season={2026} team={ny} />)
  expect(screen.getByText(/No dated roster or head coach.*2025–26/)).toBeInTheDocument()
  expect(screen.queryByText('Mike Brown')).toBeNull()
})

test.each(['401859963', '401859964', '401859965', '401859966', '401859967'])('the recap requires an exact archive match for %s', id => {
  const game = archived(id)
  const recap = finalsFor(game)!
  expect(recap.gameNumber).toEqual(Number(id.slice(-1)) - 2)
  expect(recap.sides.map(s => s.team)).toEqual([game.away, game.home])
  for (const [index, side] of recap.sides.entries()) {
    const box = index === 0 ? game.box_away! : game.box_home!
    const sum = (line: { ids: string[]; value: number }) => line.value * line.ids.length
    expect(sum(side.leaders.assists)).toBeLessThanOrEqual(box.ast)
    expect(sum(side.leaders.rebounds)).toBeLessThanOrEqual(box.reb)
  }
  for (const change of [
    { season: 2027 }, { type: 2 }, { series_id: '2026:20v27' }, { phase: 'NBA Finals - Game 6' },
    { date: 'invalid' }, { date: '2026-06-19T21:00:00Z' }, { venue: null }, { id: '401909097' },
    { away_id: 18 }, { home: game.away }, { home_score: game.home_score + 1 },
  ]) expect(finalsFor({ ...game, ...change })).toBeNull()
})

test('Game 5 retains independently sourced leaders, score decomposition and model uncertainty without ESPN', async () => {
  const { container } = await openGame('401859967')
  const leaders = screen.getByRole('region', { name: 'Game leaders' })
  expect(leaders).toHaveTextContent('June 13, 2026 · Frost Bank Center · NY 94 – 90 SA')
  expect(leaders).toHaveTextContent('Jalen Brunson 45 47.9% of team points')
  expect(leaders).toHaveTextContent('Dylan Harper 25 27.8% of team points')
  expect(leaders).toHaveTextContent('Victor Wembanyama 14')
  expect(leaders).toHaveTextContent('no verified possessions, substitutions or game-time injury reports')
  expect(leaders).not.toHaveTextContent('2026–27')
  expect(screen.getByText('No player box score')).toBeInTheDocument()
  expect(screen.getByLabelText('Stored team box score')).toBeInTheDocument()
  expect(screen.getByText(/NY trailed by 7 after Q3/)).toHaveTextContent(/29–18 in the fourth quarter to win by 4/)
  expect(screen.getByText(/NY scored 74 points/)).toHaveTextContent(/SA scored 78 from the field and 12 at the line/)
  expect(screen.getByText('Historical backtest')).toBeInTheDocument()
  expect(screen.getByText(/Win chances · NY 41.2% \/ SA 58.8%/)).toBeInTheDocument()
  expect(container.querySelectorAll('#player-box-scores')).toHaveLength(1)
  const series = within(screen.getByRole('navigation', { name: 'Finals games' }))
  expect(series.getAllByRole('link')).toHaveLength(4)
  expect(series.getByText('Game 5 · current')).toHaveAttribute('aria-current', 'page')
  expect(series.getByRole('link', { name: 'Game 2' })).toHaveAttribute('href', '/games/401859964#player-box-scores')
})

test('all three Game 2 ties have named co-leaders and per-player counts', async () => {
  await openGame('401859964')
  const leaders = screen.getByRole('region', { name: 'Game leaders' })
  expect(leaders).toHaveTextContent('Mikal Bridges & Jalen Brunson 6 each')
  expect(leaders).toHaveTextContent('Devin Vassell & Victor Wembanyama 9 each')
  expect(leaders).toHaveTextContent("De'Aaron Fox & Devin Vassell 5 each")
})

test('Game 4 compares halves and keeps the period selector interactive', async () => {
  await openGame('401859966')
  expect(screen.getByText(/NY trailed by 27 at halftime/)).toHaveTextContent('outscored SA 58–30 in the second half to win by 1')
  fireEvent.click(screen.getByRole('button', { name: /Q2/ }))
  expect(screen.getByText(/End of Q2/)).toHaveTextContent('SA 76 – 49 NY')
})

test('no regulation comeback claim for mismatched quarter sums or overtime', () => {
  const data = { away: 'SA', home: 'NY', a: [41, 35, 14, 16], h: [22, 27, 26, 32], finalA: 106, finalH: 108, ot: 0 }
  const result = render(<QuarterFlow {...data} />)
  expect(result.container).toBeEmptyDOMElement()
  result.rerender(<QuarterFlow {...data} h={[22, 27, 26, 31]} finalA={111} finalH={113} ot={1} />)
  expect(screen.queryByText(/trailed/)).toBeNull()
  expect(screen.getByText(/End of OT/)).toBeInTheDocument()
})

test('the complete series separates 22 actual participants from the later roster and reconciles all points', async () => {
  await openGame('401859963')
  fireEvent.click(screen.getByText('Full series · starters and bench scoring'))
  expect(screen.getByText(/All five games through June 13, 2026/)).toBeVisible()
  expect(screen.getByText('NY · 424 starter points · 98 bench points')).toBeVisible()
  expect(screen.getByText('SA · 386 starter points · 124 bench points')).toBeVisible()
  const knicks = within(screen.getByRole('table', { name: 'NY full Finals series' }))
  const spurs = within(screen.getByRole('table', { name: 'SA full Finals series' }))
  expect(knicks.getAllByRole('rowheader')).toHaveLength(12)
  expect(spurs.getAllByRole('rowheader')).toHaveLength(10)
  expect(spurs.getByText('Dylan Harper').closest('tr')).toHaveTextContent('Dylan Harper5018.0')
  expect(knicks.getByText('Mitchell Robinson')).toBeVisible()
  expect(rosterFor(2027, ny)?.players.some(p => p.id === 'enwiki:Mitchell_Robinson')).toBe(false)
  expect(knicks.queryByText('Andre Drummond')).toBeNull()
})
