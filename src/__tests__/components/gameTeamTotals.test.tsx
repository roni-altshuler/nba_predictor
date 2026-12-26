import { render, screen, within } from '@testing-library/react'
import GamePage from '@/app/(app)/games/[id]/page'
import { getEspnBoxScore, type TeamBoxScore } from '@/lib/espn'
import { getArchivedGame } from '@/lib/history'
import { resolveTeamTotals } from '@/lib/teamTotals'

jest.mock('next/navigation', () => ({ useRouter: () => ({ back: jest.fn() }), useSearchParams: () => new URLSearchParams() }))
jest.mock('@/lib/espn', () => ({ getEspnBoxScore: jest.fn(), getEspnWinProbability: async () => null }))

const id = '401859967'
const { game, season } = getArchivedGame(id)!
function team(teamId: string, abbreviation: string, totals: TeamBoxScore['totals']): TeamBoxScore {
  return {
    teamId, abbreviation, displayName: abbreviation, totals, leaders: [], logo: null,
    labels: ['MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST', '+/-'],
    players: [{
      id: teamId, provider: 'espn', name: `QA ${abbreviation}`, shortName: abbreviation, position: null,
      jersey: null, starter: true, didNotPlay: false, reason: null, stats: { PTS: '0' },
    }],
  }
}
const away = team('18', 'NY', { PTS: '94', FG: '31-87', '3PT': '12-37', FT: '20-28', REB: '48', AST: '14' })
const home = team('24', 'SA', { PTS: '90', FG: '33-86', '3PT': '12-37', FT: '12-19', REB: '47', AST: '18' })

async function show(teams: TeamBoxScore[] | null) {
  const read = jest.mocked(getEspnBoxScore).mockClear().mockResolvedValue(teams && { gameId: id, teams })
  const view = render(await GamePage({ params: Promise.resolve({ id }) }))
  expect(read).toHaveBeenCalledTimes(1)
  return view
}

test('player lines without team totals keep both player tables and all eight saved rows', async () => {
  const { container, unmount } = await show([team('18', 'NY', {}), team('24', 'SA', {})])
  const saved = screen.getByLabelText('Stored team box score')
  expect(saved.querySelectorAll('tbody tr')).toHaveLength(8)
  expect(within(saved).getByText('FG made').closest('tr')).toHaveTextContent('FG made3133')
  expect(screen.queryByLabelText('Game team totals')).toBeNull()
  for (const abbr of ['NY', 'SA']) {
    expect(within(screen.getByLabelText(`${abbr} player box score`)).getByText(`QA ${abbr}`)).toBeInTheDocument()
  }
  const review = container.querySelector('#game-review')!.textContent
  unmount()
  const offline = await show(null)
  expect(screen.getByText('No player box score')).toBeInTheDocument()
  expect(screen.getByLabelText('Stored team box score').querySelectorAll('tbody tr')).toHaveLength(8)
  expect(offline.container.querySelector('#game-review')).toHaveTextContent(review!)
})

test('complete ESPN totals in reverse order show one comparison, away first', async () => {
  await show([home, away])
  const summary = screen.getByLabelText('Game team totals')
  expect(summary.querySelector('thead')).toHaveTextContent('StatNYSA')
  expect(summary.querySelector('tbody tr')).toHaveTextContent('PTS9490')
  expect(screen.queryByLabelText('Stored team box score')).toBeNull()
})

test('conflicting totals never leak into the saved table or player footers', async () => {
  await show([away, { ...home, totals: { ...home.totals, AST: '999' } }])
  expect(screen.getByText(/totals conflict/)).toBeInTheDocument()
  expect(screen.getByLabelText('Stored team box score')).toBeInTheDocument()
  expect(screen.queryByLabelText('Game team totals')).toBeNull()
  expect(screen.queryByText('999')).toBeNull()
  expect(screen.getByLabelText('SA player box score')).toHaveTextContent('QA SA')
})

test('one team, one missing side, or duplicate team IDs cannot form a provider pair', () => {
  for (const teams of [[away], [away, team('24', 'SA', { PTS: '90' })], [away, away]]) {
    expect(resolveTeamTotals(game, season, { gameId: id, teams })).toMatchObject({ provider: null, stored: true })
  }
})

test('missing or invalid saved totals cannot supply a fallback, but a real zero can', () => {
  for (const box_home of [undefined, { ...game.box_home, ast: -1 }, { ...game.box_home, fgm: 32 }]) {
    expect(resolveTeamTotals({ ...game, box_home }, season, null).stored).toBe(false)
  }
  expect(resolveTeamTotals({ ...game, box_home: { ...game.box_home, ast: 0 } }, season, null).stored).toBe(true)
})

test('rejects impossible shooting lines when no stored pair can verify the summary', () => {
  const noBoxes = { ...game, box_home: undefined, box_away: undefined }
  const resolve = (fields: TeamBoxScore['totals']) => resolveTeamTotals(noBoxes, season, {
    gameId: id, teams: [home, { ...away, totals: { ...away.totals, ...fields } }],
  })
  expect(resolve({}).provider).not.toBeNull()
  const cases: TeamBoxScore['totals'][] = [{ FG: '51-2' }, { FG: '32-87' }, { '3PT': '40-50' }, { FT: '-1-4' }]
  for (const invalid of cases) {
    expect(resolve(invalid)).toMatchObject({ stored: false, provider: null, conflict: true })
  }
})
