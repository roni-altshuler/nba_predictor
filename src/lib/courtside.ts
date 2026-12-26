import type { GameForecast, GameForecasts, WithheldGame } from './artifacts'
import { compareTime, timestamp } from './trackRecord'

/** NBA slate dates follow Eastern time, including daylight saving. */
const easternDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
})
export function easternDay(iso: string): string {
  return easternDateFormatter.format(new Date(iso))
}

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object'
function scheduleSide(side: unknown): WithheldGame['home'] | null {
  if (!object(side) || typeof side.team_id !== 'number' || !Number.isSafeInteger(side.team_id)
    || typeof side.name !== 'string' || !side.name || typeof side.abbreviation !== 'string' || !side.abbreviation) return null
  return { team_id: side.team_id, name: side.name, abbreviation: side.abbreviation,
    logo: typeof side.logo === 'string' ? side.logo : null,
    conference: typeof side.conference === 'string' ? side.conference : '' }
}

// Explicit allowlist also strips nested estimates from older, unsplit publications.
function scheduleOnly(g: unknown): WithheldGame | null {
  if (!object(g) || typeof g.game_id !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(g.game_id)
    || !timestamp(g.date_utc)) return null
  const home = scheduleSide(g.home), away = scheduleSide(g.away)
  if (!home || !away || home.team_id === away.team_id) return null
  return { game_id: g.game_id, date_utc: g.date_utc, home, away,
    season_type: typeof g.season_type === 'number' && Number.isInteger(g.season_type) ? g.season_type : undefined,
    phase: typeof g.phase === 'string' ? g.phase : null }
}

function validEstimate(g: Record<string, unknown>): g is Record<string, unknown> & GameForecast {
  if (!object(g.home) || !object(g.away) || !finite(g.home.elo) || !finite(g.away.elo)) return false
  return finite(g.p_home) && finite(g.p_away) && g.p_home >= 0 && g.p_home <= 1 &&
    g.p_away >= 0 && g.p_away <= 1 && Math.abs(g.p_home + g.p_away - 1) < 0.00001 &&
    ['exp_margin', 'exp_total', 'exp_home_score', 'exp_away_score', 'margin_sd', 'total_sd'].every(k => finite(g[k])) &&
    (g.margin_sd as number) > 0 && (g.total_sd as number) > 0
}

export function validGame(value: unknown): value is GameForecast {
  return object(value) && !!scheduleOnly(value) && validEstimate(value)
}

// A competition note (e.g. NBA Finals) can occupy the phase field. Compare
// instants even when the phase is missing, never against the viewer's clock.
const unavailablePhase = /^(?:status[ _-]+)?(?:in|post|active|live|in[ _-]*progress|half[ _-]*time|final(?:[ /_-]*\d*ot)?|finished|completed?|ended|abandoned|suspended|postponed|cancelled|canceled)$/i

export function validateForecasts(value: unknown): GameForecasts | null {
  if (!object(value) || !Array.isArray(value.games) || !timestamp(value.generated_at)
    || typeof value.model_version !== 'string' || !Number.isInteger(value.season)) return null

  const withheld = new Map<string, WithheldGame>()
  for (const row of Array.isArray(value.withheld) ? value.withheld : []) {
    const fixture = scheduleOnly(row)
    if (fixture) withheld.set(fixture.game_id, fixture)
  }

  const eligible = new Map<string, GameForecast>()
  for (const row of value.games) {
    const fixture = scheduleOnly(row)
    if (!fixture || !object(row)) continue
    const id = fixture.game_id
    if (withheld.has(id)) continue
    if (compareTime(value.generated_at, fixture.date_utc) >= 0 ||
      (row.phase != null && (typeof row.phase !== 'string' || unavailablePhase.test(row.phase.trim())))) {
      withheld.set(id, fixture)
      eligible.delete(id)
    } else if (!eligible.has(id) && validEstimate(row)) {
      // Keep usable forecasts when a legacy price block is empty or malformed.
      if (row.value != null && (!object(row.value) || Array.isArray(row.value) || !Object.keys(row.value).length)) {
        const unpriced = { ...row }
        delete unpriced.value
        eligible.set(id, unpriced)
      } else {
        eligible.set(id, row)
      }
    }
  }
  const games = [...eligible.values()].sort((a, b) => compareTime(a.date_utc, b.date_utc))
  return { ...value, games, withheld: [...withheld.values()], n_games: games.length,
    n_priced: games.filter(g => g.value).length, n_flagged: games.filter(g => g.value?.flagged).length,
  } as unknown as GameForecasts
}

/** Display-only intervals from the published Gaussian mean and residual SD.
 * They are model-implied prediction ranges, not confidence intervals on a mean.
 */
export function predictionRange(mean: number, sd: number, coverage: 50 | 80 | 95): [number, number] {
  const z = { 50: 0.6744897502, 80: 1.2815515655, 95: 1.9599639845 }[coverage]
  return [Math.round(mean - z * sd), Math.round(mean + z * sd)]
}
