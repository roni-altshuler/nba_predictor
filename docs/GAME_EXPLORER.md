# Completed-game explorer

**Proposal · 26 December 2026.** Keep the experience on `/games/[id]` in this repository. Start with one question a fan can answer from the archive today. **Which quarter changed the lead, and how did the teams shoot over the whole game?** A box score shows what each team did. An event sequence is required to say when individual plays happened.

## Phase 1 — Reliable team comparisons

**Current code.** A competitive game can have player lines without team totals. In the December 25 snapshot, the [synthetic comparison fixture](../scripts/qa/game_comparison_fixture.cjs) for game `401859967` produced a table with headers and no rows, even though turning the provider off showed eight stored counts. This is a regression case. It does not measure how often the provider returns incomplete data.

The [game page](../src/app/%28app%29/games/%5Bid%5D/page.tsx) now selects one team table independently of the athlete lines. [The resolver](../src/lib/teamTotals.ts) checks provider IDs against season standings. If a valid stored pair is available, summary totals must cover the comparable shooting, rebound and assist counts. The stored pair requires eight nonnegative integer counts per team, coherent shooting totals and points that reconcile to the final. Conflicting provider totals are omitted. Real zeros remain visible. Player comparisons use the same summary request. See the [regression tests](../src/__tests__/components/gameTeamTotals.test.tsx).

**Follow-up.** Add a compact table of period score, running score and lead to [GameReview](../src/components/forecast/GameReview.tsx). For `401910186`, Golden State trailed the Clippers 72–89 after three quarters, won Q4 37–25 and lost 109–114. The archive proves a 12-point net change in Q4. It says nothing about uninterrupted scoring runs inside that quarter.

### Archive coverage

