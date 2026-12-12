# ui5-playwright-gherkin-sandbox

Try ui5-playwright-gherkin in the browser: feature files in tabs with an editor, a step builder, a
recorder, a step reference and live results, running the steps against an OpenUI5 app in an iframe.
The UI is OpenUI5 (sap.m, sap.f); Abnamo builds its workbench from the same parts. No Node, no
browser driver at runtime. npm: `ui5-playwright-gherkin-sandbox` (0.1.0 published). GitHub:
https://github.com/bkrrrr/ui5-playwright-gherkin-sandbox. Live demo (GitHub Pages):
https://bkrrrr.github.io/ui5-playwright-gherkin-sandbox/. License: PolyForm Noncommercial 1.0.0
(same as the other two packages).

## The three packages

| Package | Role | Repo folder |
|---|---|---|
| `sandbox-playwright-gherkin` | generic Gherkin runner (any JS env) + Playwright-style DOM driver (browser). Knows nothing about UI5 | `../sandbox-playwright-gherkin` |
| `ui5-playwright-gherkin` | the UI5 steps and `Ui5Page`, written against a Playwright-style `page`; runs in Playwright and on the driver above. Also `/record` (naming elements like the steps do) | `../ui5-playwright-gherkin` |
| `ui5-playwright-gherkin-sandbox` (this) | the try-it page's UI on ui5-playwright-gherkin's `/runner` and `/frame`; the one dependency a page needs | here |

