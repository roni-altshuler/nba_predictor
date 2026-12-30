# Hardwood historical archive

This is a separate, read-only edition for a GitHub Pages project at `/nba_predictor/`.
It preserves all five games of the June 2026 Finals, including tied leaders and series
participants, and the December 2026 New York and San Antonio roster snapshots.
[Source revisions and attribution](../../src/data/people/README.md) cover these
adaptations under CC BY-SA 4.0. The repository license covers the code separately.

There is no current slate, forecast ledger, live score, full league history, injury
report, box-score feed or API. The archive displays no numeric win predictions.
The directory uses the 39 reviewed article identifiers. No verified ESPN player
mapping is available. A saved ESPN player link returns the shared 404 page with a
directory link and, when the single game ID is covered, a link to that game.
This does not imply participation. The historical team lists cannot establish a
game-time lineup. External credits open only when followed.

## Check locally

Python 3.10 or later is sufficient. From the repository root, run

```sh
site="$(mktemp -d)"
python3 -I -B scripts/static_archive/build.py "$site/nba_predictor"
python3 -I -B scripts/static_archive/verify.py "$site/nba_predictor"
python3 -m http.server --bind 127.0.0.1 --directory "$site" 8000
```

Open `http://127.0.0.1:8000/nba_predictor/`. The standard local server has
its own generic error page. Inspect `/nba_predictor/404.html` directly or use a
server that serves this document for unknown paths with HTTP status 404.

The generator accepts a new directory only. It pins four editorial files, the
project emblem and code license by SHA-256. The verifier checks the digest of
the sorted relative file manifest, credits, internal links and fragments. A changed
digest requires independent review of **every** changed input and output.
The input directory cannot be replaced with a warehouse dump. Do not publish
the checkout, Next.js output, raw JSON, credentials or CI logs.

## Release controls

The [Pages workflow](../../.github/workflows/pages-archive.yml) only accepts
manual dispatch on this repository’s main branch. Select GitHub Actions as
the Pages source and restrict the `github-pages` environment to main with
review approval before an authorized release. Confirm free usage headroom,
the action pins, the project URL and the exact tested main SHA. Supply that
40-character SHA as `source_sha`. A moved branch fails the check. Only the
verified output folder is packaged for one day. The deployment job has no
checkout. Neither data refreshes nor pull requests publish this site.

After an approved deployment, compare the served bytes with the verified
manifest. Check the signed-out journey from the portfolio if listed, repository
About and README through to the actual project URL. Exercise a direct game URL,
a credited participant, both rosters, a missing player, Back, keyboard and mobile
navigation. Review link changes separately. No automatic traffic switch occurs.

For rollback, restore the previous reviewed generator, pins and manifest via a
reviewed change on main. Verify identical output and manually release that exact
new main revision. For a first release with no previous Pages artifact, revert
any separately approved links and, with owner approval, unpublish the Pages site.
The existing Vercel Git deployment lock and collectors remain independent.
