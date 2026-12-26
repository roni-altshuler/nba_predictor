# Historical game centre

## What readers can check

On the 2026–27 home page, follow **Players** to a roster for New York or San Antonio. The list shows the coach, player names, jersey numbers, positions and two-way designations on the stated date. Team pages separate the season in progress from the last completed regular season. Point differential is per game. Results use Eastern dates and the venue recorded for that game.

Follow **Game leaders** to the 2025–26 Finals at `/games/401859967#player-box-scores`. Switch between Games 1–5. The five recaps include points, assists and rebounds leaders, including ties, on both teams. The full ESPN player table depends on a separate provider response. If it is absent the recap and valid stored team lines remain available.

**Full series** covers all five games through June 13, including later results if viewing an earlier game. Each team had five players who started all five games. Every other listed participant recorded zero starts. Participation counts do not identify five-player combinations during play. The tables exclude people with no recorded appearance in the series. Their absence gives no reason for missing a game.

| Team | Participants | Appearances | Starts | Starter points | Reserve points | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| New York | 12 | 54 | 25 | 424 | 98 | 522 |
| San Antonio | 10 | 47 | 25 | 386 | 124 | 510 |

- A player’s points per game (PPG) use their own games played. For this five-game series, multiply PPG by appearances and round to an integer. Check that dividing back gives the source PPG to one decimal place. Require each team’s player sum to equal its five final scores combined. Suppress the comparison if either check fails or the starter pattern changes.
- Game 4 shows how New York recovered from 49–76 at halftime. The final two quarters totaled 58–30 for a 107–106 win. The period note uses the greater deficit at halftime or the end of Q3 and only appears for consistent regulation scores. Period boundaries cannot establish a scoring run.
- In Game 5 Jalen Brunson scored 45 of 94 points (47.9%) and Dylan Harper 25 of 90 (27.8%). New York trailed by seven after Q3, then won Q4 by 29–18. New York scored 74 from the field and 20 from the line. San Antonio scored 78 and 12. Field points equal twice made field goals plus made threes. That subtotal plus made free throws must match the final before stored comparisons appear.
- Game 5’s reconstructed win estimates were 41.2% for New York and 58.8% for San Antonio. A single outcome cannot measure calibration. The [first-pick record](VALIDATION.md) excludes historical reconstructions. This feature never reads roster or Finals outcomes into a forecast.

## Coverage and limits

Counts refer to [the December 25 snapshot](https://github.com/roni-altshuler/nba_predictor/tree/306db4abf974988f8a4ca60080a3005a58baa1fb/backend/data/history). The archive has 30,106 distinct competitive games across 24 seasons, 2003–04 through 2026–27. Of those, 30,055 name a venue, 30,104 have consistent quarter scores and 29,075 contain both team boxes. Of those box pairs, 29,074 pass the count and scoring checks. Event `401704652` fails the points check. The review keeps its result and withholds its inconsistent stored totals. Overtime is a combined amount, including 246 games with multiple extra periods.

All 453 games in the 2026–27 archive through December 23 ET have valid boxes, periods and venue names. Two of 30 teams have a dated roster. Each has 17 listed players including three two-way players. No other team is assigned these lists. Some normalized franchise names refer to later names of historical teams.

The transition log starts August 17, after the Finals. Its 3,880 entries include 1,030 inferred returns to available status when a player dropped off a report. There is no stable athlete ID in those rows. No medical details are reproduced here. A transition log cannot establish a full pre-tip availability report. The archive also lacks verified possession events, substitutions and tracking for this series.

Expansion requires a source with explicit display and retention rights, immutable event and athlete keys, observation timestamps and reliable season mappings. Validate substitutions, clock order, periods and the final score before deriving possessions. Use separately verified, timestamped pre-tip reports for any future availability research. No new requests, scheduled jobs, player images or model inputs are needed for this sample.

## Sources and reuse

The four files in [src/data/people](../src/data/people/) contain a selection and adaptation of factual tables by Wikipedia contributors, checked December 26, 2026. The pinned revisions are community-maintained secondary sources. The dates on the two roster templates are their reported update dates. They do not certify a transaction time or a game-day lineup.

| Local file | Source and transformation |
| --- | --- |
| `ny-2027.json` | [New York Knicks roster, revision 1393038758](https://en.wikipedia.org/w/index.php?title=Template:New_York_Knicks_roster&oldid=1393038758), December 23. Selected roster columns and head coach. |
| `sa-2027.json` | [San Antonio Spurs roster, revision 1392571248](https://en.wikipedia.org/w/index.php?title=Template:San_Antonio_Spurs_roster&oldid=1392571248), December 20. Same fields. |
| `finals-2026.json` | [2026 NBA Finals, revision 1389879573](https://en.wikipedia.org/w/index.php?title=2026_NBA_Finals&oldid=1389879573). Selected game leaders, coaches, participation, starts and scoring averages. Matched to local event keys and checked against dates, scores, periods and arenas. |
| `people.json` | Names from all three revisions indexed by linked English Wikipedia article title. These keys identify people within this sample only. |

Credit Wikipedia contributors and retain the revision links, change notice and [CC BY-SA 4.0 license](https://creativecommons.org/licenses/by-sa/4.0/) for the adaptations, including the shared name index. These adaptations are separate from the [MIT code license](../LICENSE). See [Wikimedia reuse terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use#7._Licensing). An Associated Press report on the June 13 championship game provided an independent check on the scoring leaders only. No reporting text or photographs were copied. These permissions do not extend to other providers’ feeds, logos, photographs or trademarks. The [existing archive](METHODOLOGY.md) has its own provenance.

The roster update dates are source access dates. The templates link to NBA.com. The Finals statistical tables cite [NBA.com](https://www.nba.com/termsofuse) and [Basketball Reference](https://www.sports-reference.com/data_use.html), with retrieval dates before the series ended. The later Wikipedia revision is our source for retrospective figures. We checked the totals against the archive but cannot certify those original feeds as final, timestamped snapshots. The template and article attribution covers the adapted Wikipedia material only. Event IDs and game keys are cross-references to the existing archive.

The [ESPN terms](https://disneytermsofuse.com/english/) do not establish permission for automated extraction or redistribution of provider data. No ESPN payloads are included in this sample. GitHub Actions production builds skip optional game summaries and injury requests. For an offline local build use `HARDWOOD_OFFLINE_BUILD=1 npm run build`. This covers prerendering only. Existing provider integrations at runtime and in the collector require separate authorization and review before broader use.

The join uses season end year, team identity and abbreviation for rosters. A recap also requires playoff type, series, event ID, game number, both sides, Eastern date, venue and final score. Internal team keys (NY 20 and SA 27) differ from ESPN team IDs (18 and 24). Names, jersey strings including 0 and 00, and ESPN player identifiers are never interchangeable. The December list is never projected back into June.

## Verification

Run the focused checks with `npm test -- --ci --runInBand seasonPeople teamPage gameReview gameTeamTotals`. Also run the full suite before release. With provider lines unavailable, verify the five games, all three Game 2 leader ties and the Game 4 and Game 5 comparisons. At 320, 390, 768 and 1440 pixels, navigate the roster and series by keyboard, expand the disclosures, inspect missing coverage on Boston and confirm reduced motion and focus visibility. See the [release checks](PROJECT_GUIDE.md#release-acceptance).
