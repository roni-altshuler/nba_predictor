// Run against a production server. Uses committed schedules and archive IDs.
import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const base = process.env.QA_BASE || 'http://127.0.0.1:3249'
const json = async path => JSON.parse(await readFile('backend/data/' + path + '.json', 'utf8'))
// Exercise the served schedule. Raw older exports may still carry late calls.
const response = await fetch(new URL('/api/v1/games', base))
assert.equal(response.status, 200)
const schedule = await response.json()
for (const game of schedule.games) {
  assert.ok(Date.parse(schedule.generated_at) < Date.parse(game.date_utc), game.game_id)
}
const current = (await json('history/seasons')).seasons[0].season
const file = await json('history/season_' + current)
const pregame = await json('history/pregame_' + current).catch(() => ({ games: {} }))
const recent = file.games.findLast(g => pregame.games[g.id] && g.q_home && !g.ot)
const browser = await chromium.launch({ executablePath: process.env.QA_BROWSER })
const issues = []
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width > 500 ? 960 : 844 }, reducedMotion: 'reduce' })
    page.setDefaultTimeout(90000)
    page.on('pageerror', e => issues.push([page.url(),String(e)]))
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      return url.origin === new URL(base).origin && !url.pathname.startsWith('/api/live')
        ? route.continue() : route.abort()
    })
    async function visit(path) {
      const res = await page.goto(base + path, { waitUntil: 'domcontentloaded' })
      assert.equal(res.status(), 200, path)
      await page.locator('main h1').first().waitFor({ state: 'attached' })
    }
    async function scan(name) {
      await page.waitForTimeout(450)
      await page.evaluate(() => document.fonts.ready)
      await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' })
      const problems = await page.evaluate(async () => {
        const result = await window.axe.run(document, { runOnly: {type:'tag', values:['wcag2a','wcag2aa']} })
        return {overflow: document.documentElement.scrollWidth > innerWidth,
          violations: result.violations.map(v => [v.id, v.nodes.slice(0,2).map(n => [n.target, n.failureSummary])])}
      })
      if (problems.overflow || problems.violations.length) issues.push({width, name, ...problems})
      if (process.env.QA_OUT) await page.screenshot({path: process.env.QA_OUT + '/' + name + '-' + width + '.png'})
      console.log(width, name, page.url(), JSON.stringify(problems))
    }
    await visit('/')
    await scan('home')
    if (width < 500) {
      await page.getByRole('button',{name:'More', exact:true}).click()
      await page.getByRole('dialog').getByRole('link',{name:'Games',exact:true}).waitFor()
      await page.keyboard.press('Escape')
    }
    const withheld = schedule.withheld?.find(game => !file.games.some(g => g.id === game.game_id))
    if (withheld) {
      assert.equal('p_home' in withheld || 'value' in withheld || 'elo' in withheld.home, false)
      await visit('/games/' + withheld.game_id)
      await page.getByRole('heading', { name: 'Forecast unavailable for this update' }).waitFor()
      assert.equal(await page.locator('#forecast').count(), 0)
      await scan('withheld')
      await page.locator('main a[href="/accuracy#published-record"]').click()
      await page.locator('#published-record').waitFor()
    }
    if (schedule.games.length) {
      await visit('/games/' + schedule.games[0].game_id)
      await page.locator('main a[href^="/lab?game="]').waitFor()
      await scan('forecast')
    }
    await visit('/results')
    await page.getByRole('combobox',{name:'Competition',exact:true}).waitFor()
    await scan('results')
    await page.getByRole('combobox',{name:'Season',exact:true}).selectOption('2024')
    await page.waitForURL('**/seasons/2024/games*')
    const competition = page.getByRole('combobox',{name:'Competition',exact:true})
    await competition.selectOption('cup')
    await page.getByRole('heading',{name:/67 finals/i}).waitFor()
    await page.getByRole('combobox',{name:'Team',exact:true}).selectOption('LAL')
    await page.getByText(/in this view ·/).first().waitFor()
    await page.locator('.result-row').first().click()
    await page.getByText('Historical backtest', {exact:true}).first().waitFor()
    await page.goBack()
    await page.getByRole('combobox',{name:'Team',exact:true}).waitFor()
    assert.equal(await page.getByRole('combobox',{name:'Team',exact:true}).inputValue(),'LAL')
    await page.getByRole('button',{name:'Reset', exact:true}).click()
    await competition.selectOption('finals')
    await page.getByRole('heading',{name:/5 finals/i}).waitFor()
    await scan('finals')
    for (const key of ['preseason','allstar']) {
      await visit('/seasons/2026/games?competition=' + key)
      assert.equal(await page.getByRole('combobox', {name:'Competition',exact:true}).inputValue(),key)
      await page.locator('.result-row').first().click()
      await page.waitForURL('**/games/*')
      console.log(key, page.url())
      await page.getByText(/Exhibition · results only/i).waitFor()
    }
    if (recent) {
      await visit('/games/' + recent.id)
      const review = page.locator('#game-review')
      if (await review.getByText('First saved forecast', {exact:true}).count()) {
        await review.getByText(/Later estimates are excluded/).waitFor()
      } else {
        await review.getByText('Saved pregame forecast', {exact:true}).waitFor()
      }
      await page.getByRole('button',{name:/^Q2/}).click()
      await page.getByText(/End of Q2/).waitFor()
      await scan('review')
    }
    await visit('/seasons/2004/games?competition=finals')
    await page.getByRole('heading',{name:/5 finals/i}).waitFor()
    assert.equal(await page.getByText('Result only', {exact:true}).count(),5)
    await visit('/playoffs?team=POR')
    await page.locator('#team-path').waitFor()
    await page.locator('#team-path h2').filter({hasText:'Portland'}).waitFor()
    assert.equal(await page.locator('button.race-row').count(),15)
    for (const slider of await page.getByRole('slider').all()) {
      const was = await slider.getAttribute('aria-valuetext')
      await slider.press('Home')
      if (was === await slider.getAttribute('aria-valuetext')) await slider.press('End')
      assert.notEqual(was, await slider.getAttribute('aria-valuetext'))
    }
    await page.evaluate(() => window.scrollTo(0,0))
    await scan('race')
    await page.getByRole('button',{name:/^Eastern/i}).click()
    await page.getByRole('button',{name:/Boston Celtics/}).click()
    await page.waitForURL('**/playoffs?team=BOS')
    await page.reload()
    await page.locator('#team-path h2').filter({hasText:'Boston Celtics'}).waitFor()
    await page.close()
  }
  assert.deepEqual(issues,[])
} finally {
  await browser.close()
}
