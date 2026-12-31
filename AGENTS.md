# ui5-playwright-gherkin-sandbox

The public try-it page of ui5-playwright-gherkin: feature files with an editor, step builder, recorder and
live results, run against an OpenUI5 app in a frame, all in the browser. An end product: only the homepage
(`../homepage`) uses the package; the demo is on GitHub Pages
(https://bkrrrr.github.io/ui5-playwright-gherkin-sandbox/).

## Rules

- Depend on `ui5-playwright-gherkin` only, through its browser-safe entries (`/runner`, `/frame`, `/page`,
  `/record`, `/steps.json`). Never its main entry (imports `@playwright/test`), never
  `sandbox-playwright-gherkin` directly.
- All UI is OpenUI5 (sap.m, sap.f), CSP-safe: styles are adopted by `mount()` (`src/styles.js`, `--sbx-*`
  variables), no `<style>` elements.
- The app frame is never moved in the DOM (that reloads it and ends a run). It lies over a placeholder control
  and follows it; its boxes use `overflow: clip`, not `hidden`.
- Agreed UI, keep it: two FlexibleColumnLayout columns (files, app), one on a phone. Feature files in tabs.
  Sections Feature | Run | Help; the outcome is in the Run label. **Disable** = `@skip` on the Feature line,
  **Run all** runs `not @skip`. Run, Run all, Stop and the speed never go into the overflow menu.
- The editor is OpenUI5's CodeEditor; its help (`src/assist.js`) is plain code derived from steps.json, no Ace
  add-ons. Formatting only changes spaces and line breaks (gherkin-utils' pretty).
- Bundling with Rolldown, never esbuild.

## Build and test

```sh
npm run build:app   # the demo app into .app-dist/ (UI5 Tooling, slow)
npm run build       # the page into dist/
oven run --folder -- sh -c "npm run build:app && npm run build && npx playwright test --project=desktop --project=phone"
```

`--folder` tests with the npm packages, as CI does; in the workspace, local checkouts would replace them.
`test/sandbox.spec.js` serves `dist/` under `/ui5-playwright-gherkin-sandbox/` like Pages and fails on any
request to another host. The `safari` project needs a Mac.

CI (`ci.yml`) tests, deploys Pages and publishes to npm when the version in package.json is new.
