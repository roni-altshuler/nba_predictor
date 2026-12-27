import { getForecastHistory, getLiveRecord } from './artifacts'
import { type ArchiveGame, getRecordArchive, getPregameArchive, type Pregame } from './history'
import { buildTrackRecord, timestamp } from './trackRecord'

// Conflicting revision times in the Christmas archive. Remove only after
// reconciling the original forecast commits. See docs/PREGAME_CUTOFF.md.
const heldRevisions = new Set(['401909098', '401909099', '401909100', '401909101'])
const reviewHold = (game: ArchiveGame) => game.season === 2027 && heldRevisions.has(game.id)

/** Match both teams and the actual start, including rescheduled fixtures. */
export function verifiedPregame(game: ArchiveGame, call?: Pregame) {
  if (reviewHold(game) || !call || call.home !== game.home || call.away !== game.away ||
    ![call.generated_at, call.tipoff, call.committed_at, game.date].every(timestamp) ||
    ![call.p_home, call.exp_margin, call.exp_total].every(Number.isFinite) ||
    call.p_home < 0 || call.p_home > 1 || call.exp_total < Math.abs(call.exp_margin)) return
  const committed = Date.parse(call.committed_at)
  if (Date.parse(call.generated_at) <= committed && committed < Date.parse(call.tipoff)
    && committed < Date.parse(game.date) && Date.parse(game.date) - Date.parse(call.generated_at) <= 72 * 3600000) return call
}

export function seasonReviews(season: number) {
  const calls = getPregameArchive(season)
  const latest = getLiveRecord()
  const record = latest?.season === season ? latest : getRecordArchive(season)
  const report = buildTrackRecord(record, record ? getForecastHistory() : null, season)
  const saved = new Map([...report.settled, ...report.unpicked].map(p => [p.id, p]))
  return (game: ArchiveGame) => {
    const recent = verifiedPregame(game, calls?.[game.id])
    const pick = saved.get(game.id)
    const first = pick && pick.away === game.away && pick.home === game.home &&
      pick.actualStart && Date.parse(pick.actualStart) === Date.parse(game.date) &&
      pick.margin === game.home_score - game.away_score && pick.total === game.home_score + game.away_score ? pick : undefined
    const source = recent ? 'Published' : first ? 'Original' : game.p_model !== undefined ? 'Backtest' : undefined
    return { recent, first, held: reviewHold(game), source, p: recent?.p_home ?? first?.probability ?? game.p_model } as const
  }
}
