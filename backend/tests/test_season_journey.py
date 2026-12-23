from datetime import datetime, timezone
from types import SimpleNamespace

import pytest

from backend.scripts.forecast_season import remaining_schedule
from backend.scripts.season_journey import checkpoint, remember_games
from backend.services.data.warehouse import counts_for_standings
from backend.services.simulation.season_simulator import SeasonSimulator


@pytest.mark.parametrize("label", [
    "NBA Cup Championship", "NBA In-Season Tournament Championship", "NBA Cup - Championship",
])
def test_cup_final_does_not_affect_standings(label):
    assert not counts_for_standings(2, label)
    assert counts_for_standings(2, "NBA Cup - Semifinals")
    assert counts_for_standings(2, None)
    assert not counts_for_standings(5, "Play-in")
    assert not counts_for_standings(3, "NBA Finals - Game 1")


def test_future_postseason_schedule_preserves_competition_and_excludes_exhibitions():
    def scheduled(*, seasons, season_types):
        assert seasons == [2032]
        assert set(season_types) == {2, 3, 5}
        for stage in season_types:
            yield dict(game_id=str(stage), home_team_id=1, away_team_id=2, season_type=stage,
                       phase="NBA Finals" if stage == 3 else None, date_utc="2032-06-01T00:00:00Z",
                       venue=None, neutral_site=0, ml_home=None, ml_away=None,
                       spread_home=None, total_points=None)
    games = remaining_schedule(SimpleNamespace(iter_scheduled=scheduled), 2032, {1: {}, 2: {}})
    assert [g["phase"] for g in games if g["season_type"] == 3] == ["NBA Finals"]
    assert len([g for g in games if counts_for_standings(g["season_type"], g["phase"])]) == 1


def test_simulation_win_buckets_preserve_actual_qualifier_counts():
    teams = {i: dict(name=str(i), conference="Eastern Conference" if i < 10 else "Western Conference",
                     elo=1500) for i in range(20)}
    result = SeasonSimulator(simulations=160).simulate(
        season=2030, teams=teams, standings={}, remaining=[(i, (i+1) % 20) for i in range(20)],
        generated_at="2030-01-01T12:00:00Z")
    for t in result.teams:
        assert sum(n for n, _ in t.qualification_by_wins.values()) == 160
        assert sum(k for _, k in t.qualification_by_wins.values()) == pytest.approx(t.p_playoffs * 160)
        assert all(0 <= k <= n for n, k in t.qualification_by_wins.values())
    assert sum(t.p_playoffs for t in result.teams) == pytest.approx(16)


def test_checkpoint_uses_eastern_calendar_and_same_publication():
    meta = dict(season=2031, generated_at="2031-04-12T03:59:00Z")
    projection = dict(**meta, games_played=1000, teams=[dict(team_id=1, p_playoffs=.34)])
    ratings = dict(**meta, teams=[dict(team_id=1, abbreviation="AAA")])
    point = checkpoint(projection, ratings)
    assert point["date"] == "2031-04-11"
    assert point["probabilities"] == {"AAA": .34}
    with pytest.raises(ValueError):
        checkpoint(projection, {**ratings, "season": 2030})


def test_prior_commit_must_precede_tip_and_newer_forecast_wins():
    games = [dict(game_id="1", home={"abbreviation": "A"}, away={"abbreviation": "B"},
                  date_utc="2031-01-12T00:00:00Z", p_home=.41, exp_margin=-2, exp_total=210)]
    schedule = dict(games=games, generated_at="2031-01-11T12:00:00Z")
    saved = {}
    remember_games(saved, schedule, datetime(2031, 1, 12, tzinfo=timezone.utc))
    assert not saved
    commit = datetime(2031, 1, 11, 15, tzinfo=timezone.utc)
    remember_games(saved, schedule, commit)
    remember_games(saved, {**schedule, "generated_at": "2031-01-10T20:00:00Z"}, commit)
    assert saved["1"]["generated_at"] == schedule["generated_at"]
