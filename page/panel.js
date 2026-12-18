// Tablet (Padel Punto Panel): opened from the Panel button on the start screen or the button at the
// top of the options, and left back to where it was opened from. Without a paired
// tablet it explains the pairing and offers "Koppeln"; while searching "Abbrechen"; with a paired
// tablet it shows the code (as on the tablet) with "Neu koppeln" and "Entkoppeln". Right after the
// pair message it shows the check number to compare with the tablet and waits until "Passt" is
// tapped there (the tablet answers in its name); only then is the tablet kept. "Nein" on the watch,
// "Nein" on the tablet or no answer: not paired (an earlier tablet stays).
// Opened and left with replace() like the options (button, swipe right or back key); params.from
// ('start') says where back goes, and every replace() of this page passes it on.
import * as hmUI from '@zos/ui'
import { replace } from '@zos/router'
import { px } from '@zos/utils'
import { C, text, button, fullScreen, header, onLeave } from '../utils/theme'
import { tr } from '../utils/i18n'
import { safePage } from '../utils/errors'
import { toast } from '../utils/toast'
import { loadPanel, forgetPanel, pair, awaitAnswer, panelName } from '../utils/panel'

function bigButton(y, x, w, label, primary, onClick, color) {
  return button({
    x: px(x),
    y: px(y),
    w: px(w),
    h: px(60),
    radius: px(30),
    text: label,
    text_size: px(26),
    color: color || (primary ? 0x000000 : 0xffffff),
    normal_color: primary ? C.ball : C.pill,
    press_color: primary ? C.ballPress : C.tile,
    click_func: onClick,
  })
}

Page(
  safePage('panel', {
    // params (JSON): { from } = 'start' when opened from the start screen (else the options);
    // from this page's own replace() also { n, code, key } = pair message sent to the tablet
    // PPP-<code> with the watch key, show the check number n and wait for "Passt" there.
    onInit(params) {
      let p = {}
      try {
        p = JSON.parse(params || '{}') || {}
      } catch (e) {
        p = {}
      }
      this.from = p.from === 'start' ? 'start' : 'options'
      this.check = p.n || 0
      this.pending = typeof p.code === 'string' && /^\d{4}$/.test(p.code) ? p.code : null
      this.key = typeof p.key === 'string' && /^[0-9a-z]{8}$/.test(p.key) ? p.key : null
    },

    build() {
      fullScreen()
      this.stopClock = header(tr('panel'))
      this.offLeave = onLeave(() => this.home())
      const { code } = loadPanel()
      const center = { x: px(24), w: px(342), align_h: hmUI.align.CENTER_H }

      if (this.pending && this.check && this.key) {
        text({
          ...center,
          y: px(96),
          h: px(64),
          text: tr('panelCheck'),
          text_size: px(24),
          color: 0xffffff,
          text_style: hmUI.text_style.WRAP,
        })
        text({ ...center, y: px(160), h: px(130), text: String(this.check), text_size: px(120), color: C.ball })
        text({ ...center, y: px(288), h: px(30), text: panelName(this.pending), text_size: px(22), color: C.muted })
        // "Nein": the numbers differ, so the watch stops waiting and does not pair.
        bigButton(326, 12, 366, tr('panelNo'), false, () => this.refuse())
        this.stopWait = awaitAnswer(this.pending, this.check, this.key, (answer) => {
          this.stopWait = null
          toast(tr({ yes: 'panelPaired', no: 'panelRefused', none: 'panelNoAnswer', failed: 'panelFailed' }[answer]))
          this.reload()
        })
        return
      }

      if (code) {
        text({ ...center, y: px(104), h: px(30), text: tr('panelPairedWith'), text_size: px(24), color: C.muted })
        text({ ...center, y: px(138), h: px(70), text: panelName(code), text_size: px(56), color: C.ball })
      } else {
        this.info = text({
          ...center,
          y: px(100),
          h: px(130),
          text: tr('panelHow'),
          text_size: px(26),
          color: 0xffffff,
          text_style: hmUI.text_style.WRAP,
        })
      }

      // Searching swaps the pair button for "Abbrechen" and the text for the search state.
      const pairLabel = code ? tr('panelRepair') : tr('panelPair')
      this.pairBtn = bigButton(code ? 236 : 250, 12, 366, pairLabel, !code, () => this.start())
      this.cancelBtn = bigButton(code ? 236 : 250, 12, 366, tr('cancel'), false, () => this.cancel())
      this.cancelBtn.setProperty(hmUI.prop.VISIBLE, false)
      this.searchW = text({
        ...center,
        y: px(code ? 206 : 100),
        h: px(code ? 28 : 130),
        text: tr('panelSearch'),
        text_size: px(code ? 22 : 26),
        color: C.ball,
        text_style: hmUI.text_style.WRAP,
      })
      this.searchW.setProperty(hmUI.prop.VISIBLE, false)

      if (code) {
        bigButton(316, 12, 179, tr('panelForget'), false, () => this.forget(), C.danger)
        bigButton(316, 199, 179, tr('back'), false, () => this.home())
      } else bigButton(326, 12, 366, tr('back'), false, () => this.home())
    },

    start() {
      this.searching(true)
      this.stopPair = pair((result) => {
        this.stopPair = null
        if (!result.ok) toast(result.why === 'none' ? tr('panelNone') : tr('panelFailed'))
        // Built anew, so the page shows the new state (paired: the check number first).
        this.reload(result.ok ? { n: result.n, code: result.code, key: result.key } : {})
      })
    },

    cancel() {
      if (this.stopPair) this.stopPair()
      this.stopPair = null
      this.searching(false)
    },

    searching(on) {
      this.pairBtn.setProperty(hmUI.prop.VISIBLE, !on)
      this.cancelBtn.setProperty(hmUI.prop.VISIBLE, on)
      this.searchW.setProperty(hmUI.prop.VISIBLE, on)
      if (this.info) this.info.setProperty(hmUI.prop.VISIBLE, !on)
    },

    refuse() {
      if (this.stopWait) this.stopWait()
      this.stopWait = null
      this.reload()
    },

    forget() {
      forgetPanel()
      toast(tr('panelForgot'))
      this.reload()
    },

    // Back to the page it was opened from.
    home() {
      replace({ url: this.from === 'start' ? 'page/start' : 'page/options' })
    },

    // This page built anew (with extra params), keeping where back goes.
    reload(extra = {}) {
      replace({ url: 'page/panel', params: { ...extra, from: this.from } })
    },

    onDestroy() {
      if (this.stopPair) this.stopPair()
      if (this.stopWait) this.stopWait()
      if (this.offLeave) this.offLeave()
      if (this.stopClock) this.stopClock()
    },
  }),
)
