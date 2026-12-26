// Touch: cards that can be tapped or held, the second tap that confirms, and leaving a page with a
// swipe or the back key.
import * as hmUI from '@zos/ui'
import { getScrollTop } from '@zos/page'
import { onGesture, offGesture, GESTURE_RIGHT, onKey, offKey, KEY_BACK, KEY_EVENT_CLICK } from '@zos/interaction'
import { safe } from './errors'

// How long a first tap on a destructive button waits for the confirming second tap.
export const CONFIRM_MS = 3000

// A finger that moves further than this between down and up is sliding or scrolling, not tapping.
export const MOVE_PX = 15

// The longest a card stays lit without a CLICK_UP; the system swallows it when a slide
// turns into a swipe or a scroll.
export const PRESS_MAX_MS = 800

// A long press (history: arm a card for deletion; options: default team name).
export const HOLD_MS = 600

// Touch tracking for a card and the widgets drawn on top of it (they all report the touch).
// down() runs when the finger touches; slide() once per touch when it moves more than MOVE_PX
// or leaves a widget (scrolling, swiping); up(slid) on every lift. Used by tappable() and by
// the long press in the history.
export function onTouch(widgets, { down, slide, up }) {
  down = safe('touch', down)
  slide = safe('touch', slide)
  up = safe('touch', up)
  let start = null
  let slid = false
  const slideOff = () => {
    if (slid) return
    slid = true
    slide()
  }
  const moved = (info) => {
    if (!start || !info || typeof info.y !== 'number') return
    if (Math.abs(info.x - start.x) > MOVE_PX || Math.abs(info.y - start.y) > MOVE_PX) slideOff()
  }
  for (const w of widgets) {
    w.addEventListener(hmUI.event.CLICK_DOWN, (info) => {
      start = info && typeof info.y === 'number' ? { x: info.x, y: info.y } : null
      slid = false
      down()
    })
    w.addEventListener(hmUI.event.CLICK_UP, () => up(slid))
    try {
      w.addEventListener(hmUI.event.MOVE, moved)
      w.addEventListener(hmUI.event.MOVE_OUT, slideOff)
    } catch (e) {}
  }
}

// Makes a rounded card tappable, including the widgets drawn on top of it.
// The card lights up in pressColor while the finger is down. Sliding the finger more than
// MOVE_PX darkens it again and the touch no longer counts; so does sliding off the card or
// holding longer than PRESS_MAX_MS without a lift. A tap that reaches several of the stacked
// widgets only counts once. With onHold, holding still for HOLD_MS calls it instead of onTap;
// not if the page scrolled meanwhile (the watch may stop reporting moves while it scrolls).
// holdMs: another time to hold, e.g. PRESS_MAX_MS, so that no slow tap turns into a long press.
export function tappable(card, widgets, color, pressColor, onTap, onHold, holdMs = HOLD_MS) {
  let lastTap = 0
  let pressed = false
  let timer = null
  let holdTimer = null
  const release = () => {
    clearTimeout(timer)
    clearTimeout(holdTimer)
    if (!pressed) return
    pressed = false
    card.setProperty(hmUI.prop.COLOR, color)
  }
  onTouch([card, ...widgets], {
    down: () => {
      pressed = true
      card.setProperty(hmUI.prop.COLOR, pressColor)
      clearTimeout(timer)
      // a long press releases the card by itself
      if (!onHold) {
        timer = setTimeout(safe('touch', release), PRESS_MAX_MS)
        return
      }
      const top = getScrollTop()
      clearTimeout(holdTimer)
      holdTimer = setTimeout(
        safe('hold', () => {
          const scrolled = Math.abs(getScrollTop() - top) > 2
          release()
          if (!scrolled) onHold()
        }),
        holdMs,
      )
    },
    slide: release,
    up: () => {
      const wasPressed = pressed
      release()
      const now = Date.now()
      if (!wasPressed || now - lastTap < 150) return
      lastTap = now
      onTap()
    },
  })
}

// Two-tap confirmation for destructive buttons. The first tap() calls paint(true) and waits
// CONFIRM_MS for a second tap, which runs action(); otherwise paint(false) restores the button.
// While needed() is false, a single tap runs action() right away. Call stop() in onDestroy.
export function confirmTwice(paint, action, needed = () => true) {
  let until = 0
  let timer = null
  return {
    tap() {
      if (needed() && Date.now() >= until) {
        until = Date.now() + CONFIRM_MS
        paint(true)
        clearTimeout(timer)
        timer = setTimeout(
          safe('confirm', () => {
            until = 0
            paint(false)
          }),
          CONFIRM_MS,
        )
        return
      }
      clearTimeout(timer)
      until = 0
      action()
    },
    stop() {
      clearTimeout(timer)
    },
  }
}

// For a page opened with replace(): swipe right and the back key call leave() instead of the
// system back, which would close the app. The handlers are shared by all pages, so the page
// calls the returned function in onDestroy.
export function onLeave(leave) {
  onGesture({
    callback: safe('gesture', (event) => {
      if (event !== GESTURE_RIGHT) return false
      leave()
      return true
    }),
  })
  onKey({
    callback: safe('key', (key, event) => {
      if (key !== KEY_BACK || event !== KEY_EVENT_CLICK) return false
      leave()
      return true
    }),
  })
  return () => {
    offGesture()
    offKey()
  }
}
