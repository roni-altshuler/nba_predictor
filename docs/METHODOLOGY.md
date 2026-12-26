# How Hardwood makes and evaluates NBA forecasts

Hardwood estimates the probability that the designated home team wins, including overtime. An away win has the complementary probability. Games, playoff series and season outcomes each have their own model and evaluation. See [Validation](VALIDATION.md) for the prospective evaluation and its limitations.

## Which prediction am I looking at?

| View | Evidence | Timing rule |
| --- | --- | --- |
| Daily slate | [Latest game file](../backend/data/predictions/game_forecasts.json) | The [publisher](../backend/scripts/forecast_season.py) stamps the completed estimates. The [cutoff](PREGAME_CUTOFF.md) requires generation strictly before the listed start and rejects recognized non-pregame statuses. A withheld fixture can still appear without estimates or a price. |
| Accuracy record | [First-call log](../backend/data/predictions/forecast_log.json) and warehouse snapshots | [Scoring](../backend/scripts/score_live.py) selects the earliest saved eligible forecast. Generation must precede both its listed start and the event time in the result. The scorer can use an earlier warehouse entry. It does not check website deployment time. |
| Game review marked **Published** | [Saved pregame calls](../backend/scripts/season_journey.py) | The archive retains the latest eligible Git snapshot generated within 72 hours of the listed start. The [review](../src/lib/review.ts) also checks team identity, the commit against both starts and the 72-hour window against the recorded start. |
| Game review marked **Original** | First-call record | A verified first pick is available when a qualifying later snapshot is missing. |
| **Backtest** | [Historical reconstruction](../backend/scripts/build_history.py) | A rolling fit recreates an estimate from historical data. Rebuilding the archive can change it. |

Keep the original schedule, the provider's recorded event time, forecast generation time, Git commit time and public availability separate. A provider date can move. It cannot certify the opening jump ball. For example, the [first call for game 401910088](https://github.com/roni-altshuler/nba_predictor/blob/8ed011c49ef12252dc95c974b68493cdcca9327d/backend/data/diagnostics/live_record.json) lists 4 December 2026 at 01:00 UTC. The result records 3 December at 01:00 UTC. The forecast predates both. The scorer still calculates lead times and summary bounds from the original schedule. The [ledger](../src/lib/trackRecord.ts) orders results by recorded start.

The [warehouse](../backend/services/data/warehouse.py) identifies a prediction snapshot by fixture, generation time and model version. Identical retries leave it intact. A conflicting payload aborts the batch. The Git log retains one first call per event and cannot reconstruct every intermediate update. See [snapshot tests and recovery limits](FORECAST_PROVENANCE_2026-10.md).

## Schedule, identities and coverage

- The [ESPN client](../backend/services/espn/client.py) queries Eastern calendar dates. Store timestamps with an explicit offset and compare instants in UTC. Deduplicate by event ID. Two teams can play on consecutive nights.
- Season IDs use the year the season ends. For example, 2026–27 is `2027`. The forecast season rolls over in July. Ingestion normally ranges from September through the following July, with a longer window for the 2020 restart.
- The [loader](../backend/services/data/espn_loader.py) maps provider identities to warehouse teams. It rejects placeholder matchups and separates results from nonfinal fixtures. An in-progress event can remain in the schedule. Competition notes can occupy the phase field, so a missing status cannot establish whether play has started.
- Model training covers regular-season, play-in and postseason results between conference franchises. Exhibitions are separate. The [competition filters](../src/lib/competitions.ts) include the Finals within the playoffs. Cup games count toward regular-season standings except the championship. That final can still have a scored prediction.
- [Injury observations](../backend/scripts/track_injuries.py) record changes when the pipeline sees them. A change between observations can go unseen. A box score's starters may appear only after play begins. Current injuries, lineups, trades, player statistics and market prices are outside the pregame model. A missing report leaves availability unknown.

## Pregame model

The [daily workflow](../.github/workflows/daily_forecast.yml) refreshes the warehouse, checks integrity, fits the model and writes JSON. [Next.js](../src/lib/artifacts.ts) and [FastAPI](../backend/main.py) read saved forecasts. Requests for scores, player lines or injuries do not refit the model.

### Team state and features

[Production Elo](../backend/services/ratings/elo.py) starts at 1,500. The expected home score uses the logistic Elo formula with scale 400 and a 50-point home bonus, removed on neutral courts. Updates use K = 20, a diminishing margin-of-victory multiplier and a correction for the winner's pregame rating advantage. Before the season opener, each team retains 60% of its difference from 1,500. The [historical parameter sweep](../backend/data/diagnostics/elo_sweep.json) informs these choices. Home advantage varies across eras, and the same historical games contributed to parameter selection and evaluation.

The [feature builder](../backend/services/prediction/feature_builder.py) processes results in start-time order. It emits 19 features before applying that game's score. The ordered columns include Elo levels and difference, rolling points scored and allowed, net point differential, rest, back-to-backs, games in seven days, pace, season progress, neutral court and a postseason indicator.

