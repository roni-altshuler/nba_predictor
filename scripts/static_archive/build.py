"""Build the isolated Hardwood archive. No network or dependency on Next or backend/data."""
import argparse
from datetime import date
from hashlib import sha256
from html import escape
import json
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BASE = '/nba_predictor/'
SERIES = 'seasons/2026/series/18v24'
# Each revision requires a content and attribution review. Never glob the repository.
PINS = {
    'finals-2026': '6159c7e7a7bc1c74da18c55af84c565477a6e5956e94eb341996ab2b5a012748',
    'ny-2027': 'aa73a048891f58b2d2829237e291990c366006bb12f1d66bb6ab64e63349fffd',
    'sa-2027': '56486208ae5e07881d67819153c3e7f29338cda2ba1c93da5b28a258ac4ecfe2',
    'people': '9f5c5f7dd5499da73c6f8571d566930eca8b9aac499659d0fe31aea21af4d3fd',
}
NAV = [('', 'Home'), ('games', 'Games'), ('seasons', 'Seasons'), ('season', 'Teams'),
       ('accuracy', 'Forecasts'), ('about', 'Sources')]
STATS = ('points', 'rebounds', 'assists')


def checked(path, expected):
    content = path.read_bytes()
    if sha256(content).hexdigest() != expected:
        raise ValueError(f'Unreviewed input {path.name}')
    return content


def url(route):
    return BASE + (route + '/' if route else '')


def link(route, label, fragment=''):
    return f'<a href="{url(route)}{fragment}">{escape(label)}</a>'


def day(value):
    d = date.fromisoformat(value)
    return f'{d.strftime("%B")} {d.day}, {d.year}'


def credit(key, item):
    return (f'<a rel="noreferrer" href="{escape(item["source"])}">{key} '
            f'({item["source"].split("oldid=")[1]})</a>')


def frame(route, title, content, section, footer):
    nav = ''.join(f'<a href="{url(path)}"' +
                  (' aria-current="page"' if path == route else
                   ' aria-current="location"' if path == section else '') +
                  f'>{label}</a>' for path, label in NAV)
    return f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; img-src 'self'; script-src 'self'; base-uri 'none'; form-action 'self'">
<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow">
<title>{escape(title)} · Hardwood archive</title>
<link rel="stylesheet" href="{BASE}archive.css"><link rel="icon" href="{BASE}hardwood.png">
<script defer src="{BASE}browse.js"></script></head>
<body><a class="skip" href="#content">Skip to content</a>
<header><div><a class="brand" href="{BASE}"><img alt="" width="46" height="46" src="{BASE}hardwood.png">Hardwood</a>
<span class="tag">Basketball archive</span></div><nav aria-label="Sections">{nav}</nav></header>
<main id="content" tabindex="-1"><p class="stamp">Historical records · Checked December 26, 2026</p>
<h1>{escape(title)}</h1>{content}</main>
<footer><p>Archive only. No live scores, upcoming fixtures or current predictions.</p>{footer}</footer>
</body></html>
"""


def game_rows(games):
    rows = []
    for g in games:
        n = g['gameNumber']
        a, h = g['away'], g['home']
        rows.append(f"""<li id="game-{n}" data-day="{g['day']}" data-margin="{abs(g['awayScore'] - g['homeScore'])}">
<a class="score" href="{url('games/' + g['gameId'])}#player-box-scores">
<span>Game {n} <time datetime="{g['day']}">{day(g['day'])}</time></span>
<strong>{a} {g['awayScore']} <span>at</span> {h} {g['homeScore']}</strong>
<span>Final →</span></a></li>""")
    return '<ol class="scores">' + ''.join(rows) + '</ol>'


def results(games):
    options = ''.join(f'<option value="{g["day"]}">{day(g["day"])}</option>' for g in games)
    return f"""<p>2025–26 Finals only · Dates in Eastern time. No live schedule or predictions.</p>
