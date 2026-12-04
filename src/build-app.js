// Builds the demo app (app/webapp/, an OpenUI5 app) into a folder, with the sample feature next to
// it: what `mount(element, { base, app: "index.html", feature: "products.feature" })` needs.
// Node only; needs @ui5/cli (an optional peer dependency).
//
// UI5 Tooling builds it self-contained: the app and the parts of OpenUI5 it uses, one bundle,
// served from the same site. Only what a browser can load is kept: no debug sources, maps, LESS,
// design-time or test code, only the Horizon themes (light, dark, high contrast) and English. The
// sandbox's own UI boots the same OpenUI5 (sap.m, sap.f, sap.ui.layout, sap.ui.codeeditor), so the site has one copy. OpenUI5 is
// Apache-2.0: its licence and third-party notices go with it, into resources/.

import { spawn } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");

/** The UI5 CLI: the one installed where we are run from, else next to this package. */
function ui5Cli() {
	for (const from of [join(process.cwd(), "package.json"), join(root, "package.json")]) {
		try {
			const pkg = createRequire(from).resolve("@ui5/cli/package.json");
			return join(dirname(pkg), "bin/ui5.cjs");
		} catch { /* next */ }
	}
	throw new Error("build-app needs @ui5/cli: npm install --save-dev @ui5/cli");
}

const run = (args, cwd) => new Promise((done, fail) => {
	const child = spawn(process.execPath, args, { cwd, stdio: "inherit" });
	child.on("error", fail);
	child.on("exit", (code) => (code ? fail(new Error(`ui5 build exited with ${code}`)) : done()));
});

/** Files a browser loads; the rest of a self-contained build is left out. */
function keep(base, src) {
	const p = src.slice(base.length).replaceAll("\\", "/");
	if (statSync(src).isDirectory()) {
		return !/\/(designtime|test|test-resources|qunit|testrecorder|support|demokit)$/.test(p)
			&& !(/\/themes\/[^/]+$/.test(p) && !/\/themes\/(base|sap_horizon|sap_horizon_dark|sap_horizon_hcb|sap_horizon_hcw)$/.test(p))
			&& !/\/codeeditor\/js\/ace\/(css\/theme|keybinding|worker)/.test(p);
	}
	if (/(-dbg\.js|\.map|\.less|-RTL\.css|\.ttf)$/.test(p)) return false;
	// the editor's Ace: what it loads (its core, autocompletion, the modes CodeEditor sets, its CSS), not
	// the other 190 modes, 48 themes and their workers
	if (p.includes("/sap/ui/codeeditor/js/ace/")) {
		return /\/js\/ace\/((ace|ext-language_tools|ext-beautify|mode-(gherkin|javascript|json))\.js|snippets\/(javascript|json|gherkin)\.js|css\/(ace\.css|main-[\w-]+\.(png|svg)))$/.test(p);
	}
	if (/\/cldr\/[^/]+\.json$/.test(p)) return /\/(en|en_GB)\.json$/.test(p);
	if (/messagebundle_[a-z]/.test(p)) return /messagebundle_en(_[A-Z]{2})?\.properties$/.test(p);
	return true;
}

/**
 * @param {string} out  the folder to write; replaced
 * @returns {Promise<string>} out
 */
export async function buildApp(out) {
	out = resolve(out);
	const temp = await mkdtemp(join(tmpdir(), "ui5-sandbox-app-"));
	try {
		await run([ui5Cli(), "build", "self-contained", "--all", "--clean-dest", "--dest", temp,
			"--exclude-task=createDebugFiles", "--include-task=generateLibraryPreload", "--config", join(root, "app/ui5.yaml")], root);
		await rm(out, { recursive: true, force: true });
		await cp(temp, out, { recursive: true, filter: (src) => keep(temp, src) });
	} finally {
		await rm(temp, { recursive: true, force: true });
	}

	// UI5 asks for its version info at start; the self-contained build does not write it.
	const config = await readFile(join(root, "app/ui5.yaml"), "utf8");
	const version = config.match(/^\s*version:\s*"?([\d.]+)"?/m)[1];
	await writeFile(join(out, "resources/sap-ui-version.json"), JSON.stringify({
		name: "demo.products", version: "1.0.0", buildTimestamp: "", scmRevision: "",
		libraries: ["sap.ui.core", "sap.m", "sap.f", "sap.ui.layout", "sap.ui.codeeditor"].map((name) => ({ name, version }))
	}));
	const core = join(process.env.UI5_DATA_DIR ?? join(homedir(), ".ui5"), "framework/packages/@openui5/sap.ui.core", version);
	for (const file of ["LICENSE.txt", "THIRDPARTY.txt"]) {
		if (existsSync(join(core, file))) await cp(join(core, file), join(out, "resources", file));
		else console.warn(`! OpenUI5 ${file} not found in ${core}: ship it with the runtime`);
	}
	await cp(join(root, "app/products.feature"), join(out, "products.feature"));
	return out;
}
