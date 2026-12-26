# Hardwood project guide

Start with the [README](../README.md) for installation. The [model and data reference](METHODOLOGY.md) describes the calculations and providers. [Validation](VALIDATION.md) explains the record, holdouts and limitations. The [game explorer](GAME_EXPLORER.md) is a proposal.

## Browse a season

- **Today and Games** use Eastern dates. Open the outlook on an eligible game, its matchup or the weekly calendar. Date and franchise filters travel in the URL. A withheld matchup can still link to the reason the forecast is unavailable. Scores can update independently. See [daily browsing](SLATE_BROWSING_2026-10.md), [homepage checks](HOME_SLATE_2026-10.md) and the [cutoff](PREGAME_CUTOFF.md).
- **Forecast Lab** at `/lab` supports following a franchise, close games, shared matchups and adjustable score ranges. A single-game scenario is hypothetical. The page reads saved probabilities and shows forecast timing and model evidence.
- **Results** at `/results` starts with the latest season. Try `/seasons/2024/games?competition=cup&team=LAL` for the Lakers' 2023–24 Cup games. The season key is the end year. Cup and regular-season filters overlap except for the championship. Finals also appear in the playoffs. Play-in, preseason and All-Star have separate filters. Exhibition games show results only.
- **Game reviews** distinguish a later saved forecast, the original pick and a historical estimate. Look for the period score selector, recent meetings, form, injuries, team totals, available player lines and ESPN's win probability chart. Coverage varies by game. The accuracy page grades first picks separately. See [how a review selects a call](../src/lib/review.ts).
- **Franchises** have rating histories, team schedules and head-to-head comparisons across 870 ordered pairs of 30 teams. Filter schedules by Eastern month and venue, reveal more games and follow a game back to its day. The [schedule guide](TEAM_SCHEDULE_2026-10.md) describes bookmarkable filters, projections and timestamps.
- **Playoffs** at `/playoffs?team=POR` opens Portland's path. Conference race ranks use simulated qualification after the play-in. They can differ from regular-season seeds. The win-total control shows outcomes conditional on a final win count, hiding groups with fewer than 50 simulations. Changing the control does not cause a different outcome. The bracket enumerates first-round series for a projected field. Completed series have their own pages.
- **History** starts in 2003–04. The first three seasons provide training data. Standings, results and available series use season-specific files. The upset boards rank reconstructed probabilities, archived prices or comebacks. Title paths labeled as replays are reconstructions. At the December snapshot the [history directory](../backend/data/history) included 2024, 2025 and 2026 title replays and the current series.

## Compare players and teams

A player link uses `/players/espn/[id]?game=[event]&team=[espn-team]`. The event and team give the player line its context. Where available, profiles show the reported team name, jersey and position beside a separately normalized franchise name. Historical teams can have different names today. A missing reported name stays missing. A profile without a game explains what context is needed. Player cards use initials or jersey fallbacks. The [dated NY and SA roster snapshots and five 2026 Finals recaps](REAL_DATA.md) are separate from ESPN profiles. The project has no verified portrait coverage, league-wide live rosters, season averages or career database. See [profiles](PLAYER_PROFILES_2026-10.md).

On a completed game, expand **Compare player lines** to compare two players from the same available summary. Swap, open a profile or share the selection. Reported shooting strings and true zeros stay intact. Missing cells and a reason for sitting out are distinct. At least two usable identities are needed for a comparison. The underlying box score can still be useful with fewer players. These observations describe one game and make no adjustment for pace, role or opponent. See [comparison checks](GAME_COMPARISON_2026-10.md).

**Team trends & shooting** compares each franchise with its opponents over the last five or ten earlier games that season or a prior-season reference. Effective field-goal percentage, three-point attempt share and free throws per 100 field-goal attempts use summed valid counts. Each metric has its own denominator and coverage. The selected game and equal or later starts are excluded. Gaps remain visible. This is reconstructed context and contributes no new estimate of talent, shot quality or pregame probability. See [shooting calculations](SHOOTING_CONTEXT_2026-10.md).

## Code and data flow

