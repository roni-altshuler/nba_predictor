# Hardwood<img src="docs/assets/hardwood.png" width="40" height="40" align="left" alt="Basketball with three connected data points">

Before tipoff, Hardwood estimates each NBA team's chance of winning. The record grades the first eligible prediction for each game.

[Demo](https://nba-predictor-iota.vercel.app/) &emsp; [Track record](https://nba-predictor-iota.vercel.app/accuracy) &emsp; [Results](https://nba-predictor-iota.vercel.app/results)

## Upcoming games

Open **Forecasts** for the next listed tip, saved estimates, UTC times and source freshness. Shared dates stay selected. The demo may lag this revision. [Forecast timing](docs/PREGAME_CUTOFF.md)

## How to read the record

**2026–27 · 25 Dec 2026, 17:31 UTC**

Hardwood picked **273 of 453 winners (60.3%)**. Another 778 first picks were awaiting results. The demo uses a separately released snapshot. Collector updates on GitHub do not automatically refresh it.

A 70% forecast should win about seven times in ten over many similar games. We measure probability error with the Brier score, where lower is better. First picks scored **0.2380** against **0.2393** for a simple Elo baseline. Ten weeks of games leave the difference inconclusive.

A review can show a later estimate without changing the first pick. On 25 December the demo labeled a late Spurs–Knicks update as pregame. The code here keeps that matchup visible and withholds the late estimate. Later estimates never replace the first pick.

[Snapshot](https://github.com/roni-altshuler/nba_predictor/blob/8ed011c49ef12252dc95c974b68493cdcca9327d/backend/data/diagnostics/live_record.json) &emsp; [Validation](docs/VALIDATION.md) &emsp; [Cutoff rules](docs/PREGAME_CUTOFF.md)

## How it works

Python fits ridge regressions for scoring margin and total points using team ratings, recent form, rest and schedule context. The margin distribution gives each team's win probability. Season simulations estimate playoff and title chances. Next.js reads saved forecasts from JSON. Completed games can show saved team totals even when the player feed omits them.

ESPN supplies schedules, results and available game details. Player box scores and injury reports can be missing. The pregame model excludes injuries and confirmed lineups. Archived odds lack verified observation times, so a historical price cannot establish what was available when a pick was made.

[Model and sources](docs/METHODOLOGY.md) &emsp; [Project guide](docs/PROJECT_GUIDE.md)

## Run locally

Use Node.js and npm from the repository root. CI uses Node 20. The committed forecasts are enough to browse the app.

```sh
npm ci
npm run dev
```

[Open localhost on port 3000](http://localhost:3000/)

## Test and build

Run the frontend checks after installing dependencies. For the backend, use a Python 3.12 virtual environment.

```sh
npm test -- --ci --runInBand
npm run lint -- \
  --max-warnings 0
npm run typecheck
npm run build

python3 -m pip install \
  -r requirements.txt
python3 -m pytest \
  backend/tests/ -q
```

[Browser checks](docs/PROJECT_GUIDE.md#browser-checks) &emsp; [Explorer plan](docs/GAME_EXPLORER.md)

## License

The [two dated roster snapshots and 2026 Finals tables](docs/REAL_DATA.md#sources-and-reuse) adapt material by Wikipedia contributors under CC BY-SA 4.0. Other third-party data and artwork have separate terms. Forecasts are estimates and do not constitute betting advice.

[MIT license for the project code](LICENSE)
