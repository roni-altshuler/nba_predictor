import { render, screen, within } from '@testing-library/react'
import GamePage from '@/app/(app)/games/[id]/page'
import { GameReview } from '@/components/forecast/GameReview'
import { getArchivedGame } from '@/lib/history'
import { resolveTeamTotals } from '@/lib/teamTotals'

jest.mock('next/navigation', () => ({ useRouter: () => ({ back: jest.fn() }), useSearchParams: () => new URLSearchParams() }))
jest.mock('@/lib/espn', () => ({ getEspnBoxScore: async () => null, getEspnWinProbability: async () => null }))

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

test.each(['401909098', '401909099', '401909100', '401909101'])(
  'game %s keeps the original pick and excludes the disputed near-tip revisions', id => {
    const archived = getArchivedGame(id)!
    render(<GameReview game={archived.game} />)
    expect(screen.getByText('First saved forecast')).toBeInTheDocument()
    expect(screen.getByText(/Later estimates are excluded/)).toBeInTheDocument()
    expect(screen.getByText(/uses the first pick/)).toHaveTextContent('Aug 16, 2026')
    expect(screen.queryByText(/Dec 2[45], 2026/)).toBeNull()
  })

test('the preceding game retains the eligible review and withholds the late update', () => {
  render(<GameReview game={getArchivedGame('401909097')!.game} />)
  expect(screen.getByText('Saved pregame forecast')).toBeInTheDocument()
  expect(screen.getByText(/Dec 24, 2026/)).toBeInTheDocument()
  expect(screen.queryByText(/Dec 25, 2026/)).toBeNull()
})