Hardwood shares a starting architecture with [the soccer project](https://github.com/roni-altshuler/soccer_predictor). Each sport needs its own targets, baselines and season rules. This repository keeps the NBA product and its data pipeline together.

| Area | Responsibility |
|---|---|
| [Provider client](../backend/services/espn) and [data services](../backend/services/data) | ESPN ingestion and SQLite. Keep completed and scheduled games separate. The warehouse is outside Git. |
| [Ratings](../backend/services/ratings) and [prediction](../backend/services/prediction) | Elo, chronological team features, margin and total regressions, probabilities, price comparisons and scoring. |
| [Simulation](../backend/services/simulation) and [playoffs](../backend/services/playoffs) | Season paths, play-in qualification, seeding and series enumeration. |
| [Forecast services](../backend/services/forecast) and [scripts](../backend/scripts) | Versions, publication, validation, season history, first calls and diagnostics. |
| [Saved artifacts](../backend/data) | Predictions, history and diagnostics read by [Next.js](../src/lib/artifacts.ts) and optional [FastAPI](../backend/main.py). |
| [Pages](../src/app), [components](../src/components) and [readers](../src/lib) | Schedule and archive views, evidence, charts, bracket, API routes and social cards. |

Next.js serves the saved pregame forecasts without a running Python service. Game and player views can still query ESPN for optional context. The [summary reader](../src/lib/espn.ts) caches successful archived summaries and places an eight-second limit on provider requests. A failed summary should leave scores and saved picks readable. On a completed competitive game, the [team table](../src/lib/teamTotals.ts) checks both teams separately from the player lines. Missing or conflicting summary totals can fall back to a validated pair of stored box scores. The [explorer plan](GAME_EXPLORER.md#phase-1--reliable-team-comparisons) covers the evidence and remaining work.

## Browser checks

After a production build, run `npm start -- -H 127.0.0.1 -p 3249`. In a second terminal, run the following with Playwright's Chromium installed or set `QA_BROWSER` to the path of a compatible local Chromium binary.

```sh
node scripts/season_journey_audit.mjs
```

The [script](../scripts/season_journey_audit.mjs) supports `QA_BASE` and `QA_OUT` for another local server and screenshot directory. It covers mobile and desktop under reduced motion, filters, quarter control, postseason and selected accessibility scans. Confirm the selected destination and the visible content after Back. Check Tab and Shift+Tab with More open, Escape return, 320 px width and short landscape screens separately. The season script alone cannot establish those behaviors.

The [theme notes](THEME_JOURNEY_2026-10.md) and [static background change](STATIC_BACKGROUND_2026-10.md) document walnut surfaces, cream team schedules, orange navigation, link underlines and numeric text alongside color. The former animated court and its preference control were removed. The route hydration regression test distinguishes a valid replay from an actual mismatch. Historical checks describe their own revision. Consult [the current CSS](../src/app/globals.css) for shipped values.

## Collector and website freshness

The [Git deployment gate](../vercel.json) disables automatic Vercel builds. Daily Forecast and Weekly Benchmark still run independently in GitHub Actions. A new commit can change what you see in this repository while the demo continues to serve an older snapshot. The site reads bundled JSON. Its optional live score strip can be newer than the saved forecast.

For an intentional refresh, verify the exact commit, the [last successful ingestion](../backend/data/diagnostics/ingestion_status.json) and the append-only first picks. Check hosting allowances and a recoverable production deployment before approving a release. Verify the released SHA, the production aliases and the visible record afterward. [Health](../src/app/api/health/route.ts) returns 503 for missing artifacts or unhealthy ingestion. [Freshness](../src/lib/ingestion.ts) expires more than 36 hours after ingestion, regardless of deployment time. Redeploying old data cannot make it fresh.

## Developer operations

Browsing and local regression tests use the committed artifacts. Restoring the warehouse and publishing data are separate operations. The reference below describes existing entry points for maintainers. They can fetch data or replace generated files and require appropriate source permissions, an isolated working copy and a recovery plan.

1. The [daily job](../.github/workflows/daily_forecast.yml) restores the release warehouse. A download or decompression failure stops the run. The manual full rebuild option cannot recover every previous prediction. The [restore regression](../backend/tests/test_warehouse_restore_workflow.py) uses mocked downloads and Bash.
2. The [warehouse builder](../backend/scripts/build_warehouse.py) handles ingestion. The [odds backfill](../backend/scripts/backfill_odds.py) processes historical observations separately. [Integrity checks](../backend/scripts/validate_warehouse_integrity.py) precede fitting. The [market benchmark](../backend/scripts/benchmark_market.py) measures a historical replay.
3. The [season publisher](../backend/scripts/forecast_season.py) normally runs 20,000 simulations. [History](../backend/scripts/build_history.py), [title race](../backend/scripts/title_race.py), [season journey](../backend/scripts/season_journey.py), [live scoring](../backend/scripts/score_live.py) and [injury changes](../backend/scripts/track_injuries.py) have distinct outputs. The journey uses the previous committed slate and current projections. Its `--backfill` mode reads a full Git history and reconstructs eligible saved calls without refitting the model.
4. [Rehearsal](../backend/scripts/rehearse.py) and [ablation](../backend/scripts/ablate_features.py) test the publishing path and feature groups. The [history-window experiment](../backend/scripts/experiment_history_window.py) and [boundary comparison](../backend/scripts/compare_feature_boundary.py) are offline studies. The [September audit](IMPROVEMENT_AUDIT_2026-09-18.md) covers the rejected window change and repairs for season-opener Elo and future schedule load. Older forecasts remain frozen.

Next.js and the matching lint configuration are pinned at 15.5.27 in this revision. [October maintenance](NEXT_MAINTENANCE_2026-10.md) and the [quality roadmap](QUALITY_ROADMAP_2026-10.md) record earlier work. Dependency advisories, source permissions, deployment headroom and rollback readiness require a fresh check before a release.

## Release acceptance

A release remains open until a signed-out visitor can reach the approved production artifact and use the advertised features on desktop and mobile.

1. If listed, start with the [portfolio](https://www.ronialtshuler.com/projects#nba_predictor). Follow its repository link. Test GitHub About → Website and the rendered README → Demo independently, plus Track record and Results. Verify their final destinations and the visible content at the [canonical site](https://nba-predictor-iota.vercel.app/). Check the page and share metadata URLs and image responses.
2. Match the serving alias, deployment ID, tested source SHA and artifact fingerprints. Reconcile the season, ingestion health and age, forecast generation, published grades, pending counts and withheld estimates with those exact artifacts. Check release-specific features and missing-data states, including keyboard navigation and phone layouts.
3. Record the UTC check time, paths, redirects, browsers, results and any remaining gaps. Correct stale public metadata at its source under the applicable authorization. Retest affected links. A merged commit or a successful build alone cannot verify the public release.
