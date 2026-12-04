// OpenUI5 for the sandbox's own UI. A host page that runs OpenUI5 already (Abnamo) keeps its own; a
// plain page (the demo, the homepage) gets one booted from the given sap-ui-core.js, which by default
// is the demo app's own build next to it: one copy of OpenUI5 on the site, nothing from a CDN.

const LIBS = ["sap.m", "sap.f", "sap.ui.layout", "sap.ui.codeeditor"];
let booting = null;

/**
 * Makes sure OpenUI5 runs on this page with the libraries the sandbox uses.
 * @param {{ src?: string, theme?: string }} [options]  src: sap-ui-core.js to boot when the page has none
 * @returns {Promise<void>}
 */
export function loadUi5({ src, theme = "sap_horizon" } = {}) {
	booting ??= (async () => {
		if (!globalThis.sap?.ui?.require) {
			if (!src) throw new Error("OpenUI5 is not on this page: give the sandbox sap-ui-core.js (option ui5)");
			await new Promise((done, fail) => {
				const script = document.createElement("script");
				script.id = "sap-ui-bootstrap";
				script.src = src;
				Object.assign(script.dataset, {
					sapUiAsync: "true", sapUiCompatVersion: "edge", sapUiTheme: theme, sapUiLibs: LIBS.join(",")
				});
				script.onload = done;
				script.onerror = () => fail(new Error(`OpenUI5 did not load from ${src}`));
				document.head.append(script);
			});
		}
		const [Core, Lib] = await use(["sap/ui/core/Core", "sap/ui/core/Lib"]);
		await Core.ready();
		await Promise.all(LIBS.map((name) => Lib.load({ name })));
	})();
	return booting;
}

/** OpenUI5 modules, as an array. */
export function use(names) {
	return new Promise((done, fail) => globalThis.sap.ui.require(names, (...modules) => done(modules), fail));
}

/** Changes the theme of this page's OpenUI5 (sap_horizon, sap_horizon_dark, sap_horizon_hcb, ...). */
export async function setTheme(theme) {
	const [Theming] = await use(["sap/ui/core/Theming"]);
	Theming.setTheme(theme);
}
