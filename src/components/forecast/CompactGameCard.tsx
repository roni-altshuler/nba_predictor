import Link from 'next/link'

import { LiveBadge } from '@/components/live/LiveBadge'
import { TeamLogo } from '@/components/primitives/TeamLogo'
import { competitions, competition } from '@/lib/competitions'
import type { SlateGame } from '@/lib/artifacts'
import { periodLabel, type LiveScore } from '@/lib/espnLive'
import { gameTime, num, pct, utcTip } from '@/lib/format'

/** Schedule/confirmed scores first; the existing published model stays on demand. */
export function CompactGameCard({ game, live }: { game: SlateGame; live?: LiveScore }) {
  const inPlay = live?.state === 'in'
  const finished = live?.state === 'post' && live.completed
  const haveScore = (inPlay || finished) && live!.homeScore !== null && live!.awayScore !== null
  const phase = inPlay ? [periodLabel(live!.period), live!.displayClock].filter(Boolean).join(' · ') : ''
  const hasForecast = 'p_home' in game
  const favourite = hasForecast && game.p_home > game.p_away ? game.home : game.away
  const probability = hasForecast ? Math.max(game.p_home, game.p_away) : null

  return <article aria-label={`${game.away.name} at ${game.home.name}`} data-game-id={game.game_id} className="card game-tile min-w-0 p-4">
    <div className="mb-2 flex min-h-5 flex-wrap items-center justify-between gap-2 font-numeric text-[11px] text-[var(--text-secondary)]">
      {inPlay ? <span className="inline-flex items-center gap-2"><LiveBadge />{phase}</span>
        : finished ? <span>Final</span> : <time dateTime={game.date_utc}>{gameTime(game.date_utc)} · {utcTip(game.date_utc)}</time>}
      {!haveScore ? <span data-score="pending">{inPlay || finished ? 'Score unavailable' : 'vs'}</span> : null}
    </div>
    {game.season_type && competition(game.season_type, game.phase) !== 'regular' && <p className="eyebrow mb-1">{competitions[competition(game.season_type, game.phase)]}</p>}
    <div data-score={haveScore ? finished ? 'final' : 'live' : undefined}>
      {([game.away, game.home] as const).map((team, index) => <div key={team.team_id} className="flex items-center justify-between gap-2">
        <Link href={`/teams/${team.abbreviation}`} prefetch={false} aria-label={`${team.name} team page`} className="inline-flex min-h-[44px] min-w-0 items-center gap-3 text-sm font-medium hover:underline">
          <TeamLogo logo={team.logo} name={team.name} abbreviation={team.abbreviation} size={34} />
          <span className="font-semibold">{team.name}</span>
        </Link>
        {haveScore ? <span className="font-numeric text-base">{index ? live!.homeScore : live!.awayScore}</span> : hasForecast ? <span className="display text-xl" style={{color: favourite === team && game.p_home !== game.p_away ? 'var(--accent-primary-soft)' : 'var(--text-secondary)'}}>{pct(index ? game.p_home : game.p_away)}</span> : null}
      </div>)}
    </div>
    {!hasForecast ? <div className="mt-3 border-t border-[var(--border-color)] pt-3">
      <p className="text-sm text-[var(--text-secondary)]">Forecast unavailable for this update</p>
      <p className="subtle">Schedule only · No verified pre-tip estimate in this snapshot.</p>
      <Link href={`/games/${game.game_id}`} prefetch={false} className="inline-flex min-h-[44px] items-center gap-2 text-sm font-bold hover:underline">Open game <span aria-hidden="true">→</span></Link>
    </div> : <>
      <div aria-hidden="true" className="meter mt-3 flex gap-1">
        {[game.p_away,game.p_home].map((n,i) => <span key={i} style={{width: `${n*100}%`, background: n > .5 ? 'var(--accent-primary-soft)' : 'var(--accent-info)'}}/>)}
      </div>
      <p className="mt-3 text-xs text-[var(--text-secondary)]" data-prediction-summary>{inPlay || finished ? 'Pre-game estimate · saved' : 'Saved pregame estimate'} · {game.p_home === game.p_away ? `Even matchup · ${pct(probability)} each` : `${favourite.abbreviation} favored · ${pct(probability)} win chance`}</p>
      <div className="mt-3 border-t border-[var(--border-color)] pt-2">
        <Link href={`/games/${game.game_id}`} prefetch={false} className="float-right flex min-h-[44px] items-center gap-2 text-sm font-bold hover:underline">Open game <span aria-hidden="true">→</span></Link>
        <details data-model-outlook={game.game_id}>
          <summary className="min-h-[44px] w-fit cursor-pointer py-3 font-numeric text-xs text-[var(--accent-info)]">Model outlook</summary>
          <div className="pb-2 text-xs leading-relaxed text-[var(--text-secondary)]">
            <p>{game.p_home === game.p_away ? `Even matchup · ${pct(game.p_home)} each.` : `${favourite.name} · ${pct(probability)} published win chance.`}</p>
            <p className="mt-2 font-numeric">Projected score · {game.away.abbreviation} {Math.round(game.exp_away_score)}–{game.home.abbreviation} {Math.round(game.exp_home_score)} · total {num(game.exp_total)}</p>
            <p className="mt-2">Elo ratings · {game.away.abbreviation} {Math.round(game.away.elo)} · {game.home.abbreviation} {Math.round(game.home.elo)}. {game.neutral_site ? 'Neutral court.' : `${game.home.abbreviation} plays at home.`}</p>
            <p className="mt-2">Ratings, recent form and schedule inform this estimate. It stays fixed during play. Injuries and confirmed lineups are excluded.</p>
            <Link href={`/games/${game.game_id}#prediction-details`} prefetch={false} className="mt-1 inline-flex min-h-[44px] items-center text-[var(--accent-info)] underline underline-offset-4">Prediction details →</Link>
          </div>
        </details>
      </div>
    </>}
  </article>
}