<form data-filter hidden><label for="date">Game date</label>
<select id="date" name="date"><option value="">All five games</option>{options}</select>
<button>Show results</button> <a href="./">Clear filters</a></form>
<p role="status" id="match-count"></p>
<noscript>Filters need JavaScript. All five archived games appear below.</noscript>
{game_rows(games)}<p>{link(SERIES, 'Full series and participants')}</p>"""


def person(names, identity):
    return link('players', names[identity], '#' + quote(identity, safe=':'))


def directory(teams, finals, names):
    # A single document, indexed only by the reviewed editorial namespace.
    records = {identity: [] for identity in names}
    for t, row in finals['teams'].items():
        series = link(SERIES, t + ' · June 2026 Finals', '#participants')
        records[row['coach']].append(f'{series} · Head coach')
        for p in row['players']:
            records[p['id']].append(f'{series} · {p["games"]} appearances · {p["starts"]} starts · '
                                    f'{p["ppg"]:.1f} points per appearance')
    for t, row in teams.items():
        roster_link = link('teams/' + t, t + ' · ' + day(row['asOf']), '#team-players')
        records[row['coach']].append(f'{roster_link} · Head coach')
        for p in row['players']:
            records[p['id']].append(f'{roster_link} · No. {p["number"]} · {p["position"]}')
    cards = []
    for identity, entries in records.items():
        if not entries or not identity.startswith('enwiki:'):
            raise ValueError('Unsupported identity')
        lines = ''.join(f'<p>{entry}</p>' for entry in entries)
        cards.append(f'<article class="panel" id="{escape(identity)}" tabindex="-1">'
                     f'<h2>{escape(names[identity])}</h2>{lines}</article>')
    return ('<p>June series statistics and December rosters are separate records. '
            'A missing entry does not establish absence or injury.</p>' + ''.join(cards))


def roster(team, names):
    def row(p):
        kind = ' · Two-way' if p['twoWay'] else ''
        return (f'<tr><th scope="row">{person(names, p["id"])}</th>'
                f'<td>{p["number"]}</td><td>{p["position"]}{kind}</td></tr>')

    return f"""<section id="team-players" tabindex="-1">
<h2 id="roster-heading">2026–27 roster</h2>
<p>Source updated {day(team['asOf'])} · Head coach {person(names, team['coach'])}</p>
<p>This dated list does not establish a starting lineup, injury status or June participation.</p>
<label hidden id="find-label">Find a player <input id="player" type="search" autocomplete="off"></label>
<p role="status" id="found"></p>
<table><caption>Players listed on {day(team['asOf'])}</caption>
<thead><tr><th scope="col">Player</th><th scope="col">No.</th><th scope="col">Position</th></tr></thead>
<tbody id="roster">{''.join(row(p) for p in team['players'])}</tbody></table></section>
<p>{link(SERIES, 'See the separate June 2026 Finals participants')}</p>"""


def series_table(team, data, names):
    rows = ''.join(f'<tr><th scope="row">{person(names, p["id"])}</th><td>{p["games"]}</td>'
                   f'<td>{p["starts"]}</td><td>{p["ppg"]:.1f}</td></tr>' for p in data['players'])
    return f"""<section><h3>{team}</h3><p>Head coach {person(names, data['coach'])}</p>
<table><caption>All five games · PPG means points per appearance</caption>
<thead><tr><th scope="col">Player</th><th scope="col">Games</th><th scope="col">Starts</th>
<th scope="col">PPG</th></tr></thead><tbody>{rows}</tbody></table></section>"""


def game_detail(g, finals, names, teams):
    n = g['gameNumber']
    def leaders(side):
        team = g[side]
        parts = []
        for label in STATS:
            stat = g[side + 'Leaders'][label]
            tied = ', '.join(person(names, i) for i in stat['ids'])
            parts.append(f'<dt>{label.title()} · {stat["value"]}</dt><dd>{tied}</dd>')
        return f'<section class="panel"><h3>{teams[team]["name"]}</h3><dl>{"".join(parts)}</dl></section>'

    result = ''.join(f'<div>{teams[g[k]]["name"]}<strong>{g[k+"Score"]}</strong></div>'
                     for k in ('away', 'home'))
    switches = ''.join(f'<a href="{url("games/"+x["gameId"])}#player-box-scores" ' +
                       ('aria-current="page"' if n == x['gameNumber'] else '') +
                       f'>Game {x["gameNumber"]}</a>' for x in finals['games'])
    return f"""<section id="player-box-scores" tabindex="-1">
