# Pregame cutoff

A fresh file can contain a game that has already started. The schedule may still be needed for rest, season simulations and confirmed scores.

## What the reader sees

The homepage, daily slate and weekly calendar keep the matchup and link to the game. If its estimate missed the cutoff, the game explains that this update has no eligible forecast. A confirmed score can still appear. The withheld detail page suppresses the separate ESPN live probability as well. Forecast Lab, price comparisons and forecast counts use only eligible estimates. After a result enters the archive, the review and first-call record follow their existing evidence rules.

## Publication and API contract

- The Python publisher timestamps the completed game estimates after season simulation. Generation must be strictly earlier than the listed start. A tie fails. Both instants need a valid date, seconds and an explicit UTC offset. The comparison preserves microseconds.
- Known active, completed and abandoned status labels also exclude the estimate. Competition notes such as NBA Finals do not override the clock. Older files without a status still use the same time rule. The boundary operates on normalized data. The [provider loader](../backend/services/data/espn_loader.py) can substitute a competition note for a status or interpret an unzoned value as UTC. A future listed start alone cannot rule out an early start or a delayed update.
- Only eligible estimates enter the prediction and price snapshots, daily first-call log and forecast counts. Existing first calls stay immutable. Fixtures without a reliable time or identity do not enter the schedule.
- Next.js /api/v1/games and /api/v1/courtside and FastAPI /v1/games apply the same boundary to existing files. The games array contains forecast rows. The separate withheld array contains schedule fields and team identity only. It excludes probabilities, projected scores, prices and Elo. An explicit withheld entry takes precedence over a conflicting prediction. FastAPI returns schedule fields alone for a withheld game ID. Clients should check for prediction fields before rendering an estimate.
- Generation, commit, deployment and the opening jump ball are distinct events. The generation check cannot certify when a visitor first saw a prediction. The near-tip archive separately checks commit time. The recorded result time comes from the provider's event date. Keep the original advertised time when a schedule changes.

## Reproduction

[Game 401909097 in the 25 December snapshot](https://github.com/roni-altshuler/nba_predictor/blob/8ed011c49ef12252dc95c974b68493cdcca9327d/backend/data/predictions/game_forecasts.json) was listed at 17:00 UTC. The 17:31:14 UTC update marked it in progress. From this snapshot, 777 of 778 rows are eligible, one is schedule-only and the saved record remains 273 correct first calls out of 453. A later daily refresh will change these totals.

Run the backend cutoff suite and frontend tests with installed dependencies. No warehouse download is needed.

```sh
python3 -m pytest backend/tests/test_pregame_cutoff.py -q
npm test -- --ci --runInBand
npm run lint -- --max-warnings 0
npm run typecheck
npm run build
npm start -- -p 3249
```

With that local production server running, run `node scripts/season_journey_audit.mjs` in a separate terminal. QA_BROWSER can point to an installed Chromium executable. On the pinned data, open the first game from the homepage, inspect the explanation and follow Model record. Return to Games, select Boston and verify that the eligible Miami matchup opens with forecast details. Check both feeds for the absence of the late estimate.
