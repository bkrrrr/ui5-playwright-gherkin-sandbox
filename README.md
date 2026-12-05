# ui5-playwright-gherkin-sandbox

Try [ui5-playwright-gherkin](https://github.com/bkrrrr/ui5-playwright-gherkin) in the browser: feature
files in tabs (new, disable, delete), an editor, a step builder, a recorder, a step reference and live
results, running the steps against an OpenUI5 app in a frame. No Node, no browser driver, nothing sent anywhere.

**[Live demo](https://bkrrrr.github.io/ui5-playwright-gherkin-sandbox/)**

One dependency that wires it all up: the steps from `ui5-playwright-gherkin`, the runner and driver
from [sandbox-playwright-gherkin](https://github.com/bkrrrr/sandbox-playwright-gherkin), and the UI in OpenUI5.

## Use it

```sh
npm install ui5-playwright-gherkin-sandbox
```

```js
import { mount } from "ui5-playwright-gherkin-sandbox";

const sandbox = await mount(document.querySelector("#sandbox"), {
	base: "app/",                     // where the app and the feature are, relative to the page
	app: "index.html",                // the OpenUI5/SAPUI5 app's page, same-origin
	feature: "products.feature",      // the sample feature in the editor
	sites: { Products: "index.html" }, // for Given I open the site "Products" (as ui5Sites)
	keep: "my-sandbox"                // optional: keep the user's files in localStorage under this key
});
sandbox.run(); sandbox.runAll(); sandbox.stop();
```

Bundle it for browsers (Rolldown, Vite, ...) with an alias `#expect` → `sandbox-playwright-gherkin/dom`:
ui5-playwright-gherkin's `#expect` is Playwright's, and the bundle swaps in the browser one.

- **The app under test** is any OpenUI5 or SAPUI5 app. The sandbox itself is OpenUI5 (sap.m, sap.f):
  it uses the page's OpenUI5 when there is one, else boots the app's (`resources/sap-ui-core.js`, or
  the `ui5` option). `theme` picks the theme.
- **The editor** formats the file as Cucumber does when it loses the focus and when typing pauses
  for 3 seconds (Shift+Alt+F at once), while the file parses; the cursor keeps its place.
- **Feature files:** one tab each. *Disable* puts `@skip` on the Feature line; *Run all* runs every
  file without it, *Run* the one shown. *Record* adds a scenario to the file shown.
- **The parts**, for a page with a layout of its own: `createFeatures`, `createViewer`,
  `browserStore` (any store with `list/read/write/remove` works, a Git host's for instance), `runFiles`.
  `createFeatures({ parts: true, onResults })` splits the feature files further: `control` holds the
  files and the editor (Feature | Help, and New, Disable, Delete as icons), `runControls` are Run, Run all,
  Stop, Speed and Record for a toolbar of yours, and `results` is the results' page; `onResults({ title })`
  gives the results' title as runs go ("Run · 2 not passed"). `parts: "controls"` hands over only the
  run controls: the results stay with the files (Feature | Run | Help). Abnamo's workbench puts the
  files with their results in one column, and the run controls over the app in the next.
  `parts: "host"` hands over everything: `control` is the editor alone (no file tabs, no sections), `help`
  the step reference, `results` the results, `controls` the buttons by name (`run`, `runAll`, `stop`,
  `speed`, `record`, `newFile`, `disable`, `delete`); the host lists the files (`files()`,
  `onFiles(files, current)`) and shows one with `open(path)`.

- **The app** must be served from the same origin as the page: the steps reach into its frame.
- **Styles** come with `mount()` (adopted style sheets, no `<style>` element or file to link), and
  follow the SAP theme parameters (`--sap…`). Restyle them with `--sbx-line`, `--sbx-muted`,
  `--sbx-accent-text`, `--sbx-font`, `--sbx-mono`, `--sbx-surface`, `--sbx-tint`,
  `--sbx-tint-strong`, `--sbx-radius`, `--sbx-ease` and `--sbx-height` on the element or an ancestor
  ([src/styles.js](src/styles.js)).
- **Content Security Policy:** works under `script-src 'self'`. Typed step definitions are not
  offered, since they would need `new Function`.

## The demo app

`app/` holds a small OpenUI5 app (a product table with search, an *Add* dialog with a required
field, a confirmation before deleting) and `products.feature`, the sample that tests it. Build both
into a folder of your site:

```sh
npm install --save-dev @ui5/cli
npx ui5-playwright-gherkin-sandbox build-app public/app
```

UI5 Tooling builds it self-contained: the app and the parts of OpenUI5 it uses, from your site,
nothing from SAP's CDN, with OpenUI5's licence and third-party notices in `resources/`. From Node:
`import { buildApp } from "ui5-playwright-gherkin-sandbox/build-app"`.

## Develop

```sh
npm install
npm run build:app   # the demo app into .app-dist/ (slow, once)
npm run build       # the live demo into dist/
npm run serve       # http://localhost:4174/ui5-playwright-gherkin-sandbox/
npm test            # dist/ in Chromium, WebKit and on a phone (Playwright); CI runs Chromium only
```

The demo page (`demo/`) is the same sandbox with a page around it. `.github/workflows/pages.yml`
tests it and publishes `dist/` to GitHub Pages. The tests serve it under
`/ui5-playwright-gherkin-sandbox/`, as Pages does, and fail on any request to another host.

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md): free to use, change and share for any noncommercial purpose:
personal use, hobby projects, research, education, charities and public bodies.

**Commercial use needs a separate license from the author.** Using the package at or for a company, in a
paid product or in paid services counts as commercial. Ask the author for a commercial license.

Not affiliated with or endorsed by SAP. SAP, SAPUI5 and OpenUI5 are trademarks of SAP SE.
