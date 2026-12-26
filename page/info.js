// Info: logo, app name, version, website and "open source · free". Opened from the card
// under "Über Padel Punto" at the end of the options and left with replace() to them
// (button, swipe right or back key), as the options' own swipe would otherwise go to the start. DIAG_TAPS quick taps on the logo (a big target, unlike the
// version line) open the hidden diagnosis page.
import * as hmUI from '@zos/ui'
import { replace } from '@zos/router'
import { px } from '@zos/utils'
import { C, text, fullScreen, header, backButton } from '../utils/theme'
import { onTouch, onLeave } from '../utils/touch'
import { appVersion } from '../utils/version'
import { tr, APP_NAME } from '../utils/i18n'
import { safePage } from '../utils/errors'

// The project's website: guides, FAQ and the feedback form for bug reports and questions.
const WEBSITE = 'padelpunto.github.io'
// The same in every language, like the app name.
const OPEN_SOURCE = 'Open source · free'
const DIAG_TAPS = 5
const DIAG_WINDOW_MS = 3000

function options() {
  replace({ url: 'page/options' })
}

Page(
  safePage('info', {
    build() {
      fullScreen()
      this.stopClock = header(tr('info'))

      const logo = hmUI.createWidget(hmUI.widget.IMG, {
        x: px(120),
        y: px(78),
        w: px(150),
        h: px(150),
        src: 'img/logo.png',
      })
      const center = { x: px(12), w: px(366), align_h: hmUI.align.CENTER_H }
      text({ ...center, y: px(230), h: px(40), text: APP_NAME, text_size: px(34), color: C.ball })
      const v = appVersion()
      text({ ...center, y: px(270), h: px(28), text: v ? tr('version', { v }) : '', text_size: px(22), color: C.muted })
      text({ ...center, y: px(312), h: px(32), text: WEBSITE, text_size: px(24) })
      text({ ...center, y: px(344), h: px(26), text: OPEN_SOURCE, text_size: px(18), color: C.muted })

      let taps = []
      onTouch([logo], {
        down: () => {},
        slide: () => {},
        up: (slid) => {
          if (slid) return
          const now = Date.now()
          taps = [...taps.filter((t) => now - t < DIAG_WINDOW_MS), now]
          if (taps.length < DIAG_TAPS) return
          taps = []
          replace({ url: 'page/diag' })
        },
      })

      backButton(384, tr('back'), options)
      this.offLeave = onLeave(options)
    },

    onDestroy() {
      if (this.offLeave) this.offLeave()
      if (this.stopClock) this.stopClock()
    },
  }),
)