The wiring (registry, the frame's page, world with a `Ui5Page`) is ui5-playwright-gherkin's (since 0.3.6):
`/runner` (runFeatures, world, stepChecker, formatFeature, isDisabled) and `/frame` (framePage, over
sandbox-playwright-gherkin's DOM page), so this package and Abnamo depend on the library only, never on
sandbox-playwright-gherkin directly. Also browser-safe: `/page`, `/record`, `/steps.json`. Its main entry
imports `@playwright/test`, so never import it here. Its `#expect` is the browser one under the `browser`
condition (scripts/build-demo.js resolves with it), no alias.

The homepage (archsoft.de and abnamo.de, `../New Folder With Items/homepage`, GitHub) uses this package on
`/technology/ui5-playwright-gherkin/` and builds the demo app with `build-app`.

## Layout of the repo

- `src/index.js`: `mount(element, { base, app, feature, sites, keep })`: a FlexibleColumnLayout with
  the feature files (begin) and the app (mid); exports the parts for hosts with a layout of their own
  (Abnamo): `createFeatures`, `createViewer`, `browserStore`, `loadUi5`, `runFiles`, `setDisabled`.
- `src/editor.js`, `src/assist.js`: the feature editor and its help (see UI decisions).
- `src/features.js`: the files column (tabs per `features/*.feature`, New/Disable/Delete, Run/Run all,
  sections Feature | Run | Help, builder, results, Record). Takes a store (`list/read/write/remove`),
  optional host `runner` and `recorder` (Abnamo: the real browser in the container).
- `src/viewer.js`: the app frame, kept over its place in a stage element, not inside the control.
  `src/recorder.js`: recording in the frame. `src/engine.js`: runs, sentences, `@skip`, no UI.
  `src/store.js`: files in memory, changes in localStorage under `keep`. `src/ui5.js`: boots OpenUI5
  (the app's `resources/sap-ui-core.js`) unless the page has it.
- `src/styles.js`: CSS adopted by `mount()` (no `<style>` element, CSP-safe), themed
  with `--sbx-*` custom properties (list at the top of the file). `src/build-app.js` + `bin/`:
  `build-app <dir>` builds the OpenUI5 demo app (`app/webapp`, `app/ui5.yaml`, UI5 Tooling
  self-contained plus library preloads for the sandbox's own UI, filtered to what a browser loads, OpenUI5 licence files) plus `products.feature`.
- `demo/`: the GitHub Pages page, in the homepage's look (glass, Lato, Horizon, system light/dark),
  without its branding. `scripts/build-demo.js` bundles it with Rolldown into `dist/`.
- `test/sandbox.spec.js`: Playwright against `dist/`, served under `/ui5-playwright-gherkin-sandbox/`
  like Pages (catches absolute URLs). Fails on any request to another host.

## UI decisions (agreed with the user, keep them)

- Everything is OpenUI5 (the user chose rewriting the UI from UI5 Web Components): one UI framework
  with the app under test and with Abnamo, which places the same parts in its three columns.
- Two columns (FlexibleColumnLayout), each scrolling inside; the sandbox has a height of its own
  (`--sbx-height`). A phone shows one: the files, and the app while running or recording (App / back).
- The app frame is never moved in the DOM (that reloads it and ends a run): it lies over a placeholder
  control and follows it, inside the FlexibleColumnLayout column the placeholder is in (so scrolling and
  zooming move both alike); it is put into the page once, when the placeholder is first drawn. Its boxes use `overflow: clip`, not `hidden`: scrolling the app into view
  must not scroll them.
- Feature files in tabs. **Disable** = `@skip` on the Feature line; **Run all** runs `not @skip`
  (CI does the same). Run = the file shown. Run, Run all, Stop and the speed never overflow; New,
  Disable, Delete may go into the toolbar's overflow menu.
- Sections **Feature | Run | Help** (SegmentedButton). The outcome is in the Run label ("Run ✓",
  "Run · 2 not passed"). Record appends a scenario "Recorded" to the file shown.
- The editor is OpenUI5's CodeEditor (Ace) in Gherkin (`src/editor.js`), and grows with its text.
  Its help is plain code in `src/assist.js` (no Ace): suggestions slot by slot (sentence, kind, the
  names the app shows and the file uses, location, area, state), each derived from steps.json;
  keyword lines take their indentation as they are typed; the file is formatted
  (@cucumber/gherkin-utils' pretty, only spaces and line breaks change) on leaving the editor and after
  3 s without typing, Shift+Alt+F at once; steps no sentence matches are marked (`stepChecker` in engine.js,
  the run's own registry with the macros). Ctrl/Cmd + Enter runs. build-app keeps only the Ace files
  it loads. Right-click checks open in a popover and include
  `Then I should see <n> rows` (`countCheck` from ui5-playwright-gherkin/record) next to the title.
- The demo page's glass variables (`--sbx-*`) style the sandbox's own parts; OpenUI5's controls keep
  their compiled theme (Horizon, dark, high contrast follow the system).

## Commands

```sh
npm run build:app   # demo app into .app-dist/ (slow, once; needs @ui5/cli)
npm run build       # live demo into dist/
npm run serve       # http://<LAN-IP>:4174/ui5-playwright-gherkin-sandbox/
npm test            # Chromium, WebKit (safari project), phone; CI runs only desktop + phone
```

On the dev box: `DEV_IMAGE=mcr.microsoft.com/playwright:v<the @playwright/test version>-noble dev run sh -c "npm run build:app && npm run build && npx playwright test"`
(the image must match the installed Playwright).

WebKit on the Linux CI runner is too slow (timeouts), so `.github/workflows/pages.yml` runs
`--project=desktop --project=phone`; safari runs locally on the Mac. The machine is often heavily
loaded: a test failing only in a slow full run, passing alone, is usually load.

## Releasing

- The user publishes with `npm publish` themselves (2FA in the browser). Do not use `npm stage
  publish`: it needs a separate approval step. Order: sandbox-playwright-gherkin, then
  ui5-playwright-gherkin, then this package. `prepublishOnly` refuses `file:` dependencies
  (`scripts/check-publish.js`), rebuilds and tests.
- Testing unpublished library changes: `npm install ../ui5-playwright-gherkin --no-save --install-links`.
  Same version number means npm keeps the old copy: delete `node_modules/<pkg>` first.
- Pushing `main` redeploys GitHub Pages. Check runs with the public API (no gh CLI):
  `curl https://api.github.com/repos/bkrrrr/ui5-playwright-gherkin-sandbox/actions/runs?per_page=3`.

## Open (as of 2026-12-03)

- 0.2.0: the OpenUI5 rewrite (workbench parts for Abnamo). Publish, push (redeploys Pages), bump the
  homepage.
- A one-off: deleting a row made the app jump a few pixels left on the user's Mac; not reproducible
  in Chromium/WebKit, even with scrollbars. The user chose to ignore it.

## User preferences

- Show links on the Mac's LAN IP (`ipconfig getifaddr en0`), never localhost.
- Steps drive the UI through the DOM only, never UI5 internals; keep the step set minimal and general.
- Commit or push only when asked; the user reviews changes (often on a local homepage preview) before
  publishing.
