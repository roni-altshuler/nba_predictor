import Link from 'next/link'
import { render, screen } from '@testing-library/react'
import { RestorePlayerFocus } from '@/components/players/RestorePlayerFocus'

afterEach(() => {
  window.history.replaceState(null, '', '/')
  jest.restoreAllMocks()
})

function players(id: 'home-players' | 'team-players') {
  return <section tabIndex={-1} id={id}>
    <RestorePlayerFocus id={id} />
    <Link href="/seasons">Browse completed seasons</Link>
  </section>
}

test.each(['home-players', 'team-players'] as const)('after Back, restores #%s on mount without scrolling', id => {
  const origin = id === 'home-players' ? '/' : '/teams/NY'
  window.history.replaceState(null, '', origin + '#' + id)
  const view = render(<button>Back</button>)
  screen.getByRole('button').focus()
  const focus = jest.spyOn(HTMLElement.prototype, 'focus')
  view.rerender(<div>Loading</div>)
  expect(document.body).toHaveFocus()
  view.rerender(players(id))
  expect(document.getElementById(id)).toHaveFocus()
  expect(focus).toHaveBeenCalledWith({ preventScroll: true })
})

test('a focused navigation control keeps focus when the content arrives', () => {
  window.history.replaceState(null, '', '/#home-players')
  const view = render(<><button>Games</button></>)
  const games = screen.getByRole('button')
  games.focus()
  view.rerender(<><button>Games</button>{players('home-players')}</>)
  expect(games).toHaveFocus()
})

test.each(['/', '/#home-games', '/#team-players'])('does not move focus on %s', url => {
  window.history.replaceState(null, '', url)
  render(players('home-players'))
  expect(document.body).toHaveFocus()
})