The [pinned history files](https://github.com/roni-altshuler/nba_predictor/tree/8ed011c49ef12252dc95c974b68493cdcca9327d/backend/data/history) cover 24 season end years from 2004 through 2027. A count across `season_*.json` found 30,106 unique competitive games. All 453 results at the 2027 snapshot passed the following regulation-quarter and team checks.

| Check | Archive result | Required behavior |
|---|---:|---|
| Four regulation scores per side | 30,104 | For 250302002 and 250311011 show the final with period data unavailable. |
| Both team boxes present | 29,075 | For 1,031 missing pairs, keep the result and available quarters. |
| Both boxes pass the eight-field and final-score checks | 29,074 | For 401704652, counts imply 91–97 while the final is 103–105. Keep the final and flag the discrepancy. |
| Multiple overtimes | 246 | For 401909977, regulation ended 121–121 and the final was 140–144. Show 19–23 for both overtimes combined. Do not split those points between OT1 and OT2. |

## Phase 2 — Rights and event quality

Work with small synthetic fixtures while rights are unresolved. No additional feed, hosted service, import job or parser dependency is part of this plan's first change.

- The [pbpstats package](https://github.com/dblackrun/pbpstats) is a parser candidate. Its [MIT license](https://github.com/dblackrun/pbpstats/blob/main/LICENSE) covers software and documentation. Retain Darryl Blackport's notice and permission terms with any covered redistribution. The [parser documentation](https://pbpstats.readthedocs.io/en/latest/) describes possession boundaries, inferred lineups, shot zones and event repairs. [Issue 62](https://github.com/dblackrun/pbpstats/issues/62) reports a schema problem. Verify a pinned version against permitted fixtures before adoption. No hosted API, rate guarantee or right to redistribute the underlying feed was established.
- [NBA.com terms, section 9](https://www.nba.com/termsofuse) restrict the covered statistics, including use for archived play-by-play and regularly updated databases. They also have attribution and use restrictions. [ESPN's terms page](https://support.espn.com/hc/en-us/articles/360035445091-Terms-of-Use) directs readers to [Disney's U.S. terms, section 2](https://disneytermsofuse.com/english/), which restrict automated extraction and reuse. The applicable region, endpoints and any separate grants need review. A public endpoint, a derived chart or an open-source parser cannot settle that question.
- Before obtaining real events, record the source, permission evidence, allowed fields and uses, attribution, retention, caching, correction and removal rules. Check ingestion, model use, public display and redistribution separately, including existing provider use. Without suitable rights, keep the event work local and synthetic. Retain the team comparison as a standalone milestone.

**Offline contract.** Start with two synthetic games, one regulation and one with two overtimes. In a separate offline module, map each allowed event to league, season end year, competition and round, provider, event ID, revision, play ID, numeric sequence, period, remaining clock, score before and after, action, team and player roles. Include original order, correction references, source time, observation time and parser version. Preserve absent fields. Never join by team abbreviation, wall time or a shared game clock alone.

Test same-clock shots and rebounds, free-throw trips, reviews, rescinded baskets, technical points, duplicate IDs, swapped teams, missing periods and equal timestamps around substitutions. Preserve original and corrected revisions. Require final and period scores to reconcile, monotone event order within a period and no double-counted scoring event. Quarantine irreconcilable sequences. Keep earlier independently verified views available.

## Phase 3 — Plays, runs and momentum

Show events in reading order. A period control, team selector, player selector and action filter operate on one game's data. Reset and Back must restore the selected period, event and visible content. Show how many events each selection covers.

- **Runs.** Build maximal uninterrupted scoring sequences on the complete corrected game before filtering. A run ends on an opponent point or game end. Count credited free throws. Non-scoring events leave the run open. Mark a period break when a run spans it. Display runs of six points or more by default, with first and last scoring events. This threshold is a display choice. A filter can hide a run but cannot create one by hiding an opponent basket.
- **Assisted scoring.** Link a credited assister to the scorer on a verified made basket. Show participants, score, time and source play. Unknown assist status stays unknown. Team assists, adjacent events and player co-presence cannot recover every pass, touches, ball movement, shot paths or tracking coordinates.
- **Momentum.** Start with the verified lead by event. Keep the [ESPN win probability curve](../src/components/charts/WinProbabilityChart.tsx) separately attributed and retrospective. Check the payload event ID and map points using unique play IDs. Show changes in percentage points only across matched adjacent observations. Break lines at gaps and never infer causation. The [clock-and-margin extraction](../backend/scripts/build_winprob.py) collapses distinct plays at the same state. It cannot serve as the event log.

## Phase 4 — Possessions, shots and lineups

Enable each feature only when its own coverage and reconciliation checks pass.

| View | Evidence and acceptance criteria |
|---|---|
| Possessions | Reconstruct team control, defensive rebounds, turnovers, free-throw completion, retained possession, jump balls and period endings. Offensive rebounds continue the possession. Account for technical and and-one sequences explicitly. Validate against hand-labeled fixtures. Leave ambiguous boundaries unassigned and withhold per-possession comparisons for incomplete spans. |
| Shot chart | Require attempts, make/miss outcome, documented units, origin, orientation and basket direction. Validate bounds and two/three-point classifications. Plot original court geometry with distinct make and miss shapes, a text list and a count of located attempts over all attempts. Show known zones alone if coordinates are unavailable. Never invent a location. |
| Lineup stints | Require a period-start five for each side and ordered substitutions. Apply same-clock changes as a group at the correct event boundary. Validate five distinct active players per side, no negative durations and five times elapsed time per team over covered minutes. Mark gaps through the next trusted reset. A final starter flag alone cannot establish a stint or pregame knowledge. |
| Combined filters | Intersect team, period, player role and verified lineup. Distinguish “involved in play” from “on court”. Show sample size, time, possessions and unknown intervals. Keep possession and run boundaries from the unfiltered timeline. Compare equivalent denominators and avoid claims about player impact. |

## Interface and motion

The [app catalogue](https://21st.dev/community/apps) and [component catalogue](https://21st.dev/community/components) informed the separation of navigation, filters and detailed evidence. The [design specification approach](https://www.getmd.design/) informed the token format. These proposals extend [Hardwood's current styles](../src/app/globals.css). No third-party screen, template, code or asset is needed.

Keep the game score and quarter selector above a flat walnut panel. At 960 px and above place a two-column team table and a play list beside the selected chart. Below that width stack score, controls, text summary and chart above a single event list. Use original half-court lines only inside a shot view. Keep data legible without team colors or logos. Avoid glass effects, glowing edges, moving backgrounds and autoplay.

| Proposed token | Value | Role |
|---|---|---|
| `--game-floor` / `--game-row` | `#17100A` / `#2C2015` | Panel and selected row |
| `--score-ink` / `--clock-ink` | `#FDF6EE` / `#B5A796` | Scores and timestamps, 17.57 and 8.01 contrast against the panel |
| `--home-mark` / `--away-mark` | `#87CEC6` / `#EDCC87` | Solid circle and dashed diamond with team labels, 10.47 and 12.19 against the panel |
| `--court-rule` / `--possession-focus` | `#9D826A` / `#F08A4F` | Court markings and 3 px focus ring with 2 px offset, 5.23 and 7.58 against the panel |
| `--play-gap` / `--play-target` | 8 px / 44 px | Spacing unit and minimum control dimension |
| `--play-feedback` / `--play-detail` | 100 ms / 150 ms | Selection emphasis and one opacity transition with ease-out. Both become zero under reduced motion. |

Use the existing Barlow Condensed for the score, DM Sans for labels and tabular digits for time and totals. Keep body text at 16 px and chart labels at least 14 px. Separate marks from overlapping court lines with a solid floor-colored outline. Never rely on home and away hues alone. Preserve a visible current event and a keyboard-readable table. Selection changes must not move focus or animate the score. On explicit navigation, focus the destination above the fixed bar and announce only the selected event and count.

## Delivery and release checks

- Keep forecast generation offline. Treat event views as read-only consumers. No event import, later score, chart state or correction may change the original ledger, stored forecasts, prices or model training. Compare all saved files byte for byte before and after a game visit.
- Render the first comparison from the already loaded game. For a future permitted feed, serve a small versioned index for that game on demand, then the selected period, for example `/events/v1/nba/2027/{provider}/{game}/{revision}/p2.json`. Include coverage flags, matching version, counts, prior score and boundary state for cross-period runs, possessions and lineups. Keep an older revision valid until its replacement is verified. Reject mixed versions. Cache within the permitted retention period. Cancel stale requests when games change. Use local filters after loading. Do not prefetch a season, poll during a review or add recurring builds.
- **Proposed budgets.** Add zero requests to the existing team comparison. The pre-change local build reported 165 kB first-load JS on the game route and 164 kB on the homepage. Allow at most 5 kB extra on the game route and none on the homepage with the same build tool. Defer event code until opened and cap it at 25 KiB compressed. Target 4 KiB compressed for an index and 40 KiB per period. Keep filter-to-paint below 100 ms at p95 across 30 interactions on a 390 px viewport at 4× CPU slowdown. Record cache-cold and warm results. Measure these targets locally. Hosting allowances remain unverified.
- **Browser matrix.** Start at Results and select a game. Exercise 320, 390, 768 and 1440 px, short landscape, 200% zoom, keyboard only and reduced motion. Verify visible focus, radio arrow keys, Enter, Escape, Tab containment in a modal, Back/Forward, copied URLs and focus return. Check the rendered heading and selected data as well as the URL. Test denied, empty, corrupt and partial responses. Provide text alternatives and perform a screen-reader pass before release.
- **Release checks.** Recheck narrow-screen overflow, keyboard focus through More and Back from a game to the correct ledger row. Verify data rights and hosting headroom, run the full tests, lint, typecheck and build on the exact release commit and retain a tested rollback that preserves all newly saved calls.
