# ui5-playwright-gherkin-sandbox

Try [ui5-playwright-gherkin](https://github.com/bkrrrr/ui5-playwright-gherkin) in the browser: an editor
with a sample feature, a step builder, a recorder, a step reference and live results, running the
steps against an OpenUI5 app in a frame. No Node, no browser driver, nothing sent anywhere.

**[Live demo](https://bkrrrr.github.io/ui5-playwright-gherkin-sandbox/)**

One dependency that wires it all up: the steps from `ui5-playwright-gherkin`, the runner and driver
from [sandbox-playwright-gherkin](https://github.com/bkrrrr/sandbox-playwright-gherkin), and the UI in UI5 Web
Components.

## Use it

```sh
npm install ui5-playwright-gherkin-sandbox @ui5/webcomponents @ui5/webcomponents-icons
```

```js
import "@ui5/webcomponents/dist/Assets.js"; // themes; optional
import { mount } from "ui5-playwright-gherkin-sandbox";

const sandbox = await mount(document.querySelector("#sandbox"), {
	base: "app/",                     // where the app and the feature are, relative to the page
	app: "index.html",                // the UI5 app's page, same-origin
	feature: "products.feature",      // the sample feature in the editor
	sites: { Products: "index.html" } // for Given I open the site "Products" (as ui5Sites)
});
sandbox.run(); sandbox.stop();
```

Bundle it for browsers with the `browser` export condition (Rolldown, Vite, ...), so
ui5-playwright-gherkin's `#expect` resolves to the browser one. The UI5 Web Components are peer
dependencies: a page can define each custom element only once, so the sandbox uses yours.

- **The app** must be served from the same origin as the page: the steps reach into its frame.
- **Styles** come with `mount()` (adopted style sheets, no `<style>` element or file to link), and
  follow the SAP theme parameters (`--sap…`). Restyle them with `--sbx-line`, `--sbx-muted`,
  `--sbx-accent-text`, `--sbx-font`, `--sbx-mono`, `--sbx-surface`, `--sbx-tint`,
  `--sbx-tint-strong`, `--sbx-radius` and `--sbx-ease` on the element or an ancestor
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
npm test            # dist/ in Chromium, WebKit and on a phone (Playwright)
```

The demo page (`demo/`) is the same sandbox with a page around it. `.github/workflows/pages.yml`
tests it and publishes `dist/` to GitHub Pages. The tests serve it under
`/ui5-playwright-gherkin-sandbox/`, as Pages does, and fail on any request to another host.

Until `sandbox-playwright-gherkin` and `ui5-playwright-gherkin` are on npm, `package.json` points to them
as local folders next to this one (`file:../…`), and `.npmrc` (`install-links`) installs them like
published packages. `npm publish` refuses while that is so (`scripts/check-publish.js`).

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md): free to use, change and share for any noncommercial purpose:
personal use, hobby projects, research, education, charities and public bodies.

**Commercial use needs a separate license from the author.** Using the package at or for a company, in a
paid product or in paid services counts as commercial. Ask the author for a commercial license.

Not affiliated with or endorsed by SAP. SAP, SAPUI5 and OpenUI5 are trademarks of SAP SE.