<p>{day(g['day'])} ET · {escape(g['venue'])} · Final</p>
<div id="game-stats" tabindex="-1" class="board">{result}</div>
<nav class="switch" aria-label="Finals games">{switches}</nav>
<h2 id="finals-heading">Game leaders</h2><div class="pair">{leaders('away')}{leaders('home')}</div>
<p id="game-line-comparison" tabindex="-1">Leaders include ties. Full player lines, comparisons and play-by-play are unavailable.</p>
<p id="recorded-forecast" tabindex="-1">Pregame estimates are unavailable in this edition. {link("accuracy", "Forecast coverage", "#published-record")}</p>
<p>{link(SERIES, 'Full series and participants')} · {link('results', 'All results', '#game-'+str(n))}</p></section>"""


def pages(data):
    finals, names = data['finals-2026'], data['people']
    games = finals['games']
    teams = {row['team']: row for row in (data['ny-2027'], data['sa-2027'])}
    sources = ' · '.join([credit('Finals', finals), credit('NY roster', teams['NY']),
                          credit('SA roster', teams['SA'])])
    footer = (f'<p>Adapted from Wikipedia contributors · {sources}. Selected tables, indexed names '
              f'and reformatted scores under <a rel="license noreferrer" href="{finals["license"]}">CC BY-SA 4.0</a>.</p>'
              f'<p>{link("about", "Sources and coverage")} · <a href="{BASE}LICENSE.txt">Code license</a></p>')
    result = {}
    def put(route, title, body, section=None):
        key = route + '/index.html' if route else 'index.html'
        if route == '404':
            key = '404.html'
        result[key] = frame(route, title, body, section, footer)

    team_list = ''.join(f'<a class="panel" href="{url("teams/"+t)}#team-players"><strong>{r["name"]}</strong>'
                        f'<span>Roster · {day(r["asOf"])}</span></a>' for t, r in teams.items())
    roster_links = f'<div class="pair">{team_list}</div>'
    directory_link = f'<p>{link("players", "Players and coaches")}</p>'
    put('players', 'Players and coaches', directory(teams, finals, names), 'season')
    recap = link(SERIES, 'Explore the five-game series')
    year_links = f"""<div class="pair">
<a class="panel" href="{url('seasons/2026')}"><strong>2025–26</strong><span>Finals · June 2026</span></a>
<a class="panel" href="{url('seasons/2027')}"><strong>2026–27</strong><span>Two December roster snapshots</span></a></div>"""
    status = '<p>This archive has no verified upcoming games, live updates or current win probabilities.</p>'
    put('', '2026 Finals', f"""<p class="lead">New York won the series 4–1 against San Antonio.</p>
{status}<section id="home-games" tabindex="-1"><h2>Final scores</h2>
<p>Away team first · Eastern dates · Select a game for its leaders.</p>{game_rows(games)}
<p>{recap} · {link('games', 'Filter by date')}</p></section>
<section id="home-teams" tabindex="-1"><h2>2026–27 teams</h2>
<div id="home-players" tabindex="-1"><p>Separate December rosters, recorded after the Finals.</p>{roster_links}{directory_link}</div></section>""")
    for route, title in [('games', 'Games'), ('results', 'Results'), ('seasons/2026/games', '2025–26 results')]:
        put(route, title, results(games), 'games')
    put('seasons', 'Seasons', '<p>Choose a season to see its available records.</p>'+year_links)
    put('seasons/2026', '2025–26 season', f'<h2>Finals</h2><p>{recap} · {link("seasons/2026/games", "Filter results")}</p>'+game_rows(games), 'seasons')
    put('seasons/2027', '2026–27 season', status+roster_links, 'seasons')
    put('seasons/2027/games', '2026–27 games', status+'<p>No results for this season are included here.</p>'+year_links, 'seasons')
    put('season', 'Teams and players', '<p>2026–27 · Dated records for two teams only.</p>'+roster_links+directory_link)
    for team, row in teams.items():
        put('teams/'+team, row['name'], roster(row, names), 'season')
    tables = ''.join(series_table(teams[t]['name'], finals['teams'][t], names) for t in teams)
    put(SERIES, '2026 Finals · New York 4–1 San Antonio',
        '<p>Final results through June 13, 2026 · Eastern dates</p>'+game_rows(games)+
        '<h2 id="participants">Series participants</h2><p>Starts and appearances cover the entire series. '
        'They cannot identify lineups during play.</p>'+tables, 'seasons')
    for g in games:
        put('games/'+g['gameId'], f'2026 Finals · Game {g["gameNumber"]}',
            game_detail(g, finals, names, teams), 'games')
    put('accuracy', 'Forecast coverage', status+"""<section id="published-record" tabindex="-1">
