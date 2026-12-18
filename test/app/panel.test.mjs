// Tablet (Padel Punto Panel): the Panel button on the start screen, pairing with a tablet in its pairing window,
// forgetting it. Bluetooth is the master mock in test/mock/zos.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAR, CARD_Y, ROUND, PANEL_BTN, T, w, saved, log, startMatch, points, games, openTraining } from './helpers.mjs'
import { mstOffAllCb } from '../mock/zos.mjs'
import {
  SCAN_MS,
  RETRY_MS,
  ANSWER_MS,
  ANSWER_GRACE_MS,
  RESCAN_MS,
  CONNECT_MS,
  SCAN_RETRY_MS,
  SCAN_TRIES,
  WRITE_MS,
} from '../../utils/panel.js'

// The round Panel button right of the logo: its image, grey without a tablet, lime when paired.
const startPanel = () =>
  w.visible().find((x) => x.type === 'BUTTON' && /^img\/panel(_on)?\.png$/.test(x.props.normal_src || ''))?.props
    .normal_src
// The tablet button at the top of the options: "Panel koppeln", or "Panel · 4711" when paired.
function openPanel() {
  if (w.url !== 'page/options') w.tapAt(...ROUND.options)
  const code = w.files.has('panel.json') ? saved('panel').code : null
  w.press(code ? 'Panel · ' + code : T.panelButton)
  assert.equal(w.url, 'page/panel')
}
// Connect, profile and write each answer a moment later; time runs in small steps, so timers set
// on the way run too.
function settle(ms = 600) {
  for (let t = 0; t < ms; t += 50) w.tick(50)
}
// The tablet's answer to the pair message just written: "Passt" puts "=<check number>" in its name.
function answer(code) {
  w.zos.ble.advertise('PPP-' + code + '=' + JSON.parse(w.zos.ble.writes.at(-1)).n)
  w.flush()
}
function pairWith(name, label = T.panelPair) {
  w.press(label)
  w.zos.ble.advertise(name)
  settle()
  if (w.has(T.panelCheck)) answer(name.slice(4, 8))
}

test('panel: "Panel koppeln" at the top of the options opens the tablet page with an explanation', () => {
  w.launch()
  assert.equal(startPanel(), 'img/panel.png', 'grey Panel button on the start screen without a tablet')
  assert.equal(
    w.visible().some((x) => x.type === 'IMG' && /panel_link/.test(x.props.src || '')),
    false,
    'no board next to the time',
  )
  w.tapAt(...ROUND.options)
  const icon = w.visible().find((x) => x.type === 'IMG' && /panel_link/.test(x.props.src || ''))
  assert.equal(icon.props.src, 'img/panel_link_off.png', 'grey board in the button')
  openPanel()
  assert.ok(w.has(T.panel))
  assert.ok(w.has(T.panelHow))
  assert.ok(w.has(T.panelPair))
  assert.equal(w.zos.ble.scanning, false, 'no scan before "Koppeln"')
  w.press(T.back)
  assert.equal(w.url, 'page/options', 'back to the options')
})

