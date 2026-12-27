import { act, render, screen, within } from '@testing-library/react'
import HomePage from '@/app/(app)/page'
import openingSlate from '@/components/schedule/__tests__/fixtures/opening-slate.json'
import { getGameForecasts, getLiveRecord } from '@/lib/artifacts'
import type { GameForecasts, LiveRecord } from '@/lib/artifacts'

jest.mock('@/components/live/LiveScores', () => ({ useLiveScores: () => ({}) }))
jest.mock('@/lib/history', () => ({ getGameContext: () => null }))
jest.mock('@/lib/artifacts', () => ({ ...jest.requireActual('@/lib/artifacts'),
  getGameForecasts: jest.fn(), getLiveRecord: jest.fn() }))
const forecast = { season: 2027, season_start: '2026-10-20T19:00:00Z', generated_at: '2026-10-11T16:32:23Z',
  trained_through: '2026-06-14T00:30:00Z', games: openingSlate, n_games: 3, n_priced: 0, n_flagged: 0 } as GameForecasts
afterEach(() => { jest.useRealTimers() })

beforeEach(() => {
  jest.useFakeTimers({ now: Date.parse(openingSlate[0].date_utc) - 1 })
  jest.mocked(getGameForecasts).mockReturnValue(forecast)
  jest.mocked(getLiveRecord).mockReturnValue({ season: 2027, n: 0 } as LiveRecord)
})

test('preseason publication and zero settled regular-season forecasts are honest context', () => {
  const view = render(<HomePage />)
  expect(screen.getByText(/preseason publication/)).toHaveTextContent('No settled regular-season forecasts yet.')
  expect(screen.getByText(/Preseason exhibition forecasts are unavailable/)).toBeInTheDocument()
  expect(view.container.querySelectorAll('#home-games article')).toHaveLength(3)
  expect(view.container.querySelector('#home-season-outlook')).not.toHaveAttribute('open')
  expect(screen.getByRole('navigation', { name: 'Explore Hardwood' })).toHaveTextContent('GamesTeamsPlayers')
  expect(screen.getByRole('heading', { name: 'Players & box scores' })).toBeInTheDocument()
  expect(screen.getByText(/preseason publication/).closest('details')).not.toHaveAttribute('open')
  expect(screen.queryByRole('article', { name: 'Selected matchup' })).not.toBeInTheDocument()
})

test.each(['games', 'teams', 'players'])('the %s shortcut targets a named, focusable section without adding a tab stop', item => {
  const id = 'home-' + item
  render(<HomePage />)
  const shortcuts = screen.getByRole('navigation', { name: 'Explore Hardwood' })
  expect(within(shortcuts).getByRole('link', { name: new RegExp(item, 'i') })).toHaveAttribute('href', '#' + id)
  const target = document.getElementById(id)
  expect(target).toHaveAttribute('tabindex', '-1')
  expect(target).toHaveAccessibleName()
})

test('missing and empty publications show useful browsing links without manufactured games', () => {
  jest.mocked(getGameForecasts).mockReturnValue(null)
  const view = render(<HomePage />)
  expect(screen.getByRole('heading', { name: 'Published schedule unavailable' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Published schedule unavailable' })).toHaveAttribute('tabindex', '-1')
  expect(screen.getByRole('link', { name: 'Completed seasons →' })).toHaveAttribute('href', '/seasons')
  expect(view.container.querySelector('[data-game-id]')).toBeNull()
  jest.mocked(getGameForecasts).mockReturnValue({ ...forecast, games: [] })
  view.rerender(<HomePage />)
  expect(screen.getByRole('heading', { name: 'Published schedule unavailable' })).toBeInTheDocument()
  expect(view.container.querySelector('[data-game-id]')).toBeNull()
})

test('date chip computed names retain the visible short label with month and year context', () => {
  render(<HomePage />)
  const dates = screen.getByRole('navigation', { name: 'Published game dates' })
  const chip = within(dates).getByRole('link', { name: 'Tue 20, October 2026' })
  expect(chip).toHaveAccessibleName('Tue 20, October 2026')
  expect(chip).toHaveTextContent('Tue 20')
  expect(chip).toHaveAttribute('aria-current', 'date')
  expect(chip).toHaveAttribute('href', '/games?date=2026-10-20')
})

test('a different season or absent live record does not invent a zero settled count', () => {
  jest.mocked(getLiveRecord).mockReturnValue({ season: 2026, n: 0 } as LiveRecord)
  const view = render(<HomePage />)
  expect(screen.queryByText(/No settled regular-season forecasts yet/)).not.toBeInTheDocument()
  jest.mocked(getLiveRecord).mockReturnValue(null)
  view.rerender(<HomePage />)
  expect(screen.queryByText(/No settled regular-season forecasts yet/)).not.toBeInTheDocument()
})

test('the next tip disappears at the exact start without refreshing or changing a saved estimate', () => {
  const view = render(<HomePage />)
  const upcoming = () => Array.from(view.container.querySelectorAll('[data-upcoming] article'), e => e.getAttribute('data-game-id'))
  expect(upcoming()).toEqual(openingSlate.map(g => g.game_id))
  act(() => { jest.advanceTimersByTime(1) })
  expect(upcoming()).toEqual(openingSlate.slice(1).map(g => g.game_id))
  expect(screen.getByText(/Oct 21 01:30 UTC/)).toHaveTextContent('9:30 PM ET')
  act(() => {
    jest.setSystemTime(Date.parse(openingSlate[2].date_utc))
    window.dispatchEvent(new Event('pageshow'))
  })
  expect(upcoming()).toEqual([])
  expect(screen.getByText('No later starts in this preview')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Full schedule →' })).toHaveAttribute('href', '/games')
})

test('freshness follows the last successful sync, including when the tab stays open', () => {
  const last = Date.parse(forecast.generated_at) - 1000
  jest.setSystemTime(last + 36 * 3600000)
  jest.mocked(getGameForecasts).mockReturnValue({ ...forecast, model_version: '2026.08.1', ingestion: {
    source: 'espn', status: 'ok', seasons: [forecast.season], warehouse_updated: true,
    event_count: openingSlate.length, last_success_at: new Date(last).toISOString(),
  } })
  render(<HomePage />)
  expect(screen.queryByText(/over 36 hours/)).toBeNull()
  act(() => { jest.advanceTimersByTime(1) })
  expect(screen.getByText(/over 36 hours/)).toHaveTextContent('For reference only')
  expect(screen.getAllByText(/Saved pregame estimate/)).toHaveLength(3)
  expect(screen.getByText(/Win chance including overtime/)).toBeInTheDocument()
})

test('an unverified source only shows reference estimates, including when the sync follows generation', () => {
  const view = render(<HomePage />)
  expect(screen.getByText(/Freshness unverified/)).toHaveTextContent('For reference only')
  expect(screen.getAllByText(/Saved pregame estimate/)).toHaveLength(3)
  jest.mocked(getGameForecasts).mockReturnValue({ ...forecast, ingestion: {
    source: 'espn', status: 'ok', seasons: [forecast.season], warehouse_updated: true,
    event_count: openingSlate.length, last_success_at: forecast.generated_at.replace('Z', '.000001Z'),
  } })
  view.rerender(<HomePage />)
  expect(screen.getByText(/Source refresh time unknown/)).toBeInTheDocument()
  expect(screen.getByText(/Freshness unverified/)).toBeInTheDocument()
})
