import { easternDay, validateForecasts } from '@/lib/courtside'
import { groupByWeek } from '@/lib/artifacts'
import games from '@/components/schedule/__tests__/fixtures/opening-slate.json'

const source = { season: 2027, model_version: 'fixture', generated_at: '2026-10-02T17:01:23Z', games }

test('Eastern slate handles daylight saving and winter offsets', () => {
  expect(easternDay('2026-10-21T04:30:00Z')).toBe('2026-10-21')
  expect(easternDay('2026-12-21T04:30:00Z')).toBe('2026-12-20')
})
test('week anchor uses the Eastern date of the opener', () => {
  const game = { ...source.games[0], date_utc: '2026-10-26T01:00:00Z' }
  expect(groupByWeek([game], game.date_utc)[0].week).toBe(1)
})
test('withholds malformed and duplicate forecasts without inventing probabilities', () => {
  const good = source.games[0]
  const data = validateForecasts({ ...source, games: [good, good, { ...good, game_id: 'bad', p_home: 2 }, { ...good, game_id: 'nan', exp_total: null }] })
  expect(data?.games).toHaveLength(1)
  expect(validateForecasts({ games: [] })).toBeNull()
})

test('prediction ranges widen with coverage around the same published mean', () => {
  const { predictionRange } = require('@/lib/courtside')
  expect(predictionRange(220, 20, 50)).toEqual([207, 233])
  expect(predictionRange(220, 20, 80)).toEqual([194, 246])
  expect(predictionRange(220, 20, 95)).toEqual([181, 259])
})

describe('pregame cutoff', () => {
  const game = { ...games[0], date_utc: '2026-12-25T12:00:00-05:00', value: { flagged: true } }

  test.each(['2026-12-25T17:00:00Z', '2026-12-25T17:31:14Z'])('strips the estimate and price at or after tip (%s)', generated_at => {
    const future = { ...games[1], date_utc: '2026-12-25T19:30:00Z' }
    const data = validateForecasts({ ...source, generated_at, games: [game, future], n_games: 2, n_priced: 1, n_flagged: 1 })
    expect(data).toMatchObject({ n_games: 1, n_priced: 0, n_flagged: 0, games: [future] })
    expect(data?.withheld).toHaveLength(1)
    const withheld = data!.withheld![0]
    expect(withheld.game_id).toBe(game.game_id)
    expect(withheld.home.name).toBe(game.home.name)
    expect(withheld.home).not.toHaveProperty('elo')
    for (const key of ['p_home', 'p_away', 'value', 'exp_margin', 'exp_total']) expect(withheld).not.toHaveProperty(key)
    expect(validateForecasts(JSON.parse(JSON.stringify(data)))).toEqual(data)
  })

  test('malformed legacy prices do not change the prediction or inflate coverage', () => {
    for (const value of ['invalid', [], {}, 42]) {
      const data = validateForecasts({ ...source, games: [{ ...game, value }] })
      expect(data).toMatchObject({ n_games: 1, n_priced: 0, n_flagged: 0 })
      expect(data!.games[0]).not.toHaveProperty('value')
      expect(data!.games[0].p_home).toBe(game.p_home)
    }
  })

  test('one microsecond before tip remains eligible regardless of viewing time', () => {
    const gameAtTip = { ...game, date_utc: '2026-12-25T17:00:00.001002Z', phase: 'NBA Finals' }
    const input = { ...source, generated_at: '2026-12-25T12:00:00.001001-05:00', games: [gameAtTip] }
    expect(validateForecasts(input)).toMatchObject({ n_games: 1, n_priced: 1, n_flagged: 1, games: [gameAtTip] })
    expect(validateForecasts({ ...input, generated_at: '2026-12-25T17:00:00.001002Z' })?.games).toEqual([])
  })

  test.each([' In Progress ', 'Live', 'STATUS_HALFTIME', 'Final/2OT', 'post', 'Suspended', 'Canceled', 1])(
    'a non-pregame status (%s) supersedes an otherwise eligible duplicate', phase => {
      const active = { ...game, phase }
      for (const rows of [[active, game], [game, active]]) {
        expect(validateForecasts({ ...source, games: rows })).toMatchObject({ games: [], withheld: [{ game_id: game.game_id }] })
      }
    })

  test('an explicitly withheld game cannot reappear or carry estimate fields', () => {
    const data = validateForecasts({ ...source, games: [game], withheld: [game, game] })
    expect(data?.games).toEqual([])
    expect(data?.withheld).toHaveLength(1)
    expect(data?.withheld![0]).not.toHaveProperty('value')
  })

  test.each(['2026-12-25T09:00:00', '2026-02-30T12:00:00Z', '2026-12-25T12:00:00+01:60', ''])(
    'rejects an ambiguous or invalid timestamp (%s)', date => {
      expect(validateForecasts({ ...source, generated_at: date })).toBeNull()
      expect(validateForecasts({ ...source, games: [{ ...game, date_utc: date }] })).toMatchObject({ games: [], withheld: [] })
    })
})
