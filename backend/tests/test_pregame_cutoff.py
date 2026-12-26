"""Pregame publication tests use synthetic fixtures and a temporary warehouse."""

import json
from datetime import datetime, timezone

import httpx
import numpy as np
import pytest

from backend import main as api
from backend.scripts import forecast_season as publisher
from backend.scripts.season_journey import checkpoint, remember_games
from backend.services.data.warehouse import ScheduledGameRow, Warehouse
from backend.services.forecast.cutoff import pregame_tip, split_forecasts, timestamp
from backend.services.prediction.feature_builder import FEATURE_NAMES, FeatureBuilder
from backend.services.prediction.margin_model import MarginModel


STAMP = "2026-12-25T17:31:14.000100+00:00"
FUTURE = "2026-12-26T17:00:00Z"


def estimate(key="good", when=FUTURE, phase=None):
    return dict(game_id=key, date_utc=when, phase=phase, season_type=2,
                home=dict(team_id=1, name="Home", abbreviation="HOM", elo=1510),
                away=dict(team_id=2, name="Away", abbreviation="AWY", elo=1470),
                value=dict(ml_home=-150, ml_away=135, flagged=True),
                **MarginModel().forecast_from(3, 218).as_dict())


def assert_schedule_only(row):
    assert set(row) == {"game_id", "date_utc", "season_type", "phase", "home", "away"}
    for side in ("home", "away"):
        assert set(row[side]) == {"team_id", "name", "abbreviation", "logo", "conference"}


@pytest.mark.parametrize("phase", [
    "In Progress", " STATUS_IN_PROGRESS ", "in", "post", "LIVE", "active", "Half-time",
    "Halftime", "Final", "Final/2OT", "Completed", "Finished", "Postponed", "Canceled", 12,
])
def test_non_pregame_status_blocks_future_time(phase):
    good, held = split_forecasts([estimate(phase=phase)], STAMP)
    assert not good
    assert_schedule_only(held[0])


@pytest.mark.parametrize("bad", [
    None, "2026-12-26T00:00:00", "2026-02-30T12:00:00Z", "2026-12-26T12:00:00+00:60",
    "2026-12-26T12:00:00+24:00", "2026-12-26 12:00:00Z", "invalid",
])
def test_unverifiable_times_never_yield_a_pregame_call(bad):
    assert split_forecasts([estimate(when=bad)], STAMP) == ([], [])
    with pytest.raises(ValueError):
        split_forecasts([estimate()], bad)


def test_offsets_microseconds_and_competition_notes():
    generated = timestamp(STAMP)
    before = estimate(when="2026-12-25T12:31:14.000101-05:00", phase="NBA Finals")
    equal = estimate(when="2026-12-25T19:31:14.000100+02:00")
    after = estimate(when="2026-12-25T17:31:14.000099Z")
    assert pregame_tip(before, generated) == timestamp(before["date_utc"])
    assert pregame_tip(equal, generated) is None
    assert pregame_tip(after, generated) is None


@pytest.fixture
def warehouse(tmp_path):
    db = Warehouse(tmp_path / "test.sqlite")
    db.migrate()
    db.upsert_competition(competition_id="nba", name="NBA", level="major")
    yield db
    db.close()


def test_evidence_stores_refuse_ineligible_calls_even_when_invoked_directly(warehouse, tmp_path):
    games = [estimate("started", STAMP), estimate("live", phase="Live"), estimate("missing", None)]
    meta = dict(season=2027, generated_at=STAMP, version="test")
    assert publisher.record_provenance(warehouse, games, **meta) == (0, 0)
    assert publisher.append_forecast_log(tmp_path / "log.json", games, **meta) == 0
    assert not (tmp_path / "log.json").exists()
    saved = {}
    remember_games(saved, dict(games=games, generated_at=STAMP),
                   datetime(2026, 12, 25, 18, tzinfo=timezone.utc))
    assert not saved


