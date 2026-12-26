// Padel Punto Panel: the tablet next to the court that shows the score big (Android app, protocol
// in PROTOCOL.md of github.com/PadelPunto/protocol). Zepp OS apps can only scan and connect (BLE
// master), so the watch always starts the connection, but pairing starts on the tablet: "Uhr
// koppeln" opens a pairing window, and the tablet then advertises as "PPP-4711+" instead of
// "PPP-4711". The watch takes the first tablet it sees in that state, connects, writes a pair
// message with its own key and shows a check number. Only when "Passt" is tapped on the tablet does
// it keep the key and answer in its name ("PPP-4711=27" for a while, 27 = the check number); the
// watch waits for that answer (awaitAnswer) and only then remembers the code.
// This file keeps the pairing; panelPair.js pairs, panelLink.js holds the connection during a match,
// panelMessage.js writes the score message, panelBle.js is what pairing and match share.
import { read, write, remove } from './files'

// { code: '4711' or null, key: this watch's key or null }. The key is made at the first pairing
// and kept when the tablet is forgotten, so the watch stays the same watch for the tablet.
export function loadPanel() {
  const saved = read('panel', {})
  const ok = saved && typeof saved === 'object'
  const code = ok && typeof saved.code === 'string' && /^\d{4}$/.test(saved.code) ? saved.code : null
  const key = ok && typeof saved.key === 'string' && /^[0-9a-z]{8}$/.test(saved.key) ? saved.key : null
  return { code, key }
}

export function forgetPanel() {
  const { key } = loadPanel()
  if (key) write('panel', { code: null, key })
  else remove('panel')
}

export const panelName = (code) => 'PPP-' + code
