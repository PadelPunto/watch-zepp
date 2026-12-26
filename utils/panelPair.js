// Pairs the watch with a tablet in its pairing window (the steps are described in panel.js).
import * as ble from '@zos/ble'
import { getDeviceInfo } from '@zos/device'
import { write } from './files'
import { safe } from './errors'
import { loadPanel } from './panel'
import { SCORE, SCAN_MS, CONNECT_MS, utf8, buildProfile } from './panelBle'

// "PPP-" and four digits; a "+" at the end means the pairing window is open.
const PAIRING = /^PPP-(\d{4})\+$/
// How long the watch waits for "Passt" on the tablet (its pairing window is 60 s), and how long a
// "+" right after the pair message is still the old advertisement (the tablet renames a moment later).
export const ANSWER_MS = 62000
export const ANSWER_GRACE_MS = 4000
// While waiting the scan starts anew this often, in case the watch reports a device only once per
// scan and would miss its new name; a scan that cannot start right after the disconnect is
// tried again SCAN_RETRY_MS later, SCAN_TRIES times at most.
export const RESCAN_MS = 4000
export const SCAN_RETRY_MS = 500
export const SCAN_TRIES = 5

function newKey() {
  let k = ''
  while (k.length < 8) k += Math.floor(Math.random() * 36).toString(36)
  return k
}

function watchName() {
  try {
    return String(getDeviceInfo().deviceName || '')
  } catch (e) {
    return ''
  }
}

// One pairing at a time; its state lives here because the BLE callbacks are global.
let run = null

// A new two-digit number for each pairing (10–99). The watch sends it along and shows it; the
// tablet shows the number it got and pairs only when "Passt" is tapped there, so a strange watch
// pairing at the same moment is noticed.
function newCheck() {
  return 10 + Math.floor(Math.random() * 90)
}

// Looks for a tablet in its pairing window, connects and sends the pair message. The code is not
// kept yet (see awaitAnswer), only the watch key. onDone gets { ok: true, code, n, key } or
// { ok: false, why: 'none' } (nothing found within SCAN_MS) / { ok: false, why: 'failed' }.
// Returns a function that cancels the pairing (onDone is not called then).
export function pair(onDone) {
  stop()
  const me = { onDone, dev: null, code: null, connectId: null, profile: null, timer: null }
  run = me
  const finish = (result) => {
    if (run !== me) return
    if (result.ok) {
      const saved = loadPanel()
      write('panel', { code: saved.code, key: saved.key || me.key })
    }
    stop()
    onDone(result)
  }
  me.finish = finish

  // mstStartScan takes only the callback (more arguments made the Bip 6 restart), and it is
  // called for every advertisement, so it does as little as possible until the tablet is found.
  const ok = ble.mstStartScan(
    safe('panelScan', (result) => {
      if (run !== me || me.dev) return
      const m = PAIRING.exec((result && result.dev_name) || '')
      if (!m) return
      me.dev = result.dev_addr
      me.code = m[1]
      ble.mstStopScan()
      clearTimeout(me.timer)
      me.timer = setTimeout(() => finish({ ok: false, why: 'failed' }), CONNECT_MS)
      setTimeout(() => connect(me), 100)
    }),
  )
  if (!ok) {
    finish({ ok: false, why: 'failed' })
    return () => {}
  }
  me.timer = setTimeout(() => finish({ ok: false, why: 'none' }), SCAN_MS)
  return () => {
    if (run === me) stop()
  }
}

function connect(me) {
  if (run !== me) return
  ble.mstConnect(
    me.dev,
    safe('panelConnect', (r) => {
      if (run !== me) return
      if (r.connected === 0) {
        me.connectId = r.connect_id
        pairProfile(me)
      } else me.finish({ ok: false, why: 'failed' })
    }),
  )
}

// The callbacks get one object each.
function pairProfile(me) {
  ble.mstOnPrepare(
    safe('panelPrepare', (r) => {
      if (run !== me) return
      if (r.status !== 0) return me.finish({ ok: false, why: 'failed' })
      me.profile = r.profile
      me.key = loadPanel().key || newKey()
      me.n = newCheck()
      const msg = JSON.stringify({ v: 1, e: 'pair', k: me.key, dn: watchName(), n: me.n })
      const data = utf8(msg)
      ble.mstWriteCharacteristic(me.profile, SCORE, data, data.byteLength)
    }),
  )
  ble.mstOnCharaWriteComplete(
    safe('panelWrite', (r) => {
      if (run !== me) return
      me.finish(r.status === 0 ? { ok: true, code: me.code, n: me.n, key: me.key } : { ok: false, why: 'failed' })
    }),
  )
  setTimeout(() => {
    if (run !== me) return
    if (!buildProfile(me)) me.finish({ ok: false, why: 'failed' })
  }, 50)
}

// After the pair message: waits for the tablet's answer in its name. onDone gets 'yes' ("Passt":
// "PPP-<code>=<n>", the code is kept now with the watch key), 'no' ("Nein" opened the window again:
// "PPP-<code>+"), 'none' (no answer within ANSWER_MS: the tablet's window closed, or it is out of
// reach) or 'failed' (the answer came, but storage is full). Returns a function that stops
// waiting (onDone is not called then).
export function awaitAnswer(code, n, key, onDone) {
  stop()
  const me = { connectId: null, profile: null, timer: null, scanTimer: null }
  run = me
  const yes = 'PPP-' + code + '=' + n
  const again = 'PPP-' + code + '+'
  const from = Date.now()
  const finish = (answer) => {
    if (run !== me) return
    if (answer === 'yes' && !write('panel', { code, key })) answer = 'failed'
    stop()
    onDone(answer)
  }
  const seen = safe('panelAnswer', (result) => {
    if (run !== me) return
    const name = (result && result.dev_name) || ''
    if (name === yes) finish('yes')
    else if (name === again && Date.now() - from > ANSWER_GRACE_MS) finish('no')
  })
  // mstStartScan takes only the callback (see pair); a new scan every RESCAN_MS.
  let tries = 0
  const scan = () => {
    if (run !== me) return
    try {
      ble.mstStopScan()
    } catch (e) {
      // not scanning yet
    }
    if (ble.mstStartScan(seen)) {
      tries = 0
      me.scanTimer = setTimeout(scan, RESCAN_MS)
    } else if (++tries < SCAN_TRIES) me.scanTimer = setTimeout(scan, SCAN_RETRY_MS)
    else finish('none')
  }
  me.timer = setTimeout(() => finish('none'), ANSWER_MS)
  scan()
  return () => {
    if (run === me) stop()
  }
}

// Stops scanning, closes the connection and drops the callbacks.
function stop() {
  const me = run
  run = null
  if (!me) return
  clearTimeout(me.timer)
  clearTimeout(me.scanTimer)
  try {
    ble.mstStopScan()
    if (me.profile !== null) ble.mstDestroyProfileInstance(me.profile)
    if (me.connectId !== null) ble.mstDisconnect(me.connectId)
    ble.mstOffAllCb()
  } catch (e) {
    // nothing left to clean up
  }
}