- Form uses up to ten games and carries across seasons. Pace averages estimated possessions from box scores. If that estimate is unavailable the model uses the previous game's combined points divided by 2.2 as a proxy.
- Rest is elapsed time capped at five days. The back-to-back flag uses at most 24 hours. For future fixtures, a copy of team state advances dates and season counters across the remaining schedule. Ratings and form stay tied to observed results. This lets an in-progress fixture contribute to later schedule load even when its own forecast is withheld.
- Feature order determines coefficient order. Use the complete schedule for `vectors_for_schedule`. [Training and serving checks](../backend/tests/test_elo_and_features.py) cover feature construction. A constant serving column can indicate missing input even when the names match. Travel, altitude and time-zone shifts remain outside the served vector.

### From points to a win probability

The [margin model](../backend/services/prediction/margin_model.py) fits two ridge regressions on the same features with penalty 1 and an unpenalized intercept. One estimates home points minus away points, the other estimates total points. The residual standard deviations and their correlation are estimated from the training fit.

Let `m` be expected margin, `t` expected total, `s` the fitted margin residual standard deviation and `Φ` the standard normal cumulative distribution function.

- Home win probability is `Φ((m − 0.5) / s)`, clipped to the interval [0.000001, 0.999999]. The half point approximates the integer threshold of a one-point win.
- Expected home and away scores are `(t + m) / 2` and `(t − m) / 2`. The optional discrete score grid excludes ties and scales each side's mass to match its win probability.
- A model-implied prediction interval describes possible outcomes under the assumed residual distribution. It does not measure uncertainty in the estimated probability itself. The fit shares a residual scale across games, even when player availability differs.

## Odds and provider coverage

The [scoreboard loader](../backend/services/data/espn_loader.py) reads the first available `odds` entry. Separately, [historical backfill](../backend/scripts/backfill_odds.py) classifies the summary's `pickcenter` entries. It prefers a recognized sportsbook over consensus, keeps the first equally ranked option and counts unrecognized labels without treating them as prices. It writes the selected line to the result row. Vendor forecasts such as NumberFire, TeamRankings and BPI go to separate snapshots with `before_tipoff = 0`. [Provider tests](../backend/tests/test_backfill_odds.py) cover both DraftKings spellings and unknown labels.

### Provider observations by era

