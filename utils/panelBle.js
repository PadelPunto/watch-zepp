// Bluetooth to the tablet, for pairing (panelPair.js) and for a match (panelLink.js) alike.
import * as ble from '@zos/ble'

const SERVICE = 'e5f2a000-6b3c-4c2a-9f1e-7061646c7074'
export const SCORE = 'e5f2a001-6b3c-4c2a-9f1e-7061646c7074'
const PROFILE = 'padelpunto'
export const SCAN_MS = 15000
export const CONNECT_MS = 10000

// UTF-8, as the tablet reads it (a watch name may hold more than ASCII).
export function utf8(text) {
  const out = []
  for (const ch of text) {
    let c = ch.codePointAt(0)
    if (c < 0x80) out.push(c)
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63))
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
  }
  return new Uint8Array(out).buffer
}

// Asks the watch for the score characteristic of the connected tablet, for pairing and for a match
// alike; the answer comes to mstOnPrepare. Layout as in silver-zepp/zeppos-easy-ble and the BLE test
// (the typings leave out uuid, size, len2 and desc); permission 32 allows everything.
export function buildProfile(me) {
  return ble.mstBuildProfile({
    pair: false,
    id: me.connectId,
    profile: PROFILE,
    dev: me.dev,
    len: 1,
    list: [
      {
        uuid: true,
        size: 1,
        len: 1,
        list: [
          {
            uuid: SERVICE,
            permission: 0,
            len1: 1,
            len2: 1,
            list: [{ uuid: SCORE, permission: 32, desc: 0, len: 0 }],
          },
        ],
      },
    ],
  })
}
