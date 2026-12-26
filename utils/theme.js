// Shared colors, widget helpers and the clock for all pages. Touch is in touch.js, vibration in buzz.js.
import * as hmUI from '@zos/ui'
import { px } from '@zos/utils'
import { safe } from './errors'
import { time, hourText } from './time'
import { COLOR_KEYS } from './config'

export const C = {
  card: 0x15181b,
  tile: 0x23272c,
  pill: 0x1c1f22,
  muted: 0x8b939b,
  off: 0x2c3136,
  dim: 0x4f565d, // text that steps back, e.g. the waiting team's serves in an Americano
  ball: 0xd4f53c,
  ballPress: 0xa9c42e,
  heart: 0xff5a5f,
  danger: 0xff5a5f,
  dangerPress: 0xc94448,
  dangerDark: 0x3a1718,
}

// Selectable team colors (option "Farbe Team 1/2"). Lime is left out, it belongs to the ball.
// Keys in the order of COLOR_KEYS (config.js), names in locales/.
export const TEAM_COLORS = [0x5ee08a, 0x6aa8ff, 0xffa24c, 0xff6fae, 0xb48cff, 0xff5a5f, 0x4fd8e0, 0xe8ecef].map(
  (text, i) => ({ key: COLOR_KEYS[i], text }),
)

// Mixes share (0…1) of color a into color b, channel by channel.
function mix(a, b, share) {
  let out = 0
  for (const shift of [16, 8, 0]) {
    const ca = (a >> shift) & 0xff
    const cb = (b >> shift) & 0xff
    out |= Math.round(cb + (ca - cb) * share) << shift
  }
  return out
}

// Colors of team t (0 or 1) for a match config or log entry; older entries have no colors.
// text: name and bars; card: the card, a dark tint of the team color, so the teams can be told
// apart without reading; press: the card while pressed; tile: the games tile on the card.
export function teamColor(cfg, t) {
  const colors = (cfg && cfg.colors) || [0, 1]
  const { key, text } = TEAM_COLORS[colors[t]] || TEAM_COLORS[t]
  return {
    key,
    text,
    card: mix(text, C.card, 0.1),
    press: mix(text, C.card, 0.26),
    tile: mix(text, C.tile, 0.1),
  }
}

// Full screen: hides the system bar with the app name and time (square screens only).
// Pages that call this show the time themselves via clock().
export function fullScreen() {
  try {
    hmUI.setStatusBarVisible(false)
  } catch (e) {}
}

export function text(props) {
  return hmUI.createWidget(hmUI.widget.TEXT, {
    align_h: hmUI.align.LEFT,
    align_v: hmUI.align.CENTER_V,
    color: 0xffffff,
    ...props,
  })
}

// Largest of the given text sizes (big to small) at which the label fits into width w on one line.
// If it does not fit even at the smallest size, the label is shortened and ends in "…".
// Measuring on the watch is slow, so each label is measured once and the result kept.
const fitted = new Map()
export function fitText(label, w, sizes) {
  const key = `${label}|${w}|${sizes}`
  if (!fitted.has(key)) fitted.set(key, measureFit(label, w, sizes))
  return fitted.get(key)
}

function measureFit(label, w, sizes) {
  const width = (t, size) => hmUI.getTextLayout(t, { text_size: size, text_width: 1000, wrapped: 0 }).width
  for (const size of sizes) {
    if (width(label, size) <= w) return { text: label, size }
  }
  const size = sizes[sizes.length - 1]
  let cut = label
  while (cut.length > 1 && width(cut + '…', size) > w) cut = cut.slice(0, -1)
  return { text: cut + '…', size }
}

export function rect(props) {
  return hmUI.createWidget(hmUI.widget.FILL_RECT, props)
}

// A button whose click_func logs errors instead of throwing (see utils/errors.js).
export function button(props) {
  return hmUI.createWidget(hmUI.widget.BUTTON, guardClick(props))
}

function guardClick(props) {
  return props.click_func ? { ...props, click_func: safe('button', props.click_func) } : props
}

// Gives a button new props (MORE replaces all of them, so pass the full set), click guarded too.
export function restyle(btn, props) {
  btn.setProperty(hmUI.prop.MORE, guardClick(props))
}

// Calls fn once a minute, right when (Date.now() - offset) crosses a full minute, so the
// watch wakes up 1× instead of 6× per minute. Returns a function that stops it.
function everyMinute(fn, offset = 0) {
  fn = safe('minute', fn)
  let timer = null
  const next = () => {
    timer = setTimeout(
      () => {
        fn()
        next()
      },
      60000 - ((((Date.now() - offset) % 60000) + 60000) % 60000) + 50,
    )
  }
  next()
  return () => clearTimeout(timer)
}

// Wraps a widget so setProperty only runs (and redraws) when the value really changes.
export function lazy(w) {
  const last = {}
  return {
    w,
    set(p, v) {
      if (last[p] === v) return
      last[p] = v
      w.setProperty(p, v)
    },
  }
}

// A text widget showing the watch time in the watch's hour format, refreshed on each new minute;
// onMinute (optional) runs on the same wake-up. Returns a function that stops the refresh; call
// it in onDestroy.
export function clock(props, onMinute) {
  const w = text({ text_size: px(24), ...props })
  const paint = () => w.setProperty(hmUI.prop.TEXT, hourText(time.getHours(), time.getMinutes()))
  paint()
  return everyMinute(() => {
    paint()
    if (onMinute) onMinute()
  })
}

// Where the content starts below header().
export const HEADER_H = 80

// Clock and page title, both centered so nothing sits in the rounded screen corners
// (options, history, info). Returns the clock's stop function.
export function header(title) {
  text({
    x: px(12),
    y: px(34),
    w: px(366),
    h: px(40),
    text: title,
    text_size: px(32),
    color: C.ball,
    align_h: hmUI.align.CENTER_H,
  })
  return clock({ x: px(12), y: px(6), w: px(366), h: px(30), color: C.muted, align_h: hmUI.align.CENTER_H })
}

// A small centered button at the bottom of a page that leaves it ("Zurück", "Abbrechen").
export function backButton(y, label, onClick) {
  return button({
    x: px(95),
    y: px(y),
    w: px(200),
    h: px(52),
    radius: px(26),
    text: label,
    text_size: px(24),
    color: 0xffffff,
    normal_color: C.pill,
    press_color: C.tile,
    click_func: onClick,
  })
}

// A full-width secondary button, e.g. "Ältere anzeigen" in the history.
export function wideButton(y, label, onClick) {
  return button({
    x: px(12),
    y: px(y),
    w: px(366),
    h: px(60),
    radius: px(30),
    text: label,
    text_size: px(24),
    color: 0xffffff,
    normal_color: C.pill,
    press_color: C.tile,
    click_func: onClick,
  })
}
