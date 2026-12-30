// The complete archive is readable without scripts. Filters operate on existing rows.
const form = document.querySelector('[data-filter]')
if (form) {
  const query = new URLSearchParams(location.search)
  const date = query.get('date') || ''
  const keys = ['date', 'team', 'competition', 'season', 'year', 'month', 'show']
  const close = query.get('show') === 'close'
  const validScope = keys.every(key => query.getAll(key).length <= 1) &&
    ['', 'NY', 'SA'].includes(query.get('team') || '') &&
    ['', '2026-06'].includes(query.get('month') || '') &&
    ['', '2026'].includes(query.get('year') || '') &&
    (!query.get('show') || close) &&
    ['', 'playoffs', 'finals'].includes(query.get('competition') || '') &&
    ['', '2026'].includes(query.get('season') || '')
  const games = Array.from(document.querySelectorAll('[data-day]'))
  const select = document.querySelector('#date')
  if (games.some(game => game.dataset.day === date)) select.value = date
  if (!validScope || (date && !select.value)) {
    const invalid = new Option('Outside this archive', '', true, true)
    invalid.disabled = true
    select.add(invalid)
  }
  form.hidden = false
  for (const game of games) {
    game.hidden = !validScope || (!!date && date !== game.dataset.day) ||
      (close && Number(game.dataset.margin) > 5)
  }
  const count = games.filter(game => !game.hidden).length
  const label = count === 1 ? '1 archived game' : count + ' archived games'
  document.querySelector('#match-count').textContent = count
    ? label + (close ? ' decided by five points or fewer' : '')
    : 'No archived game matches these filters. Clear filters to see all five Finals games.'
}
const search = document.querySelector('#player')
if (search) {
  const rows = Array.from(document.querySelectorAll('#roster tr'))
  const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
  function filterPlayers() {
    const value = fold(search.value)
    for (const row of rows) row.hidden = !fold(row.cells[0].textContent).includes(value)
    const count = rows.filter(row => !row.hidden).length
    document.querySelector('#found').textContent = count ? count + ' of ' + rows.length + ' listed players' : 'No match. Clear the name to see the full roster.'
  }
  document.querySelector('#find-label').hidden = false
  search.addEventListener('input', filterPlayers)
  window.addEventListener('pageshow', filterPlayers)
  filterPlayers()
}

// A fixed 404 body for every unmatched URL. Do not reflect IDs or infer a player match.
if (document.querySelector('#missing-player') &&
    /^\/nba_predictor\/players\/espn\/[1-9]\d{0,15}\/?$/.test(location.pathname)) {
  document.querySelector('h1').textContent = 'Player line unavailable'
  document.title = 'Player line unavailable · Hardwood archive'
  const ids = new URLSearchParams(location.search).getAll('game')
  if (ids.length === 1) {
    for (const link of document.querySelectorAll('[data-game]')) {
      if (ids[0] === link.dataset.game) link.hidden = false
    }
  }
}
