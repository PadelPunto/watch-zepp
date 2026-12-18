// Start screen, clock, info and the serve page.
// The whole app on a simulated watch (test/mock/watch.mjs), used the way a player would.
// Run with: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { px } from '../mock/zos.mjs'
import { T, w, versionLabel, openOptions, openHistory, startMatch, points, ROUND, PANEL_BTN } from './helpers.mjs'

// ---- start screen, info, navigation ----

test('first start: start screen without "Weiter", own clock, no system bar', () => {
  w.launch()
  assert.equal(w.url, 'page/start')
  assert.deepEqual(w.texts(), ['18:00', 'Padel Punto', T.newGame])
  assert.equal(w.zos.statusBar, false)
})

// Under "Neues Spiel" a row of four round buttons, the same with and without "Weiter"; right of the
// logo the round Panel button.
const roundRow = () =>
  w
    .visible()
    .filter((x) => x.type === 'BUTTON' && x.props.normal_src && !/^img\/panel/.test(x.props.normal_src))
    .sort((a, b) => a.props.x - b.props.x)
const ICONS = ['img/cone.png', 'img/clock.png', 'img/history.png', 'img/gear.png']
const checkRow = () => {
  const row = roundRow()
  assert.deepEqual(
    row.map((b) => b.props.normal_src.replace('clock_on', 'clock')),
    ICONS,
  )
  const big = w.button(T.newGame).props
  for (const b of row) {
    assert.equal(b.props.y, row[0].props.y, 'one row')
    assert.ok(b.props.y >= big.y + big.h + px(10), 'under "Neues Spiel"')
    assert.ok(b.props.y + b.props.h <= px(410), 'clear of the rounded bottom')
  }
  const last = row.at(-1).props
  assert.ok(row[0].props.x >= px(18) && last.x + last.w <= px(372), 'clear of the rounded corners')
  for (let i = 1; i < row.length; i++) {
    assert.ok(row[i].props.x >= row[i - 1].props.x + row[i - 1].props.w + px(10), 'apart enough to hit')
  }
  const mid = (row[0].props.x + last.x + last.w) / 2
  // the Panel button: right of the logo, vertically centered on it, clear of the rounded corner
  const logo = w.visible().find((x) => x.type === 'IMG' && /logo/.test(x.props.src)).props
  const panel = w
    .visible()
    .find((x) => x.type === 'BUTTON' && /^img\/panel(_on)?\.png$/.test(x.props.normal_src || '')).props
  assert.ok(panel.x >= logo.x + logo.w + px(30), 'right of the logo')
  assert.ok(panel.x + panel.w <= px(372), 'clear of the right edge')
  assert.ok(Math.abs(panel.y + panel.h / 2 - (logo.y + logo.h / 2)) <= 1, 'centered on the logo')
  assert.ok(panel.y >= px(40), 'clear of the time and the rounded top')
  assert.ok(Math.abs(mid - px(195)) <= 1, 'centered')
}

test('round buttons under "Neues Spiel": training, court time, history, options; Panel right of the logo', () => {
  w.launch()
  checkRow()
  for (const [btn, url] of [
    [ROUND.training, 'page/training'],
    [ROUND.court, 'page/court'],
    [ROUND.history, 'page/history'],
    [PANEL_BTN.start, 'page/panel'],
    [ROUND.options, 'page/options'],
  ]) {
    w.closeApp()
    w.launch().tapAt(...btn)
    assert.equal(w.url, url)
  }
})

test('with an open match: "Weiter", "Neues Spiel" and the same row below', () => {
  w.launch()
  startMatch()
  points(0, 1)
  w.closeApp()
  w.launch()
  assert.equal(w.url, 'page/start')
  assert.deepEqual(w.texts(), ['18:00', 'Padel Punto', T.resume, T.newGame])
  const resume = w.button(T.resume).props
  assert.ok(resume.y + resume.h < w.button(T.newGame).props.y, '"Weiter" above')
  checkRow()
  openHistory()
})

test('the clock follows the minute and the 12-hour setting', () => {
  w.zos.hour12 = true
  w.launch()
  assert.ok(w.has('6:00'))
  w.tick(60100)
  assert.ok(w.has('6:01'))
})

test('info: "Über Padel Punto" at the end of the options, a card with the version; back returns', () => {
  w.launch()
  openOptions()
  assert.ok(w.has(T.secAbout.toUpperCase()), 'heading in ball color like the other sections')
  assert.equal(w.has('i'), false, 'no round "i" any more')
  const card = w.find(versionLabel())
  const done = w.button(T.done).props
  assert.ok(card.props.y < done.y, 'the card stands above "Fertig"')
  assert.equal(done.x + done.w / 2, px(195), '"Fertig" centered')
  assert.ok(w.has('›'))
  w.press(versionLabel())
  assert.equal(w.url, 'page/info')
  assert.ok(w.has('Version 2.0.0'))
  assert.ok(w.has('padel.punto.app@gmail.com'))
  assert.ok(w.has('Open source · free'))
  assert.equal(w.has('Toni & Claude AI'), false)
  assert.equal(w.has('PP-Team'), false)
  w.press(T.back)
  assert.equal(w.url, 'page/options')
  w.press(versionLabel()).swipe('right')
  assert.equal(w.url, 'page/options')
  w.press(versionLabel()).key('back')
  assert.equal(w.url, 'page/options')
  w.press(T.done)
  assert.equal(w.url, 'page/start')
})

test('the back key on the start screen closes the app', () => {
  w.launch().key('back')
  assert.equal(w.url, 'watchface')
})

test('"Wer schlägt auf?" shows both teams the match way round; "Abbrechen" goes back', () => {
  w.launch().press(T.newGame)
  assert.equal(w.url, 'page/serve')
  assert.deepEqual(w.texts(), ['18:00', T.whoServes, T.blue.toUpperCase(), T.green.toUpperCase(), T.cancel, T.random])
  w.press(T.cancel)
  assert.equal(w.url, 'page/start')
  assert.equal(w.files.has('match.json'), false)
})
