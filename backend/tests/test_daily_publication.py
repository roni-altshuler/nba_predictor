"""Isolated publication controls. No provider, real warehouse or remote repository."""

import json
import os
import sqlite3
import subprocess
import sys
from contextlib import closing
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import Mock

import pytest
import yaml

from backend.scripts import daily_publication as gate
from backend.scripts.forecast_season import record_provenance
from backend.services.data.warehouse import GameRow, ScheduledGameRow, Warehouse

ROOT = Path(__file__).resolve().parents[2]
FLOW = yaml.load((ROOT / ".github/workflows/daily_forecast.yml").read_text(), Loader=yaml.BaseLoader)
STEPS = {s["name"]: s for s in FLOW["jobs"]["forecast"]["steps"] if "name" in s}
NOW = datetime(2026, 12, 31, 11, 10, tzinfo=timezone.utc)
SEASON = 2027


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))


def test_weekly_history_writer_held_independently():
    weekly = yaml.load((ROOT / ".github/workflows/weekly_benchmark.yml").read_text(),
                       Loader=yaml.BaseLoader)
    assert set(weekly["on"]) == {"schedule", "workflow_dispatch"}
    assert weekly["permissions"] == {}
    assert set(weekly["jobs"]) == {"benchmark"}
    job = weekly["jobs"]["benchmark"]
    assert "permissions" not in job
    assert job["if"] == "${{ false }}"


def test_default_read_only_policy_and_wiring(tmp_path):
    assert set(FLOW["on"]) == {"schedule", "workflow_dispatch"}
    assert FLOW["permissions"] == {"contents": "read"}
    rights = FLOW["jobs"]["rights"]
    assert "github.ref == 'refs/heads/main'" in rights["if"]
    assert "github.repository == 'roni-altshuler/nba_predictor'" in rights["if"]
    assert rights["steps"][0]["with"]["persist-credentials"] == "false"
    assert rights["outputs"]["approved"] == "${{ steps.policy.outputs.approved }}"
    job = FLOW["jobs"]["forecast"]
    assert job["needs"] == "rights" and job["if"] == "needs.rights.outputs.approved == 'true'"
    assert job["permissions"] == {"contents": "write", "issues": "write"}
    command = rights["steps"][-1]["run"].split()
    assert command[0] == "python3"
    output = tmp_path / "policy"
    subprocess.run([sys.executable, *command[1:]], cwd=ROOT, check=True,
                   env=dict(os.environ, GITHUB_OUTPUT=str(output), APPROVED="true"))
    assert output.read_text() == "approved=false\n"
    assert "--status-file" in STEPS["Refresh the current season"]["run"]
    assert "daily_publication ingest" in STEPS["Refresh the current season"]["run"]
    artifact = STEPS["Retain ingestion diagnostics"]["with"]
    assert artifact["path"] == "${{ runner.temp }}/daily-forecast/ingestion_status.json"
    assert artifact["retention-days"] == "14" and artifact["if-no-files-found"] == "ignore"
    assert "${{" not in STEPS["Publish the forecast"]["run"]
    commit = STEPS["Commit refreshed artifacts"]["run"]
    assert commit.index("daily_publication staged") < commit.index("git push") < commit.index("published=")
    assert "|| true" not in commit and "rebase" not in commit
    release = STEPS["Republish the warehouse"]
    assert release["env"]["PUBLISHED"] == "${{ steps.publish.outputs.published }}"
    assert release["run"].index("daily_publication check") < release["run"].index("gh release upload")
    assert "gh release create" not in release["run"]


