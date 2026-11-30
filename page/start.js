// Start screen: time, logo and name, then "Weiter" for an open match, "Neues Spiel" and a row of
// round buttons: training, court time, history and options. Info is reached from the options.
import * as hmUI from '@zos/ui'
import { replace, push } from '@zos/router'
import { px } from '@zos/utils'
import { hasStarted } from '../utils/score'
import { loadMatch, archiveMatch, matchStatus } from '../utils/store'
import { C, text, button, restyle, clock, fullScreen, confirmTwice } from '../utils/theme'
import { tr, APP_NAME } from '../utils/i18n'
import { safePage } from '../utils/errors'
import { toast } from '../utils/toast'
import { loadCourt } from '../utils/court'
import { time, hourText } from '../utils/time'
import { loadPanel } from '../utils/panel'

// Left edges of the four round buttons, 22 apart and centered.
const ROUND_X = [42, 124, 206, 288]

function bigProps(y, h, label, primary, onClick) {
  return {
    x: px(30),
    y: px(y),
    w: px(330),
    h: px(h),
    radius: px(h / 2),
    text: label,
    text_size: px(28),
    color: primary ? 0x000000 : 0xffffff,
    normal_color: primary ? C.ball : C.pill,
    press_color: primary ? C.ballPress : C.tile,
    click_func: onClick,
  }
}

Page(
  safePage('start', {
    // The match page returns here via replace(), so build() always sees the current saved match.
    build() {
      fullScreen()

      // A finished match that was left without pressing "Ende" goes to the log now. If the log
      // can't be written, it stays saved and the next start or "Neues Spiel" tries again.
      const status = matchStatus()
      if (status === 'won') {
        const saved = loadMatch()
        if (saved && saved.winner !== null) archiveMatch(saved)
      }
      this.open = status === 'open'
      // Replacing an open match needs a second tap; the old one goes to the log as abandoned.
      this.newConfirm = confirmTwice(
        (on) => this.paintNew(on ? tr('endOld') : tr('newGame')),
        () => this.newGame(),
        () => this.open,
      )

      // With a paired tablet (Padel Punto Panel) a small grey board stands right of the time, the
      // same as in the match's top bar; pairing itself is in the options.
      const board = loadPanel().code
        ? hmUI.createWidget(hmUI.widget.IMG, {
            x: px(240),
            y: px(13),
            w: px(22),
            h: px(16),
            src: 'img/panel_link_off.png',
          })
        : null
      const placeBoard = () => {
        if (!board) return
        const now = hourText(time.getHours(), time.getMinutes())
        const tw = hmUI.getTextLayout(now, { text_size: px(24), text_width: px(366), wrapped: 0 }).width
        const x = px(195) + Math.round(tw / 2) + px(8)
        board.setProperty(hmUI.prop.MORE, { x, y: px(13), w: px(22), h: px(16), src: 'img/panel_link_off.png' })
      }
      this.stopClock = clock(
        {
          x: px(12),
          y: px(6),
          w: px(366),
          h: px(30),
          color: C.muted,
          align_h: hmUI.align.CENTER_H,
        },
        placeBoard,
      )
      placeBoard()

      // Logo and name, then "Weiter" for an open match, the big "Neues Spiel" and a row of four
      // round buttons: training, court time, history, options. With an open match a smaller logo
      // (tools/logo.py) makes room for "Weiter".
      const L = this.open
        ? { top: 40, size: 108, src: 'img/logo_small.png', name: 36, h: 58, gap: 10 }
        : { top: 44, size: 150, src: 'img/logo.png', name: 40, h: 64, gap: 14 }
      hmUI.createWidget(hmUI.widget.IMG, {
        x: px((390 - L.size) / 2),
        y: px(L.top),
        w: px(L.size),
        h: px(L.size),
        src: L.src,
      })
      const nameY = L.top + L.size + 4
      text({
        x: px(12),
        y: px(nameY),
        w: px(366),
        h: px(L.name + 4),
        text: APP_NAME,
        text_size: px(L.name),
        color: C.ball,
        align_h: hmUI.align.CENTER_H,
      })

      let y = nameY + L.name + 4 + L.gap
      if (this.open) {
        button(bigProps(y, L.h, tr('resume'), true, () => replace({ url: 'page/match' })))
        y += L.h + L.gap
      }
      this.newY = y
      this.newBtn = button(bigProps(y, L.h, tr('newGame'), !this.open, () => this.newConfirm.tap()))
      y += L.h + (this.open ? 14 : 22)

      // The clock turns lime while a court time is set.
      const courtSet = loadCourt().end !== null
      const ROUND = [
        ['cone', () => replace({ url: 'page/training' })],
        [courtSet ? 'clock_on' : 'clock', () => replace({ url: 'page/court' })],
        ['history', () => push({ url: 'page/history' })],
        ['gear', () => replace({ url: 'page/options' })],
      ]
      ROUND.forEach(([img, go], i) => {
        button({
          x: px(ROUND_X[i]),
          y: px(y),
          w: px(60),
          h: px(60),
          normal_src: `img/${img}.png`,
          press_src: `img/${img}_press.png`,
          click_func: go,
        })
      })
    },

    // The new match is created on the serve page once the first server is chosen. An old match
    // that can't be moved to the log (storage full) is kept instead of being overwritten.
    newGame() {
      const saved = loadMatch()
      if (saved && hasStarted(saved) && !archiveMatch(saved)) {
        toast(tr('saveFailed'))
        return
      }
      replace({ url: 'page/serve' })
    },

    // MORE replaces the button's props, so it gets all of them.
    paintNew(label) {
      restyle(
        this.newBtn,
        bigProps(this.newY, this.open ? 58 : 64, label, false, () => this.newConfirm.tap()),
      )
    },

    onDestroy() {
      if (this.newConfirm) this.newConfirm.stop()
      if (this.stopClock) this.stopClock()
    },
  }),
)
