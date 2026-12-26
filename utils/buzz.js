// Vibration: the light tick of a point and the longer patterns for a set, the match, a change of ends
// and the alarms.
import { Vibrator, VIBRATOR_SCENE_SHORT_LIGHT, VIBRATOR_SCENE_NOTIFICATION } from '@zos/sensor'

// Only the match screen vibrates, so the vibrator is created on its first use there.
let vibrator = null
const vib = () => vibrator || (vibrator = new Vibrator())

const BUZZ_MS = 20
const BUZZ_GAP_MS = 300
let lastBuzz = 0

// A single, very light tick; only the match screen uses it. Calls within BUZZ_GAP_MS are
// dropped, so one tap never ticks twice (a watch clock set back does not mute it). Uses the
// API 3.6 scene list (GENTLE_SHORT with an explicit duration) and falls back to the lightest
// preset on older firmware.
export function buzz() {
  const now = Date.now()
  if (now >= lastBuzz && now - lastBuzz < BUZZ_GAP_MS) return
  lastBuzz = now
  const v = vib()
  try {
    v.stop()
    v.start([{ type: v.getType().GENTLE_SHORT, duration: BUZZ_MS }])
  } catch (e) {
    try {
      v.start({ mode: VIBRATOR_SCENE_SHORT_LIGHT })
    } catch (e2) {}
  }
}

// Plays a vibration pattern (API 3.6 scene list: [type name, ms] pairs, 'PAUSE' between) and
// falls back to a preset scene on older firmware. Counts as a tick for the BUZZ_GAP_MS rule.
function pattern(steps, fallback) {
  lastBuzz = Date.now()
  const v = vib()
  try {
    v.stop()
    const types = v.getType()
    v.start(steps.map(([type, duration]) => ({ type: types[type], duration })))
  } catch (e) {
    try {
      v.start({ mode: fallback })
    } catch (e2) {}
  }
}

// On the Bip 6, STRONG_SHORT is one short knock whatever the duration (measured on the watch),
// so the long buzzes use CONTINUOUS.

// A won set: one long buzz.
export function buzzSet() {
  pattern([['CONTINUOUS', 600]], VIBRATOR_SCENE_NOTIFICATION)
}

// The won match: three long buzzes.
export function buzzMatch() {
  pattern(
    [
      ['CONTINUOUS', 600],
      ['PAUSE', 250],
      ['CONTINUOUS', 600],
      ['PAUSE', 250],
      ['CONTINUOUS', 600],
    ],
    VIBRATOR_SCENE_NOTIFICATION,
  )
}

// Court time reminder or end: three long buzzes with longer gaps, to be felt during a rally.
export function buzzAlarm() {
  pattern(
    [
      ['CONTINUOUS', 800],
      ['PAUSE', 400],
      ['CONTINUOUS', 800],
      ['PAUSE', 400],
      ['CONTINUOUS', 800],
    ],
    VIBRATOR_SCENE_NOTIFICATION,
  )
}

// The break at a change of ends is over: two strong buzzes.
export function buzzPauseEnd() {
  pattern(
    [
      ['STRONG_SHORT', 300],
      ['PAUSE', 150],
      ['STRONG_SHORT', 300],
    ],
    VIBRATOR_SCENE_NOTIFICATION,
  )
}

// Two light ticks for a side change, so it can be felt without looking.
export function buzzSwitch() {
  lastBuzz = Date.now()
  const v = vib()
  try {
    v.stop()
    const gentle = v.getType().GENTLE_SHORT
    v.start([
      { type: gentle, duration: BUZZ_MS },
      { type: v.getType().PAUSE, duration: 150 },
      { type: gentle, duration: BUZZ_MS },
    ])
  } catch (e) {
    try {
      v.start({ mode: VIBRATOR_SCENE_NOTIFICATION })
    } catch (e2) {}
  }
}
