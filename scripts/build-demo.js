// Builds the live demo (GitHub Pages) into dist/: the page (demo/), its browser code bundled with
// Rolldown into assets/, Lato into assets/fonts/, and the OpenUI5 demo app with its sample feature
// into app/. Every URL is relative, so it works under any path (https://<owner>.github.io/<repo>/).
// Nothing is loaded from other hosts.
//
// The demo app is built once into .app-dist/ (`npm run build:app`, slow) and copied from there.

import { rolldown } from "rolldown";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { copyFile, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { buildApp } from "../src/build-app.js";

const root = resolve(import.meta.dirname, "..");
const dist = join(root, "dist");
const require = createRequire(join(root, "package.json"));

/** The package a bundled file belongs to: its folder under the last node_modules. */
function packageOf(file) {
	const parts = file.split("/");
	const at = parts.lastIndexOf("node_modules");
	if (at < 0) return root; // our own code
	const name = parts[at + 1].startsWith("@") ? `${parts[at + 1]}/${parts[at + 2]}` : parts[at + 1];
	return resolve(root, parts.slice(0, at + 1).join("/"), name);
}

function notice(dir) {
	const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
	const file = readdirSync(dir).find((f) => /^(licen[sc]e|copying)(\.(md|txt))?$/i.test(f));
	const text = file ? readFileSync(join(dir, file), "utf8").trim() : `License: ${pkg.license ?? "see package"}`;
	return `${pkg.name} ${pkg.version} (${pkg.license ?? "no licence field"})\n${"-".repeat(60)}\n${text}\n`;
}

/** Lato (SIL OFL 1.1) from @fontsource/lato, unchanged, with "Lato-Bold" for Horizon's bold text. */
async function fonts(outDir) {
	const pkg = dirname(require.resolve("@fontsource/lato/package.json"));
	const files = new Set();
	let css = "";
	for (const sheet of ["400.css", "400-italic.css", "700.css"]) {
		css += (await readFile(join(pkg, sheet), "utf8")).replace(/url\(\.\/files\/([^)]+)\)/g, (all, file) => {
			files.add(file);
			return `url(${file})`;
		});
	}
	const bold = [...css.matchAll(/@font-face\s*{[^}]*font-weight:\s*700;[^}]*}/g)].map((m) => m[0]
		.replace("font-family: 'Lato';", "font-family: 'Lato-Bold';")
		.replace("font-weight: 700;", "font-weight: 100 900;"));
	await mkdir(outDir, { recursive: true });
	for (const file of files) await copyFile(join(pkg, "files", file), join(outDir, file));
	await copyFile(join(pkg, "LICENSE"), join(outDir, "OFL.txt"));
	await writeFile(join(outDir, "fonts.css"), `/* Lato by Łukasz Dziedzic, SIL Open Font License 1.1 (OFL.txt). Unchanged files. */\n${css}\n${bold.join("\n")}\n`);
}

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const bundle = await rolldown({
	input: join(root, "demo/main.js"),
	cwd: root,
	platform: "browser",
	// the browser variants (ui5-playwright-gherkin's "#expect" is sandbox-playwright-gherkin's expect there)
	resolve: { conditionNames: ["browser", "import", "module", "default"] },
	logLevel: "warn"
});
const { output } = await bundle.write({
	dir: join(dist, "assets"),
	format: "esm",
	// while the tests count which code runs, the counts must find the source files
	...(process.env.UI5_COVERAGE ? { sourcemap: "inline" } : { minify: true }),
	comments: { legal: false }, // collected below, complete, in LICENSES.txt
	entryFileNames: "[name].js",
	chunkFileNames: "chunks/[name]-[hash].js"
});
await bundle.close();
const chunks = output.filter((o) => o.type === "chunk");
const packages = [...new Set(chunks.flatMap((c) => c.moduleIds).map((id) => packageOf(id.replaceAll("\\", "/"))))].sort();
await writeFile(join(dist, "assets/LICENSES.txt"),
	`Software in the JavaScript of this page (assets/), with its licence texts.\n\n${packages.map(notice).join("\n\n")}`);
await fonts(join(dist, "assets/fonts"));

for (const file of ["index.html", "site.css", "glass.css", "boot.js", "favicon.svg"]) await copyFile(join(root, "demo", file), join(dist, file));

const app = join(root, ".app-dist");
if (!existsSync(join(app, "resources/sap-ui-custom.js"))) await buildApp(app);
await cp(app, join(dist, "app"), { recursive: true });
await writeFile(join(dist, ".nojekyll"), ""); // GitHub Pages: serve the files as they are

console.log(`✓ dist/: the demo page (${chunks.length} JavaScript files) and the app`);
