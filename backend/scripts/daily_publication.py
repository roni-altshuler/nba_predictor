"""Publication checks for Daily Forecast. No provider calls or credential inputs."""

from __future__ import annotations

import json
import os
import re
import sqlite3
import subprocess
import sys
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

# Empty until a source review covers the full daily pipeline, including the
# restored warehouse and all upstream sources. Each grant needs a review
# reference and an inclusive UTC expiry. No workflow input can grant rights.
REVIEWED: dict[str, tuple[str, date]] = {}
SCOPES = ("access-and-model-use", "public-logs-and-status", "public-git", "public-warehouse")


def authorized(now: datetime) -> bool:
    for scope in SCOPES:
        reference, expiry = REVIEWED.get(scope, ("", date.min))
        if not reference.strip() or expiry < now.date():
            return False
    return True


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def receipt(work: Path, now: datetime) -> dict:
    from backend.services.forecast.cutoff import timestamp

    started = timestamp((work / "started").read_text().strip())
    record = read(work / "receipt.json")
    observed = timestamp(record["attempted_at"])
    season = now.year + int(now.month >= 7)
    # The job times out after one hour. A 36-hour-old site snapshot is never
    # evidence of a successful refresh by this job.
    require(started and observed and now - timedelta(hours=1) <= started <= observed <= now
            and record["last_success_at"] == record["attempted_at"], "Not a current-run receipt")
    require(record["source"] == "espn" and record["seasons"] == [season]
            and record["status"] == "ok" and record["warehouse_updated"] is True
            and record["error"] is None, "Missing current-season ingestion")
    require(set(record) == {"source", "status", "attempted_at", "seasons", "last_success_at",
                            "event_count", "warehouse_updated", "error", "stats"},
            "Unreviewed ingestion metadata")
    stats = record["stats"]
    require(set(stats) == {"games", "scheduled", "skipped"}, "Unreviewed counters")
    counts = [stats[key] for key in ("games", "scheduled", "skipped")]
    require(all(type(n) is int and n >= 0 for n in counts)
            and type(record["event_count"]) is int and sum(counts) == record["event_count"]
            and counts[0] + counts[1] > 0, "No usable events or inconsistent counts")
    return record


def check_outputs(data: Path, work: Path, record: dict, now: datetime):
    from backend.services.forecast.cutoff import pregame_tip, timestamp

    season = record["seasons"][0]
    predictions = data / "predictions"
    games, projections, ratings, bracket = (
        read(predictions / f"{name}.json")
        for name in ("game_forecasts", "season_projections", "power_ratings", "playoff_bracket")
    )
    sync = timestamp(record["last_success_at"])
    stamp = timestamp(games["generated_at"])
    trained = timestamp(games["trained_through"])
    version = games["model_version"]
    require(stamp and trained and trained <= sync <= stamp <= now
            and isinstance(version, str) and version.strip(), "Invalid generation or training time")
    for doc in (games, projections, ratings, bracket):
        require(doc["season"] == season and doc["generated_at"] == games["generated_at"]
                and doc["model_version"] == version, "Mixed forecast revisions")
    require(record == read(data / "diagnostics/ingestion_status.json")
            == games["ingestion"] == projections["ingestion"], "Receipt mismatch")
    require(re.fullmatch("[0-9a-f]{64}", games["artifact_sha256"])
            and games["artifact_sha256"] == projections["config"]["artifact_sha256"],
            "Model artifact mismatch")
    rows = games["games"]
    require(isinstance(rows, list) and type(games["n_games"]) is int and games["n_games"] == len(rows)
            and all(pregame_tip(row, now) for row in rows), "Invalid or elapsed forecast")
    # Check the single database file that gzip would actually publish. A
    # stale restore or uncheckpointed write must not pass on JSON alone.
    database = data / "warehouse.sqlite"
    wal = data / "warehouse.sqlite-wal"
    require(not wal.exists() or wal.stat().st_size == 0, "Uncheckpointed warehouse")
    expected = {(str(row["game_id"]), row["date_utc"], row["p_home"], row["p_away"])
                for row in rows}
    require(len(expected) == len(rows) and (rows or record["stats"]["scheduled"] == 0),
            "Missing or duplicate forecasts")
    with closing(sqlite3.connect(database.resolve().as_uri() + "?immutable=1&mode=ro", uri=True)) as db:
        # An upsert retains fixtures omitted from a subsequent provider read.
        # Verify this season's rows were actually observed in this refresh.
        started = timestamp((work / "started").read_text().strip())
        observed = {}
        for table, key in (("games", "games"), ("scheduled_games", "scheduled")):
            current = db.execute(
                f"SELECT game_id, date_utc, fetched_at FROM {table} "
                "WHERE season = ? AND source = 'espn' AND competition_id = 'nba'", (season,),
            ).fetchall()
            require(len(current) == record["stats"][key], "Incomplete season refresh")
            for game_id, tip, fetched in current:
                seen = timestamp(fetched)
                require(seen and started <= seen <= sync, "Stale source row")
                if key == "scheduled":
                    observed[game_id] = tip
        require(all(observed.get(uid) == tip for uid, tip, _, _ in expected), "Fixture mismatch")
        saved = set(db.execute(
            "SELECT fixture_uid, tipoff_utc, p_home, p_away FROM prediction_snapshots "
            "WHERE generated_at = ? AND model_version = ? AND season = ?",
            (games["generated_at"], version, season),
        ))
    require(saved == expected, "Warehouse snapshots do not match this forecast")
    # Downstream reports stamp whole seconds. Durable first picks, past seasons
    # and optional injury observations are deliberately not redated.
    for name in ("diagnostics/live_record.json", f"history/record_{season}.json",
                 "history/title_race_current.json", "history/seasons.json"):
        doc = read(data / name)
        created = timestamp(doc["generated_at"])
        require(created and stamp.replace(microsecond=0) <= created <= now
                and (name == "history/seasons.json" or doc["season"] == season),
                "Missing or stale downstream report")


