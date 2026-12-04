// The demo page's browser code: the sandbox mounts, and its theme (OpenUI5) follows the system's.
// Bundled by scripts/build-demo.js into assets/; boot.js has picked the first theme before anything is drawn.

import { mount, setTheme } from "../src/index.js";

const media = (query) => window.matchMedia(query);
function systemTheme() {
	const dark = media("(prefers-color-scheme: dark)").matches;
	const contrast = media("(prefers-contrast: more)").matches || media("(forced-colors: active)").matches;
	return contrast ? (dark ? "sap_horizon_hcb" : "sap_horizon_hcw") : (dark ? "sap_horizon_dark" : "sap_horizon");
}
for (const query of ["(prefers-color-scheme: dark)", "(prefers-contrast: more)", "(forced-colors: active)"]) {
	media(query).addEventListener("change", () => {
		const theme = systemTheme();
		document.documentElement.dataset.theme = theme;
		setTheme(theme);
	});
}

const sandbox = document.querySelector("[data-sandbox]");
mount(sandbox, { ...JSON.parse(sandbox.dataset.sandbox), theme: systemTheme() });