@pytest.fixture
def synthetic(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("RUNNER_TEMP", str(tmp_path))
    monkeypatch.setattr(gate, "datetime", Mock(now=lambda tz: NOW))
    monkeypatch.setattr(gate, "REVIEWED", {s: ("test only", NOW.date()) for s in gate.SCOPES})
    work = tmp_path / "daily-forecast"
    data = tmp_path / "backend/data"
    sync = (NOW - timedelta(minutes=3)).isoformat()
    record = dict(source="espn", status="ok", seasons=[SEASON], last_success_at=sync,
                  attempted_at=sync, warehouse_updated=True, event_count=1, error=None,
                  stats=dict(games=0, scheduled=1, skipped=0))
    write(work / "receipt.json", record)
    (work / "started").write_text((NOW - timedelta(minutes=4)).isoformat())
    write(data / "diagnostics/ingestion_status.json", {"status": "previous"})
    common = dict(season=SEASON, generated_at=(NOW - timedelta(minutes=2)).isoformat(),
                  model_version="synthetic")
    forecast = dict(game_id="test", date_utc=(NOW + timedelta(hours=1)).isoformat(),
                    p_home=0.5, p_away=0.5, home={"abbreviation": "SYN1"}, away={"abbreviation": "SYN2"})
    forecasts = data / "predictions"
    write(forecasts / "game_forecasts.json",
          dict(common, ingestion=record, trained_through=sync, artifact_sha256="a"*64,
               n_games=1, games=[forecast]))
    write(forecasts / "season_projections.json",
          dict(common, ingestion=record, config={"artifact_sha256": "a"*64}))
    for path in ("predictions/playoff_bracket", "predictions/power_ratings",
                 "history/record_2027", "diagnostics/live_record", "history/title_race_current",
                 "history/seasons"):
        write(data / (path + ".json"), common)
    with closing(Warehouse(data / "warehouse.sqlite")) as db:
        db.migrate()
        db.upsert_competition(competition_id="nba", name="Synthetic", level="test")
        home, away = (db.upsert_team(key, key) for key in ("SYN1", "SYN2"))
        db.upsert_scheduled([ScheduledGameRow("test", "espn", "nba", SEASON, 2,
                                               forecast["date_utc"], home, away, {"fetched_at": sync})])
        assert record_provenance(db, [forecast], season=SEASON, generated_at=common["generated_at"],
                                 version="synthetic") == (1, 0)
    return work, data


@pytest.mark.parametrize("scope", gate.SCOPES)
def test_missing_expired_or_unreferenced_scope_denies_every_sink(synthetic, scope):
    assert gate.authorized(NOW)
    for bad in (("expired", date(2026, 12, 30)), (" ", date.max), None):
        if bad:
            gate.REVIEWED[scope] = bad
        else:
            gate.REVIEWED.pop(scope)
        for cmd in ("ingest", "report", "staged", "check"):
            with pytest.raises(ValueError, match="approval"):
                gate.main(cmd)


@pytest.mark.parametrize("changes", [
    {"status": "unavailable"}, {"error": "upstream private detail"}, {"warehouse_updated": False},
    {"source": "unreviewed"}, {"seasons": [2026]}, {"seasons": [2026, 2027]},
    {"event_count": True}, {"event_count": 2}, {"event_count": 0},
    {"stats": {"games": 0, "scheduled": 0, "skipped": 1}},
    {"stats": {"games": False, "scheduled": 1, "skipped": 0}},
    {"event_count": 0, "stats": {"games": 0, "scheduled": 0, "skipped": 0}},
    {"last_success_at": None}, {"unreviewed": "not for export"},
    *[{"last_success_at": t, "attempted_at": t} for t in (
        "2026-12-29T00:00:00Z", "2026-12-31T11:05:59Z", "2026-12-31T11:10:01Z",
        "2026-12-31T11:07:00", "invalid")],
])
def test_rejected_refresh_never_copies_stale_or_private_status(synthetic, changes, monkeypatch):
    work, data = synthetic
    path = work / "receipt.json"
    write(path, {**gate.read(path), **changes})
    with pytest.raises(ValueError):
        gate.main("ingest")
    assert gate.read(data / "diagnostics/ingestion_status.json") == {"status": "previous"}
    monkeypatch.setenv("REFRESH_OUTCOME", "failure")
    gate.main("report")
    assert gate.read(work / "ingestion_status.json") == {"status": "unavailable"}


def test_run_local_status_and_matching_outputs(synthetic, monkeypatch):
    work, data = synthetic
    monkeypatch.setenv("REFRESH_OUTCOME", "success")
    gate.main("ingest")
    gate.main("report")
    assert gate.read(work / "ingestion_status.json") == {
        "status": "ok", "attempted_at": "2026-12-31T11:07:00+00:00", "event_count": 1}
    gate.main("check")
    (work / "receipt.json").unlink()
    with pytest.raises(FileNotFoundError):
        gate.main("check")
    assert gate.read(data / "diagnostics/ingestion_status.json")["status"] == "ok"


@pytest.mark.parametrize("name,changes", [
    ("predictions/game_forecasts", {"generated_at": "2026-12-30T11:08:00Z"}),
    ("predictions/game_forecasts", {"trained_through": NOW.isoformat()}),
    ("predictions/game_forecasts", {"n_games": 0, "games": []}),
    ("predictions/game_forecasts", {"games": [{"date_utc": NOW.isoformat()}]}),
    ("predictions/season_projections", {"ingestion": {}}),
    ("predictions/season_projections", {"config": {"artifact_sha256": "b"*64}}),
    ("predictions/playoff_bracket", {"season": 2026}),
    ("predictions/power_ratings", {"model_version": "different"}),
    ("diagnostics/live_record", {"generated_at": "2026-12-30T11:08:00Z"}),
    ("history/seasons", {"generated_at": "2026-12-31T11:11:00Z"}),
    ("history/record_2027", {"season": 2026}),
    ("history/title_race_current", {"generated_at": "unknown"}),
])
def test_old_or_inconsistent_export_rejected(synthetic, name, changes):
    gate.main("ingest")
    path = synthetic[1] / (name + ".json")
    write(path, {**gate.read(path), **changes})
    with pytest.raises(ValueError):
        gate.main("check")


def test_stale_warehouse_cannot_pass_using_fresh_files(synthetic):
    gate.main("ingest")
    with closing(sqlite3.connect(synthetic[1] / "warehouse.sqlite")) as db:
        db.execute("UPDATE prediction_snapshots SET fixture_uid='old'")
        db.commit()
    with pytest.raises(ValueError, match="snapshots"):
        gate.main("check")


def test_staged_paths_and_first_picks(synthetic, monkeypatch):
    gate.main("ingest")
    git = Mock(return_value="M\tbackend/data/diagnostics/live_record.json")
    monkeypatch.setattr(subprocess, "check_output", git)
    gate.main("staged")
    for change in ["A\tbackend/data/history/raw.json", "D\tbackend/data/history/seasons.json"]:
        git.return_value = change
        with pytest.raises(ValueError, match="path"):
            gate.main("staged")
    log = synthetic[1] / "predictions/forecast_log.json"
    write(log, {"forecasts": {"test": {"old": False}}})
    git.side_effect = ["M\tbackend/data/predictions/forecast_log.json",
                       '{"forecasts":{"test":{"old":true}}}']
    with pytest.raises(ValueError, match="First picks"):
        gate.main("staged")


@pytest.mark.parametrize("table_change", [
    "UPDATE scheduled_games SET fetched_at='2026-12-30T12:00:00Z'",
    "UPDATE scheduled_games SET date_utc='2027-01-01T00:00:00Z'",
    "UPDATE scheduled_games SET season=2026",
])
def test_retained_fixture_cannot_masquerade_as_new(synthetic, table_change):
    gate.main("ingest")
    with closing(sqlite3.connect(synthetic[1] / "warehouse.sqlite")) as db:
        db.execute(table_change)
        db.commit()
    with pytest.raises(ValueError):
        gate.main("check")


def test_settlement_without_upcoming_fixtures_requires_fresh_results(synthetic):
    work, data = synthetic
    record = gate.read(work / "receipt.json")
    record["stats"].update(games=1, scheduled=0)
    write(work / "receipt.json", record)
    gate.main("ingest")
    for name in ("game_forecasts", "season_projections"):
        path = data / "predictions" / (name + ".json")
        doc = gate.read(path)
        doc["ingestion"] = record
        if name == "game_forecasts":
            doc.update(n_games=0, games=[])
        write(path, doc)
    with pytest.raises(ValueError):
        gate.main("check")
    with closing(Warehouse(data / "warehouse.sqlite")) as db:
        # Only the synthetic fixture changes. Preserve every older snapshot.
        with db.transaction() as conn:
            conn.execute("UPDATE prediction_snapshots SET generated_at='2026-12-30T11:08:00Z'")
        db.drop_scheduled(["test"])
        db.upsert_games([GameRow("test", "espn", "nba", SEASON, 2, "2026-12-30T20:00:00Z",
                                 db.team_id_for_espn("SYN1"), db.team_id_for_espn("SYN2"), 1, 0,
                                 {"fetched_at": record["last_success_at"]})])
    gate.main("check")