def check_index(season: int):
    """Only the daily exporters' reviewed paths. Never stage a raw dump or delete history."""
    allowed = {
        "diagnostics/ingestion_status", "diagnostics/live_record",
        "predictions/game_forecasts", "predictions/season_projections", "predictions/forecast_log",
        "predictions/power_ratings", "predictions/playoff_bracket",
        "history/allstar", "history/comebacks", "history/game_context", "history/game_index",
        "history/injury_log", "history/preseason", "history/rating_history", "history/seasons",
        "history/title_race_current", "history/upsets", f"history/title_race_published_{season-1}",
        f"history/season_{season}", f"history/pregame_{season}", f"history/pregame_{season-1}",
        f"history/playoff_race_{season}", f"history/record_{season}",
    }
    paths = {f"backend/data/{name}.json" for name in allowed}
    changes = subprocess.check_output(
        ["git", "diff", "--cached", "--no-renames", "--name-status"], text=True,
    )
    for line in changes.splitlines():
        status, path = line.split("\t", 1)
        require(status in ("A", "M") and path in paths and not Path(path).is_symlink(),
                "Unapproved publication path")
        if path.endswith("/forecast_log.json"):
            from backend.services.forecast.history import read_history
            old = json.loads(subprocess.check_output(["git", "show", "HEAD:" + path]))["forecasts"]
            new = read_history(Path(path))["forecasts"]
            require(all(new.get(k) == v for k, v in old.items()), "First picks changed")


def main(command):
    now = datetime.now(timezone.utc)
    if command == "policy":
        allowed = authorized(now)
        if not allowed:
            print("::warning::Daily Forecast held pending source access and redistribution review")
        with Path(os.environ["GITHUB_OUTPUT"]).open("a") as output:
            print(f"approved={str(allowed).lower()}", file=output)
        return

    require(authorized(now), "Source approval missing or expired")
    work = Path(os.environ["RUNNER_TEMP"]) / "daily-forecast"
    data = Path("backend/data")
    if command == "report":
        # The failure path never reads a previous success or an exception body.
        summary = {"status": "unavailable"}
        if os.environ["REFRESH_OUTCOME"] == "success":
            record = receipt(work, now)
            summary = {key: record[key] for key in ("status", "attempted_at", "event_count")}
        (work / "ingestion_status.json").write_text(json.dumps(summary) + "\n")
    elif command == "ingest":
        receipt(work, now)
        (data / "diagnostics/ingestion_status.json").write_bytes((work / "receipt.json").read_bytes())
    elif command in ("staged", "check"):
        record = receipt(work, now)
        check_outputs(data, work, record, now)
        if command == "staged":
            check_index(record["seasons"][0])
    else:
        raise ValueError("Unknown publication check")


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except (OSError, KeyError, ValueError, TypeError, AttributeError, sqlite3.Error) as exc:
        # Avoid printing provider payloads or parser errors to public logs.
        sys.exit(f"Daily publication blocked ({type(exc).__name__})")
