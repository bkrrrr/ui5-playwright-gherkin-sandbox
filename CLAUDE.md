# ui5-playwright-gherkin-sandbox

Try ui5-playwright-gherkin in the browser: an editor with a sample feature, a step builder, a recorder,
a step reference and live results, running the steps against an OpenUI5 app in an iframe. No Node, no
browser driver at runtime. npm: `ui5-playwright-gherkin-sandbox` (0.1.0 published). GitHub:
https://github.com/bkrrrr/ui5-playwright-gherkin-sandbox. Live demo (GitHub Pages):
https://bkrrrr.github.io/ui5-playwright-gherkin-sandbox/. License: PolyForm Noncommercial 1.0.0
(same as the other two packages).

## The three packages

| Package | Role | Repo folder |
|---|---|---|
| `sandbox-playwright-gherkin` | generic Gherkin runner (any JS env) + Playwright-style DOM driver (browser). Knows nothing about UI5 | `../sandbox-playwright-gherkin` |
| `ui5-playwright-gherkin` | the UI5 steps and `Ui5Page`, written against a Playwright-style `page`; runs in Playwright and on the driver above. Also `/record` (naming elements like the steps do) | `../ui5-playwright-gherkin` |
| `ui5-playwright-gherkin-sandbox` (this) | the UI that wires both together; the one dependency a page needs | here |

The wiring (registry, `createPage`, world with a `Ui5Page`) lives here, not in the libraries: the
place that puts things together owns the glue. ui5-playwright-gherkin exposes browser-safe paths for
it: `/steps/index` (`defineSteps`), `/page` (`Ui5Page`), `/record`, `/steps.json`. Its main entry
imports `@playwright/test`, so never import it here. Bundle with the `browser` export condition, so
its `#expect` resolves to sandbox-playwright-gherkin's `expect`.

The homepage (archsoft.de and abnamo.de, `../New Folder With Items/homepage`, GitHub) uses this package on
`/technology/ui5-playwright-gherkin/` and builds the demo app with `build-app`.

## Layout of the repo

- `src/index.js`: `mount(element, { base, app, feature, sites })`: the whole UI (UI5 Web Components)
  and the recorder. `src/styles.js`: CSS adopted by `mount()` (no `<style>` element, CSP-safe), themed
  with `--sbx-*` custom properties (list at the top of the file). `src/build-app.js` + `bin/`:
  `build-app <dir>` builds the OpenUI5 demo app (`app/webapp`, `app/ui5.yaml`, UI5 Tooling
  self-contained, filtered to what a browser loads, OpenUI5 licence files) plus `products.feature`.
- `demo/`: the GitHub Pages page, in the homepage's look (glass, Lato, Horizon, system light/dark),
  without its branding. `scripts/build-demo.js` bundles it with Rolldown into `dist/`.
- `test/sandbox.spec.js`: Playwright against `dist/`, served under `/ui5-playwright-gherkin-sandbox/`
  like Pages (catches absolute URLs). Fails on any request to another host.

## UI decisions (agreed with the user, keep them)

- Tabs **Help | Feature | Run**, Feature selected. Help = step reference (examples insert at the
  cursor). Feature = row "Example | My recording", Record, Restore sample/Clear recording; the editor;
  "Add a step" builder at the end. Run = results; the outcome is in the tab label ("Run ✓",
  "Run · 2 not passed"), not `additionalText` (it broke the tab layout). Top bar: speed, Stop, Run.
- One scrollbar: the panel grows, the page scrolls. The editor grows with its text, wrapped lines
  included (`fitEditor`; UI5's own `growing` counts only line breaks).
- The app has a fixed size and is sticky (`--sbx-sticky-top`, below the page header), so it never
  jumps. A run first glides the app to the top, then the page follows the running step (own rAF
  animation, max 48px/frame, user scroll lets go, reduce-motion jumps), never scrolling past the point
  where the sandbox's bottom would cut the app's top. Wide screens only; stacked on phones.
- Recorder right-click checks include `Then I should see <n> rows` (`countCheck` from
  ui5-playwright-gherkin/record: the table's counter first, growing trigger, aria-rowcount) next to
  `Then I should see the title "Products (n)"`: tables may not have all rows loaded.
- UI5 Web Components are regular dependencies (npm dedupes with a host page's copy); the install line
  is just `npm install ui5-playwright-gherkin-sandbox`. The app under test is OpenUI5/SAPUI5.

## Commands

```sh
npm run build:app   # demo app into .app-dist/ (slow, once; needs @ui5/cli)
npm run build       # live demo into dist/
npm run serve       # http://<LAN-IP>:4174/ui5-playwright-gherkin-sandbox/
npm test            # Chromium, WebKit (safari project), phone; CI runs only desktop + phone
```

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

## Open (as of 2026-11-27)

- Unreleased here: the layout rework, `countCheck` in the recorder, UI5 Web Components as
  dependencies. Needs ui5-playwright-gherkin 0.1.1 (has `countCheck`) published first, then this as
  0.1.1 with `ui5-playwright-gherkin@^0.1.1`, push (redeploys Pages), publish, bump the homepage.
- A one-off: deleting a row made the app jump a few pixels left on the user's Mac; not reproducible
  in Chromium/WebKit, even with scrollbars. The user chose to ignore it.

## User preferences

- Show links on the Mac's LAN IP (`ipconfig getifaddr en0`), never localhost.
- Steps drive the UI through the DOM only, never UI5 internals; keep the step set minimal and general.
- Commit or push only when asked; the user reviews changes (often on a local homepage preview) before
  publishing.
