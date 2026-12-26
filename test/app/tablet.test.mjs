// The tablet app (Padel Punto Panel) works out game, set and match ball itself from the messages
// of the watch. This plays whole matches on the simulated watch under every kind of rules and
// checks what the tablet would show against the scoring of the watch (utils/score.js).
// Needs the tablet app next to this repository (../Panel, repo app-android); skipped without it,
// except in the release check (PP_NEED_PANEL=1), where a missing tablet app is an error.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import vm from 'node:vm'
import { w, startMatch, tapTeam } from './helpers.mjs'
import { newMatch, addPoint, pointLabels } from '../../utils/score.js'
import { scoreMessage } from '../../utils/panelMessage.js'
import { MAX_NAME } from '../../utils/i18n.js'
import { STRINGS as LOCALES } from '../../locales/index.js'
import { COLOR_KEYS } from '../../utils/config.js'

const DESIGNS = new URL('../../../Panel/app/src/main/assets/designs/', import.meta.url)
// The scripts every design loads, in its order (SCRIPTS in test/load.mjs of the tablet app).
const SCRIPTS = ['texts.js', 'score.js', 'home.js', 'panel.js']
const skip = existsSync(DESIGNS) ? false : 'the tablet app is not next to this repository'

test('tablet: the tablet app is there when a release needs it', () => {
  if (skip && process.env.PP_NEED_PANEL === '1') assert.fail(`${skip} (../Panel): clone app-android next to it`)
})

// The scripts of designs/ as the tablet loads them, without a page (as test/load.mjs of the tablet app).
function tablet() {
  const store = { getItem: () => null, setItem: () => {}, removeItem: () => {} }
  const ctx = vm.createContext({
    location: { search: '?lang=de', pathname: '/designs/arena.html' },
    navigator: { language: 'de' },
    sessionStorage: store,
    localStorage: store,
    setInterval: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
    addEventListener: () => {},
    document: { createElement: () => ({}), head: { appendChild: () => {} } },
  })
  ctx.window = ctx
  for (const f of SCRIPTS) vm.runInContext(readFileSync(new URL(f, DESIGNS), 'utf8'), ctx)
  return ctx
}

// The same numbers in every run, so a failure can be found again.
function random(seed) {
  let x = seed
  return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648
}

const RULES = [
  { mode: 'adv', bestOf: 3, games: 6, decider: 'set' },
  { mode: 'golden', bestOf: 3, games: 6, decider: 'mtb' },
  { mode: 'star', bestOf: 3, games: 6, decider: 'noTb' },
  { mode: 'adv', bestOf: 3, games: 4, decider: 'mtb7' },
  { mode: 'golden', bestOf: 1, games: 6, decider: 'set' },
  { mode: 'star', bestOf: 1, games: 4, decider: 'set' },
  { mode: 'adv', bestOf: 3, games: 4, decider: 'noTb' },
  { mode: 'golden', bestOf: 3, games: 4, decider: 'set' },
]
const WORD = { match: 'Matchball', set: 'Satzball', game: 'Spielball' }

