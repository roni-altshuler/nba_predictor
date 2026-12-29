import { render, screen, within } from '@testing-library/react'
import GamePage from '@/app/(app)/games/[id]/page'
import { GameReview } from '@/components/forecast/GameReview'
import { getArchivedGame, getPregameArchive, getRecordArchive, type ArchiveGame } from '@/lib/history'
import { getForecastHistory, getGameForecasts, getLiveRecord } from '@/lib/artifacts'
import { buildTrackRecord } from '@/lib/trackRecord'
import { resolveTeamTotals } from '@/lib/teamTotals'

jest.mock('next/navigation', () => ({ useRouter: () => ({ back: jest.fn() }), useSearchParams: () => new URLSearchParams() }))
jest.mock('@/lib/espn', () => ({ getEspnBoxScore: async () => null, getEspnWinProbability: async () => null }))

// By default read the actual pin. Each synthetic case replaces just the four
// archive readers for one render, leaving review and grading code intact.
jest.mock('@/lib/artifacts', () => {
  const real = jest.requireActual('@/lib/artifacts')
  return { ...real, getLiveRecord: jest.fn(real.getLiveRecord), getForecastHistory: jest.fn(real.getForecastHistory) }
})
jest.mock('@/lib/history', () => {
  const real = jest.requireActual('@/lib/history')
  return { ...real, getRecordArchive: jest.fn(real.getRecordArchive), getPregameArchive: jest.fn(real.getPregameArchive) }
})

test('an archived scoring mismatch hides the review meters and stored table, keeping the final and grade', async () => {
  const { container } = render(await GamePage({ params: Promise.resolve({ id: '401704652' }) }))
  const review = within(container.querySelector<HTMLElement>('#game-review')!)
  expect(review.getByText('The archived shooting totals do not match the final score.')).toBeInTheDocument()
  expect(review.queryByText('Field goals')).toBeNull()
  expect(review.queryByText('Three-pointers')).toBeNull()
  expect(review.queryByText('Rebounds')).toBeNull()
  expect(screen.queryByLabelText('Stored team box score')).toBeNull()
  expect(review.getByText('NO +2')).toBeInTheDocument()
  expect(review.getByText('208')).toBeInTheDocument()
  expect(review.getByText('Correct pick')).toBeInTheDocument()
})

const { game, season } = getArchivedGame('401859967')!

test('an incomplete pair gets a different explanation from impossible counts', () => {
  const missing = { ...game, box_away: undefined }
  const invalid = { ...game, box_home: { ...game.box_home, fga: 1 } }
  const view = render(<GameReview game={missing} />)
  expect(screen.getByText(/does not include complete totals/)).toBeInTheDocument()
  expect(resolveTeamTotals(missing, season, null).stored).toBe(false)
  view.rerender(<GameReview game={invalid} />)
  expect(screen.getByText(/counts are inconsistent/)).toBeInTheDocument()
  expect(screen.queryByText('Field goals')).toBeNull()
  expect(resolveTeamTotals(invalid, season, null).stored).toBe(false)
})

test('a valid pair keeps shooting percentages and genuine zero counts', () => {
  const valid = { ...game, box_home: { ...game.box_home, ast: 0 } }
  render(<GameReview game={valid} />)
  expect(resolveTeamTotals(valid, season, null).stored).toBe(true)
  expect(screen.getByText('Field goals').parentElement).toHaveTextContent('35.6%Field goals38.4%')
  expect(screen.getByText('Assists').parentElement).toHaveTextContent('14Assists0')
  expect(screen.queryByText('Stored team stats unavailable')).toBeNull()
})

const heldIds = ['401909098', '401909099', '401909100', '401909101']
const previousId = '401909097'