test('panel: pairs with the tablet in its pairing window, sends the pair message, shows the code', () => {
  w.launch()
  openPanel()
  w.press(T.panelPair)
  assert.ok(w.zos.ble.scanning)
  assert.ok(w.has(T.panelSearch))
  assert.ok(w.has(T.cancel))
  assert.equal(w.has(T.panelPair), false)
  w.zos.ble.advertise('Galaxy Tab A7')
  w.zos.ble.advertise('PPP-2093') // a tablet without an open pairing window
  settle()
  assert.equal(w.zos.ble.writes.length, 0, 'only a tablet with "+" is taken')
  w.zos.ble.advertise('PPP-4711+')
  settle()
  assert.ok(w.zos.ble.scanning, 'scanning again, now for the answer')
  assert.equal(w.zos.ble.writes.length, 1)
  const msg = JSON.parse(w.zos.ble.writes[0])
  assert.equal(msg.v, 1)
  assert.equal(msg.e, 'pair')
  assert.match(msg.k, /^[0-9a-z]{8}$/)
  assert.equal(msg.dn, w.zos.device.deviceName)
  assert.ok(Number.isInteger(msg.n) && msg.n >= 10 && msg.n <= 99, 'check number')
  assert.equal(w.zos.ble.connections, 0, 'connection closed after pairing')
  assert.deepEqual(saved('panel'), { code: null, key: msg.k }, 'not paired before "Passt" on the tablet')
  assert.equal(w.url, 'page/panel')
  assert.ok(w.has(T.panelCheck), 'compare with the tablet')
  assert.ok(w.has(String(msg.n)), 'the check number is shown')
  assert.ok(w.zos.ble.scanning, 'waits for the answer in the name')
  w.zos.ble.advertise('PPP-4711') // the tablet renamed, nobody tapped yet
  w.zos.ble.advertise('PPP-4711=' + (msg.n === 99 ? 10 : msg.n + 1)) // another watch's number
  w.zos.ble.advertise('PPP-5555=' + msg.n) // another tablet
  assert.ok(w.has(T.panelCheck))
  answer('4711')
  assert.ok(w.zos.toasts.includes(T.panelPaired))
  assert.deepEqual(saved('panel'), { code: '4711', key: msg.k })
  assert.equal(w.zos.ble.scanning, false)
  assert.equal(w.url, 'page/panel')
  assert.equal(w.has(T.panelCheck), false)
  assert.ok(w.has('PPP-4711'))
  assert.ok(w.has(T.panelRepair))
  assert.ok(w.has(T.panelForget))
  w.press(T.back)
  assert.equal(w.url, 'page/options')
  assert.ok(w.has('Panel · 4711'), 'the button names the paired tablet')
  assert.ok(
    w.visible().some((x) => x.type === 'IMG' && x.props.src === 'img/panel_link_on.png'),
    'lime board',
  )
  w.press(T.done)
  assert.equal(startPanel(), 'img/panel_on.png', 'lime Panel button on the start screen')
})

test('panel: "Nein" at the check number forgets the tablet again and keeps the watch key', () => {
  w.launch()
  openPanel()
  w.press(T.panelPair)
  w.zos.ble.advertise('PPP-4711+')
  settle()
  const { k } = JSON.parse(w.zos.ble.writes[0])
  assert.ok(w.has(T.panelCheck))
  w.press(T.panelNo)
  assert.equal(w.url, 'page/panel')
  assert.equal(w.zos.ble.scanning, false, 'stops waiting')
  assert.deepEqual(saved('panel'), { code: null, key: k })
  assert.equal(w.has(T.panelCheck), false)
  assert.ok(w.has(T.panelPair), 'ready to pair again')
  w.press(T.back)
  assert.ok(w.has(T.panelButton), 'not paired')
})

test('panel: "Nein" on the tablet or no answer: not paired, an earlier tablet stays', () => {
  w.launch()
  openPanel()
  pairWith('PPP-4711+')
  const key = saved('panel').key
  assert.deepEqual(saved('panel'), { code: '4711', key })

  // "Nein" on the tablet opens its window again: "+" once the old advertisement is over
  w.press(T.panelRepair)
  w.zos.ble.advertise('PPP-2093+')
  settle()
  assert.ok(w.has(T.panelCheck))
  w.zos.ble.advertise('PPP-2093+') // still the old advertisement
  assert.ok(w.has(T.panelCheck))
  w.tick(ANSWER_GRACE_MS)
  w.zos.ble.advertise('PPP-2093+')
  w.flush()
  assert.ok(w.zos.toasts.includes(T.panelRefused))
  assert.deepEqual(saved('panel'), { code: '4711', key }, 'the paired tablet stays')
  assert.ok(w.has('PPP-4711'))

  // no answer: the tablet's window closed or it is out of reach
  w.press(T.panelRepair)
  w.zos.ble.advertise('PPP-2093+')
  settle()
  assert.ok(w.has(T.panelCheck))
  w.tick(ANSWER_MS + 100)
  assert.ok(w.zos.toasts.includes(T.panelNoAnswer))
  assert.equal(w.zos.ble.scanning, false)
  assert.deepEqual(saved('panel'), { code: '4711', key })

  // leaving the page while waiting stops it
  w.press(T.panelRepair)
  w.zos.ble.advertise('PPP-2093+')
  settle()
  w.swipe('right')
  assert.equal(w.url, 'page/options')
  assert.equal(w.zos.ble.scanning, false)
  assert.deepEqual(saved('panel'), { code: '4711', key })
})

