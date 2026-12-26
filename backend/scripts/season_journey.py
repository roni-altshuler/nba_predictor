"""Preserve daily playoff forecasts and the latest committed pre-tip game outlook.

Daily runs read the *previous* committed schedule before the refresh replaces
it. --backfill walks the same published files in first-parent order, without
rerunning models on results that were unavailable at the time.
"""
import argparse
import json
import subprocess
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from backend.services.forecast.cutoff import pregame_tip, timestamp

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'backend' / 'data'
HISTORY = DATA / 'history'
PREDICTIONS = 'backend/data/predictions'
ET = ZoneInfo('America/New_York')


def instant(value):
    dt = datetime.fromisoformat(value.replace('Z', '+00:00'))
    if dt.tzinfo is None:
        raise ValueError('Publication times require a timezone')
    return dt


def checkpoint(projection, ratings):
    for field in ('season', 'generated_at'):
        if projection[field] != ratings[field]:
            raise ValueError(f'Mismatched {field} in playoff publication')
    marks = {t['team_id']: t['abbreviation'] for t in ratings['teams']}
    probabilities = {marks[t['team_id']]: t['p_playoffs'] for t in projection['teams']}
    if (not probabilities or len(probabilities) != len(projection['teams'])
            or len(probabilities) != len(ratings['teams'])
            or not all(0 <= p <= 1 for p in probabilities.values())):
        raise ValueError('Invalid playoff probabilities or team identities')
    generated = projection['generated_at']
    return dict(date=instant(generated).astimezone(ET).date().isoformat(),
                generated_at=generated, games_played=projection['games_played'],
                probabilities=probabilities)


def remember_games(saved, schedule, committed):
    """Only retain near-tip calls verifiably committed before the advertised start."""
    generated = timestamp(schedule.get('generated_at'))
    if generated is None or generated > committed:
        return
    # An explicit hold or a conflicting in-play duplicate must also win when
    # recovering older schedules. Never replace an earlier admissible call.
    blocked = {g['game_id'] for g in schedule.get('withheld', [])}
    blocked.update(g['game_id'] for g in schedule['games'] if pregame_tip(g, generated) is None)
    for game in schedule['games']:
        key = game['game_id']
        if key in blocked:
            continue
        tip = instant(game['date_utc'])
        if committed >= tip or tip - generated > timedelta(days=3):
            continue
        if key in saved and instant(saved[key]['generated_at']) >= generated:
            continue
        saved[key] = dict(home=game['home']['abbreviation'], away=game['away']['abbreviation'],
                          generated_at=schedule['generated_at'], tipoff=game['date_utc'],
                          committed_at=committed.isoformat(), p_home=game['p_home'],
                          exp_margin=game['exp_margin'], exp_total=game['exp_total'],
                          version=schedule.get('model_version'))


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT).decode().strip()


def read(name, revision=None):
    file = f'{PREDICTIONS}/{name}.json'
    return json.loads(git('show', f'{revision}:{file}') if revision else (ROOT / file).read_text())


def archive(file, season, field):
    path = HISTORY / f'{file}_{season}.json'
    if not path.exists():
        return path, {}
    data = json.loads(path.read_text())
    if data['season'] != season or not isinstance(data[field], dict):
        raise ValueError(f'Invalid journey archive: {path}')
    return path, data[field]


def publish(path, season, **values):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(dict(season=season, **values), separators=(',', ':'), sort_keys=True))
    tmp.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--backfill', action='store_true')
    args = parser.parse_args()
    current = read('season_projections')
    season = current['season']
    path, points = archive('playoff_race', season, 'days')
    calls = {}
    revisions = (git('log', '--first-parent', '--reverse', '--format=%H %cI', '--',
                     f'{PREDICTIONS}/game_forecasts.json').splitlines()
                 if args.backfill else [git('show', '-s', '--format=%H %cI', 'HEAD')])
    for revision in revisions:
        sha, committed = revision.split()
        schedule = read('game_forecasts', sha)
        year = schedule['season']
        if year != season and args.backfill:
            continue
        if year not in calls:
            calls[year] = archive('pregame', year, 'games')
        remember_games(calls[year][1], schedule, instant(committed))
        if args.backfill:
            projection = read('season_projections', sha)
            if projection['season'] == season:
                point = checkpoint(projection, read('power_ratings', sha))
                points[point['date']] = point
    point = checkpoint(current, read('power_ratings'))
    points[point['date']] = point
    publish(path, season, days=points)
    for year, (file, games) in calls.items():
        publish(file, year, games=games)
        print(year, len(games), 'pre-tip calls')
    print(season, len(points), 'playoff checkpoints')


if __name__ == '__main__':
    main()