// Only the keys and season exercise the real hold list. The teams, times,
// probabilities and result below are synthetic and never enter an artifact.
function syntheticSettlement(id: string, committed = '2026-12-24T21:05:00Z'): ArchiveGame {
  const tip = '2026-12-25T21:00:00Z'
  const first = {
    game_id: id, season: 2027, home_team: 'AAA', away_team: 'BBB',
    generated_at: '2026-08-16T12:00:00Z', tipoff_utc: tip, p_home: 0.6,
  }
  const final = { ...first, date_utc: tip, margin: 4, total: 204, home_won: true }
  jest.mocked(getLiveRecord).mockReturnValueOnce(null)
  jest.mocked(getRecordArchive).mockReturnValueOnce({
    season: 2027, basis: 'live', generated_at: '2026-12-26T12:00:00Z', n: 1, games: [final],
  })
  jest.mocked(getForecastHistory).mockReturnValueOnce({ n: 1, forecasts: { [id]: first } })
  jest.mocked(getPregameArchive).mockReturnValueOnce({
    [id]: { home: 'AAA', away: 'BBB', tipoff: tip, committed_at: committed,
      generated_at: '2026-12-24T21:00:00Z', version: 'synthetic', p_home: 0.2, exp_margin: -5, exp_total: 207 },
  })
  return { id, date: tip, season: 2027, type: 2, phase: null, home: 'AAA', away: 'BBB',
    home_id: 1, away_id: 2, home_score: 104, away_score: 100, ot: 0, venue: null, neutral: false }
}

function expectReview(id: string) {
  expect(screen.getByText(/uses the first pick/)).toHaveTextContent('Aug 16, 2026')
  if (id === previousId) {
    expect(screen.getByText('Saved pregame forecast')).toBeInTheDocument()
    expect(screen.getByText(/Dec 24, 2026/)).toBeInTheDocument()
    expect(screen.queryByText(/Dec 25, 2026/)).toBeNull()
    expect(screen.queryByText(/Later estimates are excluded/)).toBeNull()
  } else {
    expect(screen.getByText('First saved forecast')).toBeInTheDocument()
    expect(screen.getByText(/Later estimates are excluded/)).toBeInTheDocument()
    expect(screen.queryByText(/Dec 2[45], 2026/)).toBeNull()
  }
}

test.each(heldIds)('synthetic settlement %s keeps the first pick despite a conflicting revision', id => {
  render(<GameReview game={syntheticSettlement(id)} />)
  expectReview(id)
  expect(screen.getByText('AAA · 60.0%')).toBeInTheDocument()
  expect(screen.getByText('Correct pick')).toBeInTheDocument()
})

test('an eligible revision outside the hold can disagree with the first pick', () => {
  render(<GameReview game={syntheticSettlement(previousId)} />)
  expectReview(previousId)
  expect(screen.getByText('BBB · 80.0%')).toBeInTheDocument()
  expect(screen.getByText(/uses the first pick/)).toHaveTextContent('AAA · 60.0%')
  expect(screen.getByText('Missed pick')).toBeInTheDocument()
})

test('a commitment exactly at tip cannot replace the first pick even outside the hold', () => {
  render(<GameReview game={syntheticSettlement(previousId, '2026-12-25T21:00:00Z')} />)
  expect(screen.getByText('First saved forecast')).toBeInTheDocument()
  expect(screen.queryByText(/Dec 2[45], 2026/)).toBeNull()
  expect(screen.queryByText(/Later estimates are excluded/)).toBeNull()
})

test('a mismatched score cannot attach the saved first pick to a held review', () => {
  const mismatch = { ...syntheticSettlement(heldIds[0]), home_score: 105 }
  render(<GameReview game={mismatch} />)
  expect(screen.getByText('Final result')).toBeInTheDocument()
  expect(screen.queryByText(/uses the first pick/)).toBeNull()
  expect(screen.queryByText(/Correct pick|Missed pick/)).toBeNull()
})

test.each([previousId, ...heldIds])('real game %s agrees with the independently saved record', id => {
  const live = getLiveRecord()
  const record = live?.season === 2027 ? live : getRecordArchive(2027)
  const report = buildTrackRecord(record, getForecastHistory(), 2027)
  const archived = getArchivedGame(id)
  if (report.pending?.some(row => row.id === id)) {
    expect(archived).toBeNull()
    expect(report.settled.some(row => row.id === id)).toBe(false)
    const slate = getGameForecasts()
    expect(slate?.games.some(row => row.game_id === id)).toBe(id !== previousId)
    expect(slate?.withheld?.some(row => row.game_id === id) ?? false).toBe(id === previousId)
  } else {
    expect(report.settled.some(row => row.id === id)).toBe(true)
    expect(archived).not.toBeNull()
    render(<GameReview game={archived!.game} />)
    expectReview(id)
  }
})