test('panel: waiting for the answer scans anew, retries a scan that cannot start, needs storage', () => {
  w.launch()
  openPanel()
  // the scan for the answer cannot start at once (right after the disconnect), then it can
  w.press(T.panelPair)
  w.zos.ble.advertise('PPP-4711+')
  w.zos.ble.fail = 'scan'
  settle()
  assert.ok(w.has(T.panelCheck), 'still waiting')
  assert.equal(w.zos.ble.scanning, false)
  w.zos.ble.fail = null
  w.tick(SCAN_RETRY_MS)
  assert.ok(w.zos.ble.scanning, 'scanning after a retry')
  // a new scan every RESCAN_MS, so a watch that reports each device once still sees the new name
  w.zos.ble.scanning = false // the watch stopped reporting
  w.tick(RESCAN_MS)
  assert.ok(w.zos.ble.scanning, 'scan started anew')
  answer('4711')
  assert.ok(w.zos.toasts.includes(T.panelPaired))

  // a scan that never starts: no answer, not paired
  w.press(T.panelRepair)
  w.zos.ble.advertise('PPP-2093+')
  w.zos.ble.fail = 'scan'
  settle()
  w.flush()
  assert.ok(w.has(T.panelCheck))
  settle(SCAN_RETRY_MS * SCAN_TRIES)
  w.flush()
  assert.ok(w.zos.toasts.includes(T.panelNoAnswer))
  w.zos.ble.fail = null
  assert.equal(saved('panel').code, '4711')

  // storage full when "Passt" arrives: "Koppeln ging nicht", the earlier tablet stays
  w.zos.toasts.length = 0
  w.press(T.panelRepair)
  w.zos.ble.advertise('PPP-2093+')
  settle()
  globalThis.zosFull = true
  answer('2093')
  globalThis.zosFull = false
  assert.ok(w.zos.toasts.includes(T.panelFailed))
  assert.equal(saved('panel').code, '4711')
})

test('panel: no tablet in its pairing window, a failed connection or write: a message, nothing saved', () => {
  w.launch()
  openPanel()
  w.press(T.panelPair)
  w.tick(SCAN_MS + 100)
  assert.ok(w.zos.toasts.includes(T.panelNone))
  assert.equal(w.zos.ble.scanning, false)
  assert.equal(w.files.has('panel.json'), false)
  assert.ok(w.has(T.panelPair))

  for (const fail of ['connect', 'write', 'scan', 'profile', 'prepare', 'hang']) {
    w.zos.toasts.length = 0
    w.zos.ble.fail = fail
    pairWith('PPP-4711+')
    if (fail === 'hang') settle(CONNECT_MS) // the tablet never answers the connect
    assert.ok(w.zos.toasts.includes(T.panelFailed), fail)
    assert.ok(!w.has(T.panelCheck), `${fail}: no check number`)
    assert.equal(w.files.has('panel.json'), false, fail)
    assert.equal(w.zos.ble.connections, 0, fail)
  }
  w.zos.ble.fail = null
})

