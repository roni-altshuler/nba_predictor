import { competition, includesGame, seasonLabel } from '@/lib/competitions'
import type { ArchiveGame, Pregame } from '@/lib/history'
import { verifiedPregame } from '@/lib/review'

test('competition filters cover early Finals, play-in, renamed Cup and shared regular games', () => {
  expect(competition(3, 'FINALS')).toBe('finals')
  expect(competition(3, 'NBA Finals - Game 2')).toBe('finals')
  expect(competition(3, 'West Finals - Game 7')).toBe('playoffs')
  expect(competition(5)).toBe('playin')
  expect(competition(2, 'NBA In-Season Tournament Championship')).toBe('cup')
  expect(includesGame('playoffs','finals')).toBe(true)
  expect(includesGame('regular','cup','NBA Cup - Group Play')).toBe(true)
  expect(includesGame('regular','cup','NBA Cup Championship')).toBe(false)
  expect(includesGame('regular','preseason')).toBe(false)
  expect(seasonLabel(2031)).toBe('2030–31')
})

test('moved starts, wrong teams and stale or invalid forecasts cannot be shown as pre-tip calls', () => {
  const game = {home:'A', away:'B', date:'2027-01-02T00:00:00Z'} as ArchiveGame
  const call: Pregame = {home:'A',away:'B',generated_at:'2027-01-01T20:00:00Z',
    tipoff:game.date, committed_at:'2027-01-01T20:01:00Z', version:'test',
    p_home:0.55,exp_margin:2,exp_total:220}
  expect(verifiedPregame(game, call)).toBe(call)
  expect(verifiedPregame({...game, date:call.committed_at}, call)).toBeUndefined()
  for (const changes of [{home:'B'}, {p_home:1.1}, {generated_at:'2026-12-20T00:00:00Z'},
    {committed_at:game.date}, {committed_at:'invalid'}, {exp_total:NaN}]) {
    expect(verifiedPregame(game, {...call, ...changes})).toBeUndefined()
  }
})
