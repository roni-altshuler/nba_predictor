# Forecast validation

The public record answers a specific question. How often did the first eligible pick saved for a game win, and how close were its probabilities to the results? The later pregame estimate, historical replay and in-game curve answer different questions.

## Saved picks through 25 December 2026

At [17:31:38 UTC](https://github.com/roni-altshuler/nba_predictor/blob/8ed011c49ef12252dc95c974b68493cdcca9327d/backend/data/diagnostics/live_record.json), all 453 settled competitive games had an eligible first pick. The model picked 273 winners. Another 778 first calls awaited a result. This page fixes the evaluation at [8ed011c](https://github.com/roni-altshuler/nba_predictor/tree/8ed011c49ef12252dc95c974b68493cdcca9327d) so the [current record](../backend/data/diagnostics/live_record.json) can change without changing this comparison.

| Prediction on the same 453 games | Correct | Brier | Log loss | Calibration error |
|---|---:|---:|---:|---:|
| First saved pick | 273 | .23802 | .67097 | .05424 |
| Simple Elo at first prediction | 274 | .23926 | .67492 | .06869 |
| Last eligible estimate within 72 hours | 290 | .22147 | .63263 | .05563 |
| Simple Elo at later prediction | 280 | .22874 | .64971 | .07498 |
| Prior season's home win rate | 228 | .25268 | .69855 | .05191 |
| Always 50% | — | .25000 | .69315 | .00331 |

For each game, let `p` be the home win probability and `y` be 1 for a home win or 0 for a loss. Brier score averages `(p − y)²`. Log loss averages the negative natural log of the probability assigned to the winner. Both reward accurate probabilities. Exact 50% calls have no pick in this comparison but contribute to both scores.

Calibration error averages the absolute gap between forecast and observed home win rates across ten equal-width probability bins, weighted by the number of games. A constant forecast can be well calibrated overall while telling two matchups apart poorly. The first calls averaged 53.85% home against 50.33% observed. In the 60–70% bin, 85 first picks averaged 64.83% home and 54.12% of home teams won. Treat small groups cautiously.

## What the differences support

We paired model and Elo errors on each game, then sampled entire weeks with replacement. The numbers below give the mean model Brier score minus the comparator's score and an exploratory 95% interval. Negative differences favor the model.

| Comparison | Difference | 95% interval |
|---|---:|---:|
| First pick vs Elo | −.00123 | −.00526 to +.00257 |
| First pick vs 50% | −.01198 | −.03026 to +.00829 |
| First pick vs prior home rate | −.01466 | −.03250 to +.00441 |
| Later estimate vs Elo | −.00726 | −.01348 to −.00153 |

The first-pick intervals include zero. The later estimates look promising over this window. Only ten partial or complete weeks contribute. Resampling assumes exchangeable weeks and misses variation across seasons. The two horizons differ in model versions and lead time. The first picks span four versions with a median lead of 2,193.85 hours. Later estimates span 61 versions with a median lead of 6.92 hours. Comparing them cannot isolate the value of waiting.

## Reconstructing the comparison

1. Use full, first-parent Git history through the pinned revision. Join [logged picks](../backend/data/predictions/forecast_log.json), [saved later calls](../backend/data/history/pregame_2027.json), [results](../backend/data/history/season_2027.json) and [grades](../backend/data/history/record_2027.json) by event ID. Check teams, scores and season. Require generation no later than commit and commit strictly before both the listed start and the recorded start. Check the 72-hour window on later calls. Compare both horizons on exactly the same outcomes.
2. Check that earlier first calls retain identical field values when the log grows. The four additions were 1,200, 26, 4 and 1. For 422 settled games an earlier slate contained the same probability before the durable log. Those original slates also lacked a training cutoff. A Git timestamp cannot prove public delivery, the actual jump ball or source availability.
3. Freeze the prior at [1,322 games available before the first log](https://github.com/roni-altshuler/nba_predictor/blob/ac01b8ed21df6a64d34a6e32296c946904e64414/backend/data/history/season_2026.json). The prior home rate was 55.52%. Start the winner-only Elo comparator at 1,500. Use K = 20, a 400-point logistic scale, a 50-point home bonus except at neutral sites and 75% carryover toward the new season. Update each side by equal and opposite amounts. This simple comparator differs from [production Elo](METHODOLOGY.md#team-state-and-features).
4. For each forecast generation, use the last result archive committed strictly earlier. Admit only games on earlier Eastern dates. Batch each date's changes using ratings from before that day. This rule can leave Elo less current than the production model. Do not tune on the scored games.
5. Group paired game losses into Monday-start weeks in America/New_York. Draw ten weeks with replacement 10,000 times using Python's random seed 20261225. Divide the sum of sampled differences by the number of sampled games. Sort the results and retain zero-based positions 250 and 9,749. Round only for display.

### Time and price checks

Across 136 slate revisions, 16 games had estimates generated at or after the listed start. None entered either scored series. Separately, 16 first picks and two later picks had schedule changes relative to recorded starts. The report's lead time and date bounds still use the listed time. This explains why the [3 December report](https://github.com/roni-altshuler/nba_predictor/blob/a4f9915f6ff5a0c2b73281f6ec6d5171fbcb3add/backend/data/diagnostics/live_record.json) extended into 4 December. Games 401910085 and 401910088 moved earlier. No grade required changing. See [cutoff rules](PREGAME_CUTOFF.md).

No first pick included a two-sided moneyline. The final archive supplied both prices for all 453 games. Removing the bookmaker's margin with Shin's method gave .20954 Brier and .60460 log loss for those archived prices. Their observation times remain unknown. A prospective market comparison requires timestamped prices available before the same decision deadline.

## Historical checks

The [21 December benchmark](https://github.com/roni-altshuler/nba_predictor/blob/46b364d1c385f4742642eaceae3229246a2ef3b5/backend/data/diagnostics/market_benchmark.json) includes 26,174 historical predictions. The model reached .2108 Brier, 66.4% accuracy and .0110 calibration error. Elo reached .2139, 66.1% and .0423. The figures below use distinct paired samples. Margin uses a spread and total uses a posted total. Values are mean absolute errors in points.

| Target | Paired games | Model | Market | Model minus market |
|---|---:|---:|---:|---:|
| Margin | 15,025 | 10.22 | 9.91 | +.31 |
| Total | 8,643 | 15.19 | 14.43 | +.76 |

Nominal 50%, 80% and 95% intervals covered 49.0%, 78.1% and 93.0% of historical margins and 52.0%, 81.5% and 95.6% of totals. Those are outcome intervals. Future coverage may change.

Of 161 historical refits, 31 admitted a prior game's start only 30 minutes earlier. Its final score may still have been unknown. A [separate sensitivity study](../reports/feature_boundary_comparison.json) using earlier UTC days scored .21632 against .21887 for simple Elo over 11,543 games ending in 2018–26. The week-grouped Brier difference was −.00255, with an interval from −.00354 to −.00156 over 306 weeks. These seasons had already been inspected. The study assumes prior results were available and uses historical venue flags as recorded later.

The [in-game experiment](../backend/data/diagnostics/winprob_benchmark.json) trained on 2025 and tested on 2026. Its score-and-clock model scored .1665 Brier across 438,822 states in 1,326 games. In the 250 games aligned to ESPN by approximate progress through each sequence, ESPN scored .1589 Brier and 75.69% accuracy against .1816 and 70.60% for the research model. States within one game share an outcome. An approximate match cannot assign a change in win probability to a particular play.

For the next evaluation, freeze a version and a decision horizon before scoring. Record first-observed inputs, completed forecasts, deployment and subsequently observed results separately. Hold out future dates together, keep games grouped, report coverage and abstentions by competition, and retain every earlier first pick.