test('panel: "Abbrechen", swipe and back key stop the search', () => {
  w.launch()
  openPanel()
  w.press(T.panelPair)
  w.press(T.cancel)
  assert.equal(w.zos.ble.scanning, false)
  assert.ok(w.has(T.panelPair))
  assert.ok(w.has(T.panelHow))
  w.zos.ble.advertise('PPP-4711+')
  w.tick(SCAN_MS + 100)
  assert.deepEqual(w.zos.toasts, [], 'nothing comes back after cancelling')

  w.press(T.panelPair)
  w.swipe('right')
  assert.equal(w.url, 'page/options')
  assert.equal(w.zos.ble.scanning, false)
  openPanel()
  w.press(T.panelPair)
  w.key('back')
  assert.equal(w.url, 'page/options')
  assert.equal(w.zos.ble.scanning, false)
})

test('panel: forget keeps the watch key, pairing again sends the same key', () => {
  w.launch()
  openPanel()
  pairWith('PPP-4711+')
  const key = saved('panel').key
  w.press(T.panelForget)
  assert.ok(w.zos.toasts.includes(T.panelForgot))
  assert.deepEqual(saved('panel'), { code: null, key })
  assert.ok(w.has(T.panelPair))
  pairWith('PPP-2093+')
  assert.equal(JSON.parse(w.zos.ble.writes.at(-1)).k, key)
  assert.deepEqual(saved('panel'), { code: '2093', key })
  // "Neu koppeln" with a paired tablet replaces it
  pairWith('PPP-5555+', T.panelRepair)
  assert.deepEqual(saved('panel'), { code: '5555', key })
})

test('panel: the Panel button on the start screen opens the tablet page; back, swipe and key lead back to it', () => {
  w.launch()
  w.tapAt(...PANEL_BTN.start)
  assert.equal(w.url, 'page/panel')
  assert.ok(w.has(T.panelHow))
  w.press(T.back)
  assert.equal(w.url, 'page/start', 'back to the start screen, not the options')
  w.tapAt(...PANEL_BTN.start).swipe('right')
  assert.equal(w.url, 'page/start', 'swipe right')
  w.tapAt(...PANEL_BTN.start).key('back')
  assert.equal(w.url, 'page/start', 'back key')
  // Pairing rebuilds the page (check number, then the code): back still goes to the start screen.
  w.tapAt(...PANEL_BTN.start)
  pairWith('PPP-4711+')
  assert.deepEqual(saved('panel').code, '4711')
  assert.ok(w.has('PPP-4711'))
  w.press(T.back)
  assert.equal(w.url, 'page/start')
  assert.equal(startPanel(), 'img/panel_on.png')
  // "Entkoppeln" also rebuilds it.
  w.tapAt(...PANEL_BTN.start).press(T.panelForget)
  w.press(T.back)
  assert.equal(w.url, 'page/start')
  assert.equal(startPanel(), 'img/panel.png')
})

test('panel: the Panel button also with an open match; a damaged file means not paired', () => {
  w.launch()
  startMatch()
  points(0, 1)
  w.closeApp()
  w.files.set('panel.json', '{"code":"47","key":"x"}')
  w.launch()
  if (w.url === 'page/match') w.tapAt(...BAR.end).press(T.leave)
  assert.ok(w.has(T.resume), 'open match')
  assert.equal(startPanel(), 'img/panel.png')
  w.tapAt(...PANEL_BTN.open)
  assert.equal(w.url, 'page/panel', 'also beside the smaller logo')
  w.press(T.back)
  assert.equal(w.url, 'page/start')
  w.closeApp()
  w.files.set('panel.json', JSON.stringify({ code: '4711', key: 'abcd1234' }))
  w.launch()
  if (w.url === 'page/match') w.tapAt(...BAR.end).press(T.leave)
  assert.equal(startPanel(), 'img/panel_on.png')
})

// ---- during a match ----

const KEY = 'abcd1234'
const link = () => w.visible().find((x) => x.type === 'IMG' && /panel_link/.test(x.props.src || ''))
const sent = () => JSON.parse(w.zos.ble.writes.at(-1))
function pairedMatch() {
  w.files.set('panel.json', JSON.stringify({ code: '4711', key: KEY }))
  w.launch()
  startMatch()
}
function connect() {
  w.zos.ble.advertise('PPP-4711')
  settle()
}