RULES.forEach((rules, n) => {
  const name = `${rules.mode}, best of ${rules.bestOf}, ${rules.games} games, ${rules.decider}`
  test(`tablet: game, set and match ball as the scoring of the watch says (${name})`, { skip }, () => {
    const page = tablet()
    let balls = 0
    const rnd = random(4711 + n)
    w.files.set('cfg.json', JSON.stringify(rules))
    w.files.set('panel.json', JSON.stringify({ code: '4711', key: 'abcd1234' }))
    w.launch()
    startMatch()
    w.zos.ble.advertise('PPP-4711')
    for (let t = 0; t < 600; t += 50) w.tick(50)
    let s = newMatch({ ...rules, sides: 'fip', firstServer: 0 }, 0)
    // even teams make long sets, tiebreaks and deciding sets; a lead makes short ones
    const lead = 0.5 + (n % 3) * 0.08
    for (let i = 0; i < 600 && s.winner === null; i++) {
      const team = rnd() < lead ? 0 : 1
      s = addPoint(s, team).state
      tapTeam(team)
      w.tick(300)
      const m = JSON.parse(w.zos.ble.writes.at(-1))
      const where = `${JSON.stringify(rules)} point ${i + 1}: ${JSON.stringify(m)}`
      assert.deepEqual(
        m.r,
        { m: rules.mode, b: rules.bestOf, gs: rules.games, d: rules.decider },
        'the rules of this test',
      )
      if (s.winner !== null) {
        assert.deepEqual(m.p, ['', ''], where)
        const hint = page.toState(m).hint
        assert.deepEqual([hint[0], hint[1]], ['Sieg', s.winner], where)
        break
      }
      assert.deepEqual(m.p, pointLabels(s), `the message is the one of this point – ${where}`)
      // what the next point would win for each team, by the rules of the watch
      const next = [0, 1].map((x) => {
        const events = addPoint(s, x).events
        return WORD[['match', 'set', 'game'].find((e) => events.includes(e))] || null
      })
      const got = page.ballWord(m)
      const hinted = m.h && m.h.k !== 'tb' && m.h.k !== 'mtb'
      if (next[0] && next[1]) {
        // both can win it with the next point: only at a golden or star point, which has its own hint
        assert.ok(hinted, where)
        continue
      }
      if (hinted) continue
      const want = next[0] ? [next[0], 0] : next[1] ? [next[1], 1] : null
      assert.deepEqual(got && [got[0], got[1]], want, where)
      if (want) balls++
    }
    assert.notEqual(s.winner, null, 'the match ends')
    assert.ok(balls >= 5, `${balls} balls checked`)
  })
})

test('tablet: the longest score message stays well within one GATT value (512 bytes)', () => {
  // Two names of the longest length with letters that take 2 to 4 bytes, best of 3 with two
  // tiebreak sets and a long deciding set without tiebreak, a star point hint, a change of ends.
  const name = 'ÄÖÜßéñ🎾x'
  assert.equal([...name].length, MAX_NAME)
  const s = {
    ...newMatch({ mode: 'star', bestOf: 3, games: 6, decider: 'noTb' }),
    sets: [
      { g: [7, 6], tb: [27, 25] },
      { g: [6, 7], tb: [25, 27] },
    ],
    games: [27, 26],
    winner: null,
    startedAt: 1761951130000,
  }
  s.cfg = { ...s.cfg, names: [name, name], colors: [7, 6] }
  const text = scoreMessage(s, {
    e: 'switch',
    w: null,
    key: 'abcdefgh',
    now: s.startedAt + 6 * 3600 * 1000,
    labels: ['AD', '40'],
    server: 1,
    hint: { k: 'deuceN', n: 3 },
    sw: true,
  })
  const bytes = Buffer.byteLength(text, 'utf8')
  assert.ok(bytes < 400, `${bytes} bytes (about 300)`)
  assert.ok(JSON.parse(text).id > 0 && JSON.parse(text).t > 0, 'with a real id and time')
})

test('tablet: the padel words of the tablet are the ones of the watch, in every language', { skip }, () => {
  const page = tablet()
  const TEXTS = vm.runInContext('TEXTS', page)
  const pairs = {
    deuce: 'deuce',
    golden: 'golden',
    star: 'star',
    tb: 'tiebreak',
    mtb: 'matchTiebreak',
    switch: 'switchSides',
  }
  for (const lang of ['de', 'en', 'es', 'it', 'fr']) {
    const watch = LOCALES[lang]
    for (const [panelKey, watchKey] of Object.entries(pairs)) {
      assert.equal(TEXTS[lang][panelKey], watch[watchKey], `${lang}: ${panelKey}`)
    }
    assert.equal(TEXTS[lang].matchBall, watch.matchBall.replace(' {name}', ''), `${lang}: matchBall`)
  }
})

test('tablet: a team without a name has the same name on the tablet as on the watch (its color)', { skip }, () => {
  const page = tablet()
  const NAMES = vm.runInContext('COLOR_NAMES', page)
  for (const lang of ['de', 'en', 'es', 'it', 'fr']) {
    const watch = COLOR_KEYS.map((k) => LOCALES[lang][k].toUpperCase())
    assert.deepEqual([...NAMES[lang]], watch, lang) // copied: the array comes from another vm realm
  }
})