def test_publisher_keeps_schedule_context_but_writes_only_pregame_claims(warehouse, tmp_path, monkeypatch):
    teams = [warehouse.upsert_team(str(i), f"Team {i}", abbreviation=f"T{i}",
                                   conference="Eastern Conference" if i < 15 else "Western Conference")
             for i in range(30)]
    fixtures = [
        ("late", "2026-12-25T17:00:00Z", None), ("boundary", STAMP, "Scheduled"),
        ("live", "2026-12-25T18:00:00Z", "In Progress"), ("good", FUTURE, "Scheduled"),
        ("unknown", "missing", None),
    ]
    warehouse.upsert_scheduled([
        ScheduledGameRow(key, "test", "nba", 2027, 2, when, teams[0], teams[1],
                         extra=dict(ml_home=160, ml_away=-200, phase=phase))
        for key, when, phase in fixtures
    ])
    log = tmp_path / "forecast_log.json"
    original = {"generated_at": "2026-12-24T16:00:00Z", "p_home": .7}
    log.write_text(json.dumps({"forecasts": {"late": original}}))

    # The margin equals count of prior scheduled games. Dropping the withheld
    # games before vectorization would change the eligible forecast to zero.
    model = MarginModel()
    model.feature_names = list(FEATURE_NAMES)
    model._margin_coef = np.zeros(len(FEATURE_NAMES) + 1)
    model._margin_coef[1 + FEATURE_NAMES.index("home_games_in_7")] = 1
    model._total_coef = np.zeros(len(FEATURE_NAMES) + 1)
    model._total_coef[0] = 218
    monkeypatch.setattr(publisher, "train_through", lambda *_: (model, FeatureBuilder(), None))
    monkeypatch.setattr(publisher, "get_warehouse", lambda: warehouse)
    monkeypatch.setattr(publisher, "read_status", lambda: {})
    forecast = publisher.forecast_games
    completed = False

    def predict(*args):
        nonlocal completed
        rows = forecast(*args)
        completed = True
        return rows

    class Clock(datetime):
        @classmethod
        def now(cls, tz):
            assert completed
            return datetime.fromisoformat(STAMP).astimezone(tz)

    monkeypatch.setattr(publisher, "forecast_games", predict)
    monkeypatch.setattr(publisher, "datetime", Clock)
    assert publisher.main(["--season", "2027", "--sims", "8", "--out-dir", str(tmp_path)]) == 0

    def artifact(name):
        return json.loads((tmp_path / f"{name}.json").read_text())

    slate = artifact("game_forecasts")
    assert slate["n_games"] == slate["n_priced"] == slate["n_flagged"] == 1
    assert [g["game_id"] for g in slate["games"]] == ["good"]
    assert slate["games"][0]["exp_margin"] == 3
    assert {g["game_id"] for g in slate["withheld"]} == {"late", "boundary", "live"}
    for row in slate["withheld"]:
        assert_schedule_only(row)
    projections = artifact("season_projections")
    assert projections["games_remaining"] == len(fixtures)
    assert checkpoint(projections, artifact("power_ratings"))["generated_at"] == STAMP
    assert artifact("playoff_bracket")["generated_at"] == slate["generated_at"] == STAMP
    calls = artifact("forecast_log")["forecasts"]
    assert set(calls) == {"late", "good"} and calls["late"] == original
    assert calls["good"]["generated_at"] == STAMP
    assert [tuple(r) for r in warehouse.conn.execute(
        "SELECT fixture_uid, generated_at FROM prediction_snapshots")] == [("good", STAMP)]
    assert [tuple(r) for r in warehouse.conn.execute(
        "SELECT game_id, captured_at, before_tipoff FROM odds_snapshots")] == [("good", STAMP, 1)]


@pytest.mark.asyncio
async def test_fastapi_filters_legacy_and_split_slates_before_pagination(tmp_path, monkeypatch):
    monkeypatch.setattr(api, "PREDICTIONS", tmp_path)
    path = tmp_path / "game_forecasts.json"
    payload = dict(season=2027, generated_at=STAMP, model_version="v", n_games=100,
                   games=[estimate("late", STAMP), estimate("live", phase="Halftime"),
                          estimate("duplicate"), estimate("duplicate", STAMP), estimate("held"),
                          estimate(), estimate(), estimate("../bad"), estimate("missing", None),
                          dict(estimate("corrupt"), p_home=1.5)],
                   withheld=[estimate("held")])
    path.write_text(json.dumps(payload))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=api.app), base_url="http://test") as client:
        slate = (await client.get("/v1/games?team=hom&limit=1")).json()
        assert slate["n_games"] == slate["n_priced"] == slate["n_flagged"] == slate["total"] == 1
        assert slate["games"] == [estimate()]
        assert {g["game_id"] for g in slate["withheld"]} == {"late", "live", "duplicate", "held"}
        for row in slate["withheld"]:
            assert_schedule_only(row)
            assert (await client.get("/v1/games/" + row["game_id"])).json() == row
        assert (await client.get("/v1/games?flagged_only=true")).json()["withheld"] == []
        assert (await client.get("/v1/games/good")).json() == estimate()
        assert (await client.get("/v1/games/missing")).status_code == 404
        for price in ("invalid", [], {}, 42):
            path.write_text(json.dumps(dict(payload, games=[dict(estimate(), value=price)])))
            unpriced = (await client.get("/v1/games")).json()
            assert unpriced["n_priced"] == unpriced["n_flagged"] == 0
            assert "value" not in unpriced["games"][0]
        path.write_text(json.dumps(dict(payload, generated_at="2026-12-25T17:00:00")))
        assert (await client.get("/v1/games")).status_code == 503
        assert (await client.get("/v1/games/good")).status_code == 503


def test_recovery_preserves_earlier_calls_for_withheld_and_conflicting_ids():
    earlier = {"generated_at": "2026-12-24T17:00:00Z", "p_home": .42}
    saved = {"duplicate": earlier.copy()}
    slate = dict(generated_at=STAMP, withheld=[estimate("held")],
                 games=[estimate("held"), estimate("duplicate"), estimate("duplicate", phase="In Progress"),
                        estimate("good")])
    remember_games(saved, slate, datetime(2026, 12, 25, 18, tzinfo=timezone.utc))
    assert set(saved) == {"duplicate", "good"}
    assert saved["duplicate"] == earlier
    assert saved["good"]["generated_at"] == STAMP