test('match: connects to the paired tablet, sends the score on connect and after every point', () => {
  pairedMatch()
  assert.ok(w.zos.ble.scanning, 'searching from the start of the match')
  assert.equal(link().props.src, 'img/panel_link_off.png', 'gray while searching')
  w.zos.ble.advertise('PPP-1234') // another tablet
  settle()
  assert.equal(w.zos.ble.writes.length, 0)
  connect()
  assert.equal(link().props.src, 'img/panel_link_on.png', 'lime when connected')
  let m = sent()
  assert.equal(m.e, 'sync')
  assert.equal(m.v, 1)
  assert.equal(m.k, KEY)
  assert.deepEqual(m.p, ['0', '0'])
  assert.deepEqual(m.g, [0, 0])
  assert.deepEqual(m.s, [])
  assert.equal(m.sv, 0)
  assert.equal(m.h, null)
  assert.deepEqual(m.r, { m: 'adv', b: 3, gs: 6, d: 'set' })
  assert.deepEqual(m.n, ['', ''])

  points(0, 1)
  m = sent()
  assert.equal(m.e, 'point')
  assert.equal(m.w, null)
  assert.deepEqual(m.p, ['15', '0'])
  assert.equal(m.sw, undefined)
  points(0, 3)
  m = sent()
  assert.equal(m.e, 'game')
  assert.equal(m.w, 0)
  assert.deepEqual(m.g, [1, 0])
  assert.deepEqual(m.p, ['0', '0'])
  assert.equal(m.sw, 1, 'change of ends after the first game, though e names the game')
  w.tapAt(...BAR.undo)
  m = sent()
  assert.equal(m.e, 'undo')
  assert.equal(m.sw, undefined, 'no change of ends on undo')
  assert.deepEqual(m.p, ['40', '0'])
  assert.deepEqual(m.g, [0, 0])
})

test('match: the tablet is also found with "+" or with its pairing answer in the name', () => {
  pairedMatch()
  w.zos.ble.advertise('PPP-47112') // another code that starts the same
  w.zos.ble.advertise('PPP-4711=2') // not a whole answer
  settle()
  assert.equal(w.zos.ble.writes.length, 0)
  w.zos.ble.advertise('PPP-4711=27')
  settle()
  assert.equal(sent().e, 'sync')
})

test('match: deuce hint as a key; a set as {g}; the match winner', () => {
  pairedMatch()
  connect()
  points(0, 3)
  points(1, 3)
  assert.deepEqual(sent().h, { k: 'deuce' })
  assert.deepEqual(sent().p, ['40', '40'])
  points(0, 2) // game
  for (let i = 0; i < 5; i++) points(0, 4)
  let m = sent()
  assert.equal(m.e, 'set')
  assert.equal(m.w, 0)
  assert.deepEqual(m.s, [{ g: [6, 0] }])
  for (let i = 0; i < 6; i++) {
    if (w.page.inst.bannerOn) w.tapAt(195, 222).tick(400)
    points(0, 4)
  }
  m = sent()
  assert.equal(m.e, 'match')
  assert.equal(m.w, 0)
  assert.deepEqual(m.s, [{ g: [6, 0] }, { g: [6, 0] }])
  assert.ok(m.t >= 0)
  assert.ok(
    w.zos.ble.writes.every((x) => x.length < 400),
    'messages stay short',
  )
})

test('match: a lost connection is searched again, then synced; counting goes on meanwhile', () => {
  pairedMatch()
  connect()
  w.zos.ble.drop()
  assert.equal(link().props.src, 'img/panel_link_off.png')
  const before = w.zos.ble.writes.length
  points(1, 2)
  assert.equal(w.zos.ble.writes.length, before, 'nothing written without a connection')
  settle(RETRY_MS[0] + 100)
  assert.ok(w.zos.ble.scanning, 'searching again')
  connect()
  assert.equal(link().props.src, 'img/panel_link_on.png')
  const m = sent()
  assert.equal(m.e, 'sync')
  assert.deepEqual(m.p, ['0', '30'], 'the score from meanwhile')
})

