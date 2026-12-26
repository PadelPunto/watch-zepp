# Development

Get the code and the tools first, as in [INSTALL.md](INSTALL.md) steps 1 and 2.

```bash
npm install
npm test          # all tests (see below)
npm run format    # format the code with Prettier
npm run check     # check formatting + run tests
zeus dev          # run in the simulator
zeus build        # build a .zab into dist/
npm run build     # check + zeus build, keeps .gitignore (zeus may reset it); for the Zepp App Store
npm run build -- --slim       # the same without intermediate products, to pass the file on
npm run release-check         # all automatic checks before a release (tools/release_check.mjs)
npm run release-check -- --zab   # the same, then builds and checks dist/PadelPunto-<version>.zab
```

The tests run without a watch or simulator:

- **Rules:** 28,800 random matches compared against a separate reference model.
- **Whole app** on a simulated watch (`test/mock/watch.mjs`), plus 18,000 random taps and swipes (`test/monkey.test.mjs`).
- **Every screen size:** the app tests run on a Bip 6 (390×450), again on a Bip Max (432×514, `test/app.bipmax.test.mjs`) and on an Active 2 (Square) (`test/app.active2.test.mjs`, the Bip 6 screen with its own model name). Watches are listed in `DEVICES` in `test/mock/zos.mjs`; tests tap at points of the 390 px design, scaled like `px()`.
- **Performance limits:** wake-ups per minute, redraws and file writes per point, widgets per page and leaks (`test/perf.test.mjs`).
- **Storage** and **texts:** every language has the same keys.
- **Tablet:** with Padel Punto Panel next to this repository (`../Panel`), whole matches under every kind of rules are compared with what the tablet would show (`test/app/tablet.test.mjs`); skipped without it.

Where things are:

| Where | What |
| --- | --- |
| `page/` | one file per screen; `page/match.js` is the score screen |
| `utils/score.js`, `training.js` | the padel rules, without any watch APIs |
| `utils/store.js`, `files.js`, `config.js` | saved match, history and options |
| `utils/theme.js`, `touch.js`, `buzz.js` | colors and widgets, taps and swipes, vibration |
| `utils/panel.js` | the saved pairing with Padel Punto Panel; `panelPair.js` pairs, `panelLink.js` keeps the connection, `panelMessage.js` writes the score message, `panelBle.js` is shared Bluetooth code |
| `utils/voice.js` | the score call |
| `locales/` | all texts, one file per language |

Tools:

```bash
python3 tools/logo.py assets/default.s    # redraw logo, app icon and the spinning racket
~/.cache/padelpunto/tts/bin/python tools/voice.py <voices-dir> assets/default.s   # regenerate the score-call words (setup at the top of the file; licenses in CREDITS.md)
```

`python3 tools/readme_art.py` redraws the banner and the watch pictures for the README from the current app: the screens (`tools/screens.mjs`) and the animated racket spin (`serve-spin.webp`, `tools/serve_spin.mjs`) are recorded on the simulated watch and drawn in Roboto, which the script downloads once into `~/.cache/padelpunto`. The bare screens (390×450) land in `docs/images/screenshots/`.

← [Back to the README](../README.md)