<h2>How to read the record</h2><p>Only a first eligible prediction saved before tip and matched to a settled result
can count toward the first-pick record. A reconstruction after the game cannot count. This archive does not
contain the timestamped ledger or report an accuracy rate.</p></section>"""+year_links)
    put('about', 'Sources and coverage', f"""<p>These pages preserve five games in June 2026 and two
roster snapshots from December 2026. They do not update automatically.</p>
<h2>Source revisions</h2><p>Wikipedia contributors · {sources}</p>
<p>We selected fields, indexed names and linked the records to existing team and game identifiers.
This edition reformats those adaptations. Dates on roster pages reflect the source update,
not a transfer timestamp. Game leaders come from a retrospective summary, not a live feed.</p>
<p>The adapted material, including the name index, is available under
<a href="{finals['license']}" rel="license noreferrer">Creative Commons Attribution-ShareAlike 4.0</a>.
That license does not cover other providers’ data or team marks. The source code is separately licensed.</p>
<h2>Missing coverage</h2><p>This edition omits provider game feeds, injuries, prices, predictions, full player game logs
and the rest of the season archive. Follow a source link to open its original revision on Wikipedia.</p>{year_links}""")
    # Preserve useful return routes for saved links without simulating live features.
    for path, title in [('allstar', 'All-Star games'), ('playoffs', 'Playoff race'), ('bracket', 'Playoff bracket'),
                        ('upsets', 'Upsets'), ('lab', 'Forecast Lab'), ('predict', 'Head to head'),
                        ('ratings', 'Team ratings'), ('preview', 'Season preview')]:
        put(path, title, f'<p>{title} is outside this limited archive.</p>{status}<p>{recap}</p>{year_links}')
    recovery = ''.join(f'<a hidden data-game="{g["gameId"]}" href="{url("games/"+g["gameId"])}">'
                       f'Open Finals Game {g["gameNumber"]}</a>' for g in games)
    put('404', 'Outside this archive', f"""<p>This address is outside the saved edition.</p>
<section id="missing-player"><h2>Looking for a player?</h2>
<p>Individual game lines are unavailable. ESPN IDs have no verified match in this directory.
A game link does not confirm a player’s participation.</p>
{recovery}{directory_link}</section>{year_links}<p>{link("", "Return to Hardwood")}</p>""")
    return result


def build(target):
    inputs = {k: json.loads(checked(ROOT / 'src/data/people' / (k+'.json'), h)) for k,h in PINS.items()}
    files = {name: body.encode() for name, body in pages(inputs).items()}
    files.update({name: (HERE / name).read_bytes() for name in ('archive.css', 'browse.js')})
    files['hardwood.png'] = checked(ROOT / 'docs/assets/hardwood.png', 'f7e844925523aad30c586db10b2b53e681303451e973d582c4a47e3f9532e911')
    files['LICENSE.txt'] = checked(ROOT / 'LICENSE', '2e28ecff40a7669a3b32129e1915adee1510acbc5041daf591c80c63a511627c')
    files['.nojekyll'] = b''
    size = sum(map(len, files.values()))
    if len(files) != 34 or size > 250_000:
        raise ValueError('Unexpected archive size or path count')
    if target.name != BASE.strip('/'):
        raise ValueError('Use a fresh nba_predictor directory')
    target.mkdir(parents=True, exist_ok=False)
    for key, value in files.items():
        path = target / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(value)
    print(f'{len(files)} files, {size} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target', type=Path, help='New, empty output location under the project name')
    build(parser.parse_args().target)
