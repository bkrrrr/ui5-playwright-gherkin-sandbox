// Before `npm publish`: no dependency may point to a local folder (file:), or the package would not
// install for anyone else. Publish sandbox-playwright-gherkin and ui5-playwright-gherkin first, then use versions.
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const local = Object.entries(pkg.dependencies ?? {}).filter(([, spec]) => spec.startsWith("file:"));
if (local.length) {
	console.error(`Not publishable: ${local.map(([name, spec]) => `${name} (${spec})`).join(", ")}. Use published versions, e.g. "^0.1.0".`);
	process.exit(1);
}
