#!/usr/bin/env node
// ui5-playwright-gherkin-sandbox build-app <dir>: the demo app and its sample feature, built into <dir>.

import { buildApp } from "../src/build-app.js";

const [command, dir] = process.argv.slice(2);
if (command !== "build-app" || !dir) {
	console.error("Usage: ui5-playwright-gherkin-sandbox build-app <dir>\n  Builds the OpenUI5 demo app and products.feature into <dir> (needs @ui5/cli).");
	process.exit(1);
}
try {
	console.log(`✓ demo app in ${await buildApp(dir)}`);
} catch (error) {
	console.error(error.message);
	process.exit(1);
}
