import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { AppShell } from '@/components/shell/AppShell'

let mockPathname = '/'
let mockReducedMotion = false
jest.mock('next/navigation', () => ({ usePathname: () => mockPathname }))
jest.mock('framer-motion', () => ({ ...jest.requireActual('framer-motion'),
  useReducedMotion: () => mockReducedMotion }))
jest.mock('next/link', () => ({ __esModule: true,
  default: function TestLink({ onClick, ...props }: React.ComponentProps<'a'>) {
    return <a {...props} onClick={event => { event.preventDefault(); onClick?.(event) }} />
  },
}))

beforeEach(() => { mockPathname = '/'; window.sessionStorage.clear() })

function chrome(title = 'Today') {
  return <AppShell><h1 tabIndex={-1}>{title}</h1><button>Page action</button></AppShell>
}

describe.each([false, true])('More sheet with reduced motion %s', reduced => {
  beforeEach(() => { mockReducedMotion = reduced })

  test.each(['Escape', 'backdrop'])('%s dismissal restores the actual trigger and supports reopening', async reason => {
    render(chrome())
    const more = screen.getByRole('button', { name: 'More' })
    more.focus(); fireEvent.click(more)
    const dialog = screen.getByRole('dialog', { name: 'More pages' })
    expect(dialog).toHaveFocus()
    const link = within(dialog).getByRole('link', { name: 'Games' })
    link.focus()
    if (reason === 'Escape') fireEvent.keyDown(document, { key: 'Escape' })
    else {
      const backdrop = screen.getByRole('button', { name: 'Close menu' })
      backdrop.focus(); fireEvent.click(backdrop)
    }
    expect(more).toHaveFocus()
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'More pages' })).toBeNull())
    fireEvent.click(more)
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'More pages' })).toHaveFocus())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(more).toHaveFocus()
  })

  test('Tab and Shift+Tab keep keyboard access to Games inside the sheet', () => {
    render(chrome())
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const panel = screen.getByRole('dialog')
    const links = within(panel).getAllByRole('link')
    const games = within(panel).getByRole('link', { name: 'Games' })
    fireEvent.keyDown(panel, { key: 'Tab', shiftKey: true })
    expect(links.at(-1)).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(games).toHaveFocus()
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(links.at(-1)).toHaveFocus()
  })

  test('a shell rerender preserves the focused menu link', () => {
    const view = render(chrome())
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    const link = within(screen.getByRole('dialog', { name: 'More pages' }))
      .getByRole('link', { name: 'Games' })
    link.focus()
    view.rerender(chrome('Updated page'))
    expect(link).toHaveFocus()
  })

  test('resizing transfers the focused destination from More to the desktop sidebar', () => {
    const original = window.matchMedia
    const desktop = Object.assign(new EventTarget(), { matches: false })
    window.matchMedia = () => desktop as MediaQueryList
    try {
      render(chrome())
      const more = screen.getByRole('button', { name: 'More' })
      fireEvent.click(more)
      const link = within(screen.getByRole('dialog')).getByRole('link', { name: 'Ratings' })
      link.focus()
      link.blur()
      desktop.matches = true
      act(() => { desktop.dispatchEvent(new Event('change')) })
      expect(more).toHaveAttribute('aria-expanded', 'false')
      expect(within(screen.getByRole('complementary')).getByRole('link', { name: 'Ratings' })).toHaveFocus()
    } finally {
      window.matchMedia = original
    }
  })

  test('navigation closure and exit cleanup preserve destination focus', async () => {
    const view = render(chrome())
    const more = screen.getByRole('button', { name: 'More' })
    fireEvent.click(more)
    const link = within(screen.getByRole('dialog', { name: 'More pages' }))
      .getByRole('link', { name: 'Games' })
    link.focus(); fireEvent.click(link)
    expect(more).not.toHaveFocus()
    mockPathname = '/games'
    view.rerender(chrome('Games destination'))
    const destination = screen.getByRole('heading', { name: 'Games destination' })
    destination.focus()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'More pages' })).toBeNull())
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(destination).toHaveFocus()
    expect(more).toHaveAttribute('aria-expanded', 'false')
  })

  test('a route change while open closes without reclaiming destination focus', async () => {
    const view = render(chrome())
    const more = screen.getByRole('button', { name: 'More' })
    fireEvent.click(more)
    mockPathname = '/ratings'
    view.rerender(chrome('Ratings destination'))
    const destination = screen.getByRole('heading', { name: 'Ratings destination' })
    destination.focus()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'More pages' })).toBeNull())
    expect(destination).toHaveFocus()
    expect(more).not.toHaveFocus()
  })

  test('unmounting an open sheet removes its Escape listener', () => {
    const view = render(chrome())
    const more = screen.getByRole('button', { name: 'More' })
    fireEvent.click(more)
    const focus = jest.spyOn(more, 'focus')
    view.unmount()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(focus).not.toHaveBeenCalled()
  })
})

test('Escape from a season returns focus to the disclosure', () => {
  render(<AppShell seasons={[{ season: 2026, label: '2025–26', champion: null }]}>Today</AppShell>)
  const trigger = screen.getByRole('button', { name: 'Show the season list' })
  fireEvent.click(trigger)
  const season = screen.getByRole('link', { name: '2025–26' })
  season.focus()
  fireEvent.keyDown(season, { key: 'Escape' })
  expect(trigger).toHaveFocus()
  expect(trigger).toHaveAttribute('aria-expanded', 'false')
})
