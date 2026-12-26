"""One pregame boundary for publication, evidence storage and legacy API reads."""

import math
import re
from datetime import datetime
from typing import Optional

from backend.services.forecast.history import utc

_STAMP = re.compile(
    r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:[0-5]\d)", re.ASCII
)
# Phase can also be a competition note such as "NBA Finals". Only match
# complete status labels. The clock check applies even if a note hides status.
_UNAVAILABLE = re.compile(
    r"(?:status[ _-]+)?(?:in|post|active|live|in[ _-]*progress|half[ _-]*time|"
    r"final(?:[ /_-]*\d*ot)?|finished|completed?|ended|abandoned|suspended|"
    r"postponed|cancelled|canceled)", re.I | re.ASCII,
)


def timestamp(value) -> Optional[datetime]:
    """Require a calendar instant with an explicit offset, as in the web reader."""
    if not isinstance(value, str) or not _STAMP.fullmatch(value):
        return None
    try:
        return utc(value)
    except (ValueError, OverflowError):
        return None


def pregame_tip(game: dict, generated: Optional[datetime]) -> Optional[datetime]:
    """Return the scheduled start only for a provably pregame estimate."""
    tip = timestamp(game.get("date_utc"))
    phase = game.get("phase")
    if phase is not None and (not isinstance(phase, str) or _UNAVAILABLE.fullmatch(phase.strip())):
        return None
    return tip if generated is not None and tip is not None and generated < tip else None


def _schedule_side(side):
    if not isinstance(side, dict):
        return None
    team_id = side.get("team_id")
    if (type(team_id) is not int or abs(team_id) >= 2**53
            or not all(isinstance(side.get(k), str) and side[k] for k in ("name", "abbreviation"))):
        return None
    return dict(team_id=team_id, name=side["name"], abbreviation=side["abbreviation"],
                logo=side.get("logo") if isinstance(side.get("logo"), str) else None,
                conference=side.get("conference") if isinstance(side.get("conference"), str) else "")


def _fixture(row):
    """Allowlist fixture details. Never carry probabilities, odds or Elo into withheld."""
    if (not isinstance(row, dict) or not isinstance(row.get("game_id"), str)
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", row["game_id"])
            or timestamp(row.get("date_utc")) is None):
        return None
    home, away = _schedule_side(row.get("home")), _schedule_side(row.get("away"))
    if not home or not away or home["team_id"] == away["team_id"]:
        return None
    return dict(game_id=row["game_id"], date_utc=row["date_utc"], home=home, away=away,
                season_type=row.get("season_type") if type(row.get("season_type")) is int else None,
                phase=row.get("phase") if isinstance(row.get("phase"), str) else None)


def _valid_estimate(row):
    fields = ("p_home", "p_away", "exp_margin", "exp_total", "exp_home_score",
              "exp_away_score", "margin_sd", "total_sd")
    values = [row.get(k) for k in fields] + [row[side].get("elo") for side in ("home", "away")]
    return (all(type(x) in (int, float) and math.isfinite(x) for x in values)
            and 0 <= row["p_home"] <= 1 and 0 <= row["p_away"] <= 1
            and abs(row["p_home"] + row["p_away"] - 1) < 1e-5
            and row["margin_sd"] > 0 and row["total_sd"] > 0)


def split_forecasts(games, generated_at, withheld=()):
    """Match the Next reader for both legacy mixed slates and split publications."""
    generated = timestamp(generated_at)
    if generated is None:
        raise ValueError("Invalid forecast generation time")
    eligible, schedule = {}, {}
    for row in withheld:
        fixture = _fixture(row)
        if fixture:
            schedule[fixture["game_id"]] = fixture
    for row in games:
        fixture = _fixture(row)
        if not fixture:
            continue
        key = fixture["game_id"]
        if key in schedule:
            continue
        if pregame_tip(row, generated) is None:
            schedule[key] = fixture
            eligible.pop(key, None)
        elif key not in eligible and _valid_estimate(row):
            # A malformed legacy price cannot count as a priced or flagged game.
            if row.get("value") is not None and (not isinstance(row["value"], dict) or not row["value"]):
                row = {k: v for k, v in row.items() if k != "value"}
            eligible[key] = row
    return sorted(eligible.values(), key=lambda g: timestamp(g["date_utc"])), list(schedule.values())