test('match: a message the tablet did not take: connect anew and send the whole score', () => {
  pairedMatch()
  connect()
  w.zos.ble.fail = 'write'
  points(0, 1)
  settle(100)
  assert.equal(link().props.src, 'img/panel_link_off.png', 'gray after the failed write')
  settle(RETRY_MS[0] + 100)
  assert.ok(w.zos.ble.scanning, 'searching again')
  w.zos.ble.fail = null
  points(0, 1)
  connect()
  assert.equal(link().props.src, 'img/panel_link_on.png')
  const m = sent()
  assert.equal(m.e, 'sync')
  assert.deepEqual(m.p, ['30', '0'], 'nothing is missing on the tablet')
})

test('match: writes that keep failing wait longer and longer before the next try', () => {
  pairedMatch()
  connect()
  w.zos.ble.fail = 'write'
  points(0, 1)
  settle(RETRY_MS[0] + 200)
  assert.ok(w.zos.ble.scanning, 'first pause over')
  connect() // connects, and the sync fails too
  assert.equal(w.zos.ble.scanning, false)
  settle(RETRY_MS[0] + 200)
  assert.equal(w.zos.ble.scanning, false, 'the second pause is longer')
  settle(RETRY_MS[1] - RETRY_MS[0])
  assert.ok(w.zos.ble.scanning, 'second pause over')
  w.zos.ble.fail = null
})

test('match: a failed last message does not hold up ending the match', () => {
  pairedMatch()
  connect()
  points(0, 1)
  w.zos.ble.fail = 'write'
  w.tapAt(...BAR.end).press(T.endConfirm)
  settle(100)
  assert.equal(w.url, 'page/start')
  assert.equal(w.zos.ble.connections, 0, 'link closed')
  assert.equal(w.zos.ble.scanning, false, 'no new search')
  w.zos.ble.fail = null
})

test('match: tablet not found keeps searching with pauses; leaving the match stops it', () => {
  pairedMatch()
  w.tick(SCAN_MS)
  assert.equal(w.zos.ble.scanning, false, 'pause after a search')
  settle(RETRY_MS[0] + 100)
  assert.ok(w.zos.ble.scanning, 'next search')
  points(0, 1)
  w.tapAt(...BAR.end).press(T.leave)
  assert.equal(w.url, 'page/start')
  assert.equal(w.zos.ble.scanning, false)
  settle(20000)
  assert.equal(w.zos.ble.scanning, false, 'no search after leaving')
})

test('match: a tablet that stays away is searched less and less, in the end once a minute', () => {
  pairedMatch()
  for (const wait of RETRY_MS) {
    w.tick(SCAN_MS)
    assert.equal(w.zos.ble.scanning, false, 'pause after a search')
    settle(wait - 200)
    assert.equal(w.zos.ble.scanning, false, `still pausing after ${wait - 200} ms`)
    settle(400)
    assert.ok(w.zos.ble.scanning, `next search after ${wait} ms`)
  }
  assert.equal(RETRY_MS[RETRY_MS.length - 1], 60000)
  w.tick(SCAN_MS)
  settle(59800)
  assert.equal(w.zos.ble.scanning, false, 'the last pause repeats')
  settle(400)
  assert.ok(w.zos.ble.scanning)
})

test('match: "Beenden" and "Verlassen" send a last message (end / leave), then stop the link', () => {
  pairedMatch()
  connect()
  points(0, 1)
  w.tapAt(...BAR.end).press(T.endConfirm)
  settle()
  let m = sent()
  assert.equal(m.e, 'end', 'ended: the tablet stops its clock')
  assert.deepEqual(m.p, ['15', '0'])
  assert.equal(w.url, 'page/start')
  assert.equal(w.zos.ble.connections, 0, 'link closed')

  startMatch()
  connect()
  points(1, 1)
  w.tapAt(...BAR.end).press(T.leave)
  settle()
  m = sent()
  assert.equal(m.e, 'leave', 'left for later')
  assert.equal(w.url, 'page/start')
  assert.equal(w.zos.ble.connections, 0)
})

