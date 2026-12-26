// The pure parts of the link to the tablet (utils/panel*.js): the saved pairing, the UTF-8 the
// tablet reads and the score message. Run with: npm test (needs the @zos/fs stand-in from test/mock)
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { newMatch, addPoint } from '../utils/score.js'
import { loadPanel, forgetPanel } from '../utils/panel.js'
import { utf8 } from '../utils/panelBle.js'
import { scoreMessage } from '../utils/panelMessage.js'

const files = globalThis.zosFiles
const put = (value) => files.set('panel.json', typeof value === 'string' ? value : JSON.stringify(value))

beforeEach(() => files.clear())

test('loadPanel: only a 4-digit code and an 8-character key count, anything else means not paired', () => {
  put({ code: '4711', key: 'abcd1234' })
  assert.deepEqual(loadPanel(), { code: '4711', key: 'abcd1234' })
  for (const bad of ['null', '"4711"', '[]', 'not json']) {
    put(bad)
    assert.deepEqual(loadPanel(), { code: null, key: null }, bad)
  }
  put({ code: 4711, key: 'abcd1234' })
  assert.deepEqual(loadPanel(), { code: null, key: 'abcd1234' }, 'the code is text')
  put({ code: '47110', key: 'abcd1234' })
  assert.deepEqual(loadPanel(), { code: null, key: 'abcd1234' }, 'a broken code keeps a good key')
  put({ code: '4711', key: 'ABCD1234' })
  assert.deepEqual(loadPanel(), { code: '4711', key: null }, 'a key has small letters and digits only')
  put({ code: '4711', key: 'abcd123' })
  assert.deepEqual(loadPanel(), { code: '4711', key: null })
})

test('forgetPanel: keeps the key of the watch, so the tablet knows it again', () => {
  put({ code: '4711', key: 'abcd1234' })
  forgetPanel()
  assert.deepEqual(loadPanel(), { code: null, key: 'abcd1234' })
  put({ code: '4711' })
  forgetPanel()
  assert.equal(files.has('panel.json'), false, 'without a key nothing is left')
})

test('utf8: the same bytes as TextEncoder, also at the borders of 1, 2, 3 and 4 bytes', () => {
  const chars = ['\u007f', '\u0080', 'ß', '\u07ff', '\u0800', '€', '\uffff', '\u{10000}', '🎾', 'Bip 6 Ö']
  for (const ch of chars) {
    assert.deepEqual(new Uint8Array(utf8(ch)), new TextEncoder().encode(ch), `U+${ch.codePointAt(0).toString(16)}`)
  }
})

test('scoreMessage: a match without names or colors sends empty names and the first two colors', () => {
  const cfg = { mode: 'adv', bestOf: 3, decider: 'set', firstServer: 0 }
  const s = addPoint(newMatch(cfg, 5000), 0).state
  const msg = JSON.parse(scoreMessage(s, { e: 'p', key: 'abcd1234', now: 65000, labels: ['15', '0'], server: 0 }))
  assert.deepEqual(msg.n, ['', ''])
  assert.deepEqual(msg.c, [0, 1])
  assert.equal(msg.w, null)
  assert.equal(msg.t, 60)
  assert.equal('sw' in msg, false, 'no change of ends unless asked')
  const named = { ...s, cfg: { ...cfg, names: ['Ana', 'Bea'], colors: [3, 4] } }
  const m2 = JSON.parse(scoreMessage(named, { e: 'p', key: 'k', now: 5000, labels: ['15', '0'], server: 0, sw: true }))
  assert.deepEqual([m2.n, m2.c, m2.sw], [['Ana', 'Bea'], [3, 4], 1])
})