The second column reproduces the **15 August 2026 sample** recorded in the backfill source. It describes responses inspected on that date. The remaining columns independently count games in the [25 December archive](https://github.com/roni-altshuler/nba_predictor/tree/8ed011c49ef12252dc95c974b68493cdcca9327d/backend/data/history). A pair requires both moneyline fields. A spread can coexist with a pair. Neither count establishes when a quote was available.

| Season ending | Sampled summary providers | Games | Moneyline pairs | Spreads |
| --- | --- | ---: | ---: | ---: |
| 2004–12 | None observed | 11,541 | 0 | 0 |
| 2013 | None observed | 1,314 | 0 | 1,240 |
| 2016 | consensus, numberfire, teamrankings | 1,316 | 0 | 1,316 |
| 2019 | numberfire, teamrankings | 1,312 | 917 | 917 |
| 2023 | consensus, teamrankings | 1,320 | 1,320 | 1,320 |
| 2024 | No sample recorded | 1,319 | 0 | 0 |
| 2025 | No sample recorded | 1,321 | 0 | 0 |
| 2026 | DraftKings | 1,322 | 1,065 | 1,070 |
| 2027 through 25 December | No sample recorded | 453 | 453 | 453 |

For example, the 2019 sample contained only vendor forecasts, yet the archive contains 917 moneyline pairs. The archived season files cannot identify the source and capture time for each pair. Missing prices in one feed do not establish that no sportsbook offered a line.

The [market benchmark](../backend/scripts/benchmark_market.py) removes the bookmaker margin from two-sided moneylines using Shin's method by default. Proportional normalization is an alternative and can yield different probabilities. Without a complete pair the benchmark can infer a home probability from a signed spread using `Φ(−spread_home / 13.3)`. The aggregate comparison therefore mixes moneylines and spread estimates.

The daily publisher requires two usable moneylines for a value comparison. The [market calculations](../backend/services/prediction/market.py) include expected value and capped fractional Kelly. The flag uses a fixed two-percentage-point difference from the estimated fair price. This threshold provides no guarantee of calibration or profitability. At the [25 December snapshot](https://github.com/roni-altshuler/nba_predictor/blob/8ed011c49ef12252dc95c974b68493cdcca9327d/backend/data/predictions/forecast_log.json), none of 1,231 first calls carried a moneyline pair. Final archive prices cannot establish a closing price or a price obtainable at prediction time.

## Interpreting the evidence

Binary Brier score is the average squared difference between home probability and the home-win indicator. Log loss penalizes confident errors more sharply. Lower is better for both. Ten-bin expected calibration error weights each bin's absolute difference between forecast and observed frequency by its sample share. Small bins are noisy. The ledger leaves exact 50/50 calls unpicked, while the diagnostic accuracy function assigns half credit.

The [21 December 2026 weekly benchmark](https://github.com/roni-altshuler/nba_predictor/blob/46b364d1c385f4742642eaceae3229246a2ef3b5/backend/data/diagnostics/market_benchmark.json) warmed up on three seasons and refit at 30-day intervals. Across 26,174 reconstructed games the model scored .21077 Brier and the Elo-only comparator .21385. On the same 15,025 games carrying a usable market estimate, model Brier was .21430 and market Brier .20705. Nominal 95% prediction intervals covered 92.99% of margins and 95.58% of totals.

Three limitations affect the interpretation.

1. Training selects earlier starts. A game that started earlier can still be in progress. The last training game's event time cannot establish when its final score was first available.
2. The diagnostic constant home rate uses the evaluation outcomes. A deployable baseline must estimate that rate on earlier data. The weekly bootstrap also resamples individual games, which can miss dependence within a slate.
3. The [separate historical study](../reports/feature_boundary_comparison.json) fits on complete earlier UTC days and scores 11,543 games across seasons ending 2018–26. It reuses inspected history and cannot verify every feature's original availability. The [saved-call evaluation](VALIDATION.md) compares forecasts at their own generation times against earlier-data baselines. Keep each horizon separate.

## Season, series and in-game models

The [season simulator](../backend/services/simulation/season_simulator.py) defaults to 20,000 runs. Each run draws one persistent strength offset per team, converts Elo differences to margins at 28 rating points per point and uses the fitted margin spread. This simpler simulation can disagree with the 19-feature matchup model. Remaining regular-season pairs omit a neutral-site flag. Ties in wins use adjusted Elo and a random tie-break. The simulation approximates league rules and depends on the known schedule. It resolves the play-in and postseason in each run. The win-total slider reports qualification frequencies only for totals with at least 50 simulations.

The [bracket](../backend/services/playoffs/projection.py) greedily assigns distinct teams to likely seeds and [enumerates best-of-seven outcomes](../backend/services/playoffs/series.py) for those first-round pairings. Title probabilities integrate across simulated brackets. A [separate historical series fit](../backend/data/diagnostics/series_model.json) scored .19899 Brier over 300 series versus .20160 for the sample's higher-seed win rate. The reported paired 95% interval for the difference spans zero.

The [in-game research model](../backend/services/prediction/live_winprob.py) uses logistic regression on the lead, time remaining and lead divided by the square root of the remaining fraction. Overtime has a separate fit. The [evaluation](../backend/scripts/benchmark_winprob.py) trained on season 2025 and held out 2026, keeping each game's states together. On 250 games aligned approximately by progress through each sequence, the [reported state-level Brier scores](../backend/data/diagnostics/winprob_benchmark.json) were .1816 for this model and .1589 for ESPN. The curve on a completed game page comes from ESPN. Neither series enters the pregame record.

## Why these basketball assumptions matter

Hardwood inherited a project structure from a soccer forecaster. Its outcome and timing rules differ. An NBA game resolves through overtime, so a binary Brier score and a three-outcome score are on different scales. The [margin model](../backend/services/prediction/margin_model.py) records a historical regular-season margin standard deviation of 13.3 points and a total standard deviation near 18. Modeling the difference and sum lets the same residual distribution drive the forecast and score ranges.

In the [21 December sweep](https://github.com/roni-altshuler/nba_predictor/blob/46b364d1c385f4742642eaceae3229246a2ef3b5/backend/data/diagnostics/elo_sweep.json), the best of 180 settings scored .21510 Brier over 15,904 games from 2015 onward. Holding K at 20 and the home bonus at 50, carryover from .60 through .70, .75, .80, .90 and 1.00 gave scores of .21510, .21522, .21535, .21552, .21597 and .21659. Apply the season transition once. The observed home win rate fell from 60.80% in 2004–09 to 54.93% in 2024–26. The fixed home bonus is a compromise across eras.

The [geography experiment](../backend/data/diagnostics/ablation.json) used 25,749 historical games. Removing travel distance, altitude change and time-zone shift together changed Brier by −.000016, inside the study's ±.0004 threshold. Historical residuals of +1.22 points in Utah and +1.14 in Denver motivated the experiment. They cannot establish a causal advantage for a specific matchup.

Order results by event time and ID. Keep distinct event IDs on consecutive days, reject team placeholders, and remove a played fixture from the pending schedule when filing its result. A nonfinal label on an expired unneeded playoff game must not extend the schedule. Historical IDs 401161490, 401161528, 401161530 and 401161536 have flagged time or venue anomalies around the 2020 interruption. Preserve those outcomes and treat their timing cautiously.