test('match: ending without a connection goes on at once', () => {
  pairedMatch()
  points(0, 1)
  w.tapAt(...BAR.end).press(T.endConfirm)
  w.flush()
  assert.equal(w.url, 'page/start')
  assert.equal(w.zos.ble.writes.length, 0)
})

test('match: no paired tablet or a training: no search and no board in the top bar', () => {
  w.launch()
  startMatch()
  assert.equal(w.zos.ble.scanning, false)
  assert.equal(link(), undefined)
  w.tapAt(...BAR.end)
  w.closeApp()
  w.files.set('panel.json', JSON.stringify({ code: '4711', key: KEY }))
  w.launch()
  openTraining().press(T.go).tapAt(195, 300)
  assert.equal(w.url, 'page/match')
  assert.equal(w.zos.ble.scanning, false)
  assert.equal(link(), undefined)
})

test('match: while the last message is on its way, taps no longer count', () => {
  const tapPoint = () => w.tapAt(60, CARD_Y[0] + 90)
  const start = () => {
    w.files.set('panel.json', JSON.stringify({ code: '4711', key: 'abcd1234' }))
    w.launch()
    startMatch()
    w.zos.ble.advertise('PPP-4711')
    settle()
  }
  // The tablet never confirms, so the page stays for END_MS after the tap.
  const silent = () => {
    settle(4000)
    mstOffAllCb()
  }
  start()
  games(0, 12)
  silent()
  w.tapAt(...BAR.end)
  assert.equal(w.url, 'page/match', 'still waiting for the tablet')
  w.tapAt(...BAR.end) // a second tap on ■
  w.tapAt(...BAR.undo)
  tapPoint()
  settle(3000)
  assert.equal(w.url, 'page/start')
  assert.equal(log().length, 1, 'filed once')
  assert.equal(w.has(T.resume), false, 'not open again')

  startMatch()
  w.zos.ble.advertise('PPP-4711')
  settle()
  points(0, 3)
  silent()
  w.tapAt(...BAR.end)
    .tick(400)
    .press(T.leave)
  tapPoint()
  settle(3000)
  assert.equal(w.url, 'page/start')
  assert.equal(saved('match').moves.length, 3, 'left as it was')
})

// A connected match whose tablet confirms nothing by itself: each confirmation is given by hand.
function unconfirmedMatch() {
  w.files.set('panel.json', JSON.stringify({ code: '4711', key: 'abcd1234' }))
  w.launch()
  startMatch()
  w.zos.ble.advertise('PPP-4711')
  settle()
  w.zos.ble.fail = 'silent'
  return w.zos.ble.writes
}

test('panel: a late confirmation counts for its own message, not for the next one', () => {
  const writes = unconfirmedMatch()
  points(0, 1) // A, never confirmed in time
  settle(WRITE_MS + 100)
  points(0, 1) // B goes out, A is given up
  const sent = writes.length
  points(0, 1) // C waits for B
  assert.equal(writes.length, sent, 'C waits')
  w.zos.ble.confirm() // for A, late
  settle()
  assert.equal(writes.length, sent, 'C still waits: the confirmation was for A')
  w.zos.ble.confirm() // for B
  settle()
  assert.equal(writes.length, sent + 1, 'now C goes out')
  assert.deepEqual(JSON.parse(writes.at(-1)).p, ['40', '0'])
})

test('panel: a confirmation that never comes slows down one message, not the rest', () => {
  const writes = unconfirmedMatch()
  points(0, 1) // A: its confirmation is lost
  settle(WRITE_MS + 100)
  points(0, 1) // B
  w.zos.ble.confirm() // for B, taken for A
  settle(WRITE_MS + 100) // B is given up, counting starts again
  const sent = writes.length
  points(0, 1) // C
  assert.equal(writes.length, sent + 1)
  points(1, 1) // D waits for C
  w.zos.ble.confirm()
  settle()
  assert.equal(writes.length, sent + 2, 'D goes out right after C is confirmed')
})
