// During a match: the connection to the paired tablet.
import * as ble from '@zos/ble'
import { safe } from './errors'
import { loadPanel } from './panel'
import { SCORE, SCAN_MS, CONNECT_MS, utf8, buildProfile } from './panelBle'

// Wait before the next search after a failed or lost connection (the last value repeats). A short
// drop is found again quickly; a tablet that is switched off or not at the court is then looked
// for only once a minute, so the watch doesn't scan through the whole match (battery).
export const RETRY_MS = [2000, 5000, 10000, 15000, 30000, 60000]
// A write the watch never confirms doesn't block the next message for longer than this.
export const WRITE_MS = 3000
// Ending or leaving a match waits at most this long for its last message to be written.
export const END_MS = 1500

let link = null

// Keeps the match connected to the paired tablet: searches for "PPP-<code>" (also with "+" or
// with the answer "=<n>" after a pairing), connects, and sends sync() at once; after a loss it searches again. onState gets 'search'
// or 'on'. Returns { send(text), stop() }, or null without a paired tablet. Counting never waits
// for any of this; only the latest message is kept, as every message carries the whole score.
export function panelLink({ onState, sync }) {
  const { code, key } = loadPanel()
  if (!code || !key) return null
  stopLink()
  const me = {
    name: new RegExp('^PPP-' + code + '(\\+|=\\d\\d)?$'),
    onState,
    sync,
    dev: null,
    gen: 0,
    connectId: null,
    profile: null,
    ready: false,
    writing: false,
    late: 0, // writes given up after WRITE_MS whose confirmation may still come
    skipped: false, // a confirmation during this write was taken for an earlier one
    latest: null,
    timer: null,
    writeTimer: null,
    tries: 0,
    state: null,
  }
  link = me
  linkState(me, 'search')
  linkScan(me)
  return {
    send: (text) => linkSend(me, text),
    // The last message when the match is ended or left: written if connected, then the link
    // stops and done() runs (at once without a connection, after END_MS at the latest).
    end: (text, done) => linkEnd(me, text, done),
    stop: () => {
      if (link === me) stopLink()
    },
  }
}

function linkState(me, state) {
  if (me.state === state) return
  me.state = state
  me.onState(state)
}

function linkScan(me) {
  if (link !== me) return
  me.dev = null
  const ok = ble.mstStartScan(
    safe('linkScan', (result) => {
      if (link !== me || me.dev || !me.name.test((result && result.dev_name) || '')) return
      me.dev = result.dev_addr
      ble.mstStopScan()
      clearTimeout(me.timer)
      me.timer = setTimeout(() => linkRetry(me), CONNECT_MS)
      setTimeout(() => linkConnect(me), 100)
    }),
  )
  if (!ok) return linkRetry(me)
  me.timer = setTimeout(() => {
    if (link !== me || me.dev) return
    ble.mstStopScan()
    linkRetry(me)
  }, SCAN_MS)
}

// Closes what is open and searches again a little later.
function linkRetry(me) {
  if (link !== me) return
  linkClose(me)
  linkState(me, 'search')
  const wait = RETRY_MS[Math.min(me.tries, RETRY_MS.length - 1)]
  me.tries++
  me.timer = setTimeout(() => linkScan(me), wait)
}

function linkClose(me) {
  clearTimeout(me.timer)
  clearTimeout(me.writeTimer)
  me.gen++
  me.ready = false
  me.writing = false
  me.late = 0
  try {
    ble.mstStopScan()
    if (me.profile !== null) ble.mstDestroyProfileInstance(me.profile)
    if (me.connectId !== null) ble.mstDisconnect(me.connectId)
    ble.mstOffAllCb()
  } catch (e) {
    // nothing left to clean up
  }
  me.profile = null
  me.connectId = null
}

function linkConnect(me) {
  if (link !== me) return
  const gen = ++me.gen
  ble.mstConnect(
    me.dev,
    safe('linkConnect', (r) => {
      if (link !== me || gen !== me.gen) return
      if (r.connected === 0) {
        me.connectId = r.connect_id
        linkProfile(me, gen)
      } else linkRetry(me) // 1: failed, 2: lost
    }),
  )
}

function linkProfile(me, gen) {
  ble.mstOnPrepare(
    safe('linkPrepare', (r) => {
      if (link !== me || gen !== me.gen) return
      if (r.status !== 0) return linkRetry(me)
      clearTimeout(me.timer)
      me.profile = r.profile
      me.ready = true
      linkState(me, 'on')
      me.latest = null
      linkWrite(me, me.sync())
    }),
  )
  ble.mstOnCharaWriteComplete(
    safe('linkWrite', (r) => {
      if (link !== me || gen !== me.gen) return
      if (r && r.status !== 0) return linkWriteFailed(me)
      me.tries = 0 // only a confirmed write ends the longer pauses between searches
      // Confirmations come in order: this one belongs to an earlier write that was given up.
      if (me.late > 0) {
        me.late--
        me.skipped = true
        return
      }
      linkWritten(me)
    }),
  )
  setTimeout(() => {
    if (link !== me || gen !== me.gen) return
    if (!buildProfile(me)) linkRetry(me)
  }, 50)
}

function linkSend(me, text) {
  me.latest = text
  if (me.ready && !me.writing) linkWrite(me, null)
}

// Writes text (or the latest waiting message); the next one goes once this one is confirmed.
function linkWrite(me, text) {
  const msg = text !== null ? text : me.latest
  if (msg === null) return
  me.latest = null
  me.writing = true
  me.skipped = false
  const data = utf8(msg)
  ble.mstWriteCharacteristic(me.profile, SCORE, data, data.byteLength)
  clearTimeout(me.writeTimer)
  me.writeTimer = setTimeout(() => linkUnconfirmed(me), WRITE_MS)
}

// No confirmation in time: the next message goes anyway. If one came but was taken for an earlier
// write, that earlier one was lost after all, and counting starts again (else every write from
// here on would wait the full WRITE_MS).
function linkUnconfirmed(me) {
  me.late = me.skipped ? 0 : me.late + 1
  linkWritten(me)
}

function linkWritten(me) {
  clearTimeout(me.writeTimer)
  me.writing = false
  if (me.ready && me.latest !== null) linkWrite(me, null)
  else if (me.ended) me.ended()
}

// The tablet did not take a message: connect anew, which sends the whole score again (sync). When
// the match is being ended there is no time for that.
function linkWriteFailed(me) {
  if (me.ended) return me.ended()
  linkRetry(me)
}

function linkEnd(me, text, done) {
  let called = false
  let timer = null
  const finish = () => {
    if (called) return
    called = true
    clearTimeout(timer)
    if (link === me) stopLink()
    done()
  }
  if (link !== me || !me.ready) return finish()
  me.ended = finish
  timer = setTimeout(finish, END_MS)
  linkSend(me, text)
}

function stopLink() {
  const me = link
  if (!me) return
  linkClose(me)
  link = null
}
