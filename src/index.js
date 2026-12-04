// The ui5-playwright-gherkin sandbox: feature files in tabs (write them, build steps from the
// library's sentences, or record them by using the app), Run or Run all, and watch the steps drive
// the app in the frame. The UI is OpenUI5; the steps and their catalog are ui5-playwright-gherkin's,
// running on sandbox-playwright-gherkin's runner and Playwright-like driver.
//
// mount() puts the two parts side by side in a FlexibleColumnLayout: the feature files (features.js)
// and the app (viewer.js). A host with a layout of its own (Abnamo) uses the parts directly.
//
// Typed step definitions are not offered: they would need `new Function`, which a strict Content
// Security Policy forbids.

import { browserStore } from "./store.js";
import { createFeatures, TEXT } from "./features.js";
import { createEditor } from "./editor.js";
import { createViewer } from "./viewer.js";
import { adoptStyles } from "./styles.js";
import { loadUi5, setTheme, use } from "./ui5.js";

export { browserStore, createEditor, createFeatures, createViewer, loadUi5, setTheme, TEXT };
export { isDisabled, setDisabled, SKIP_TAG, runFiles } from "./engine.js";

/**
 * Renders the sandbox into `element` (its content is replaced) and loads the app.
 * @param {HTMLElement} element  gets the sandbox's height (CSS: --sbx-height)
 * @param {object} options
 * @param {string} options.base  where the app and the feature are, relative to the page
 * @param {string} options.app  the app's page, relative to base; must be same-origin
 * @param {string} options.feature  the sample feature file, relative to base
 * @param {Record<string, string>} [options.sites]  names for `Given I open the site "…"`, as ui5Sites in Playwright
 * @param {string} [options.ui5]  OpenUI5's sap-ui-core.js, when the page has no OpenUI5 (default: the app's, base + "resources/sap-ui-core.js")
 * @param {string} [options.theme]  sap_horizon (default), sap_horizon_dark, sap_horizon_hcb, sap_horizon_hcw
 * @param {string | null} [options.keep]  a localStorage key to keep the user's changes under; default: nothing is kept
 * @returns {Promise<{ run: () => Promise<object>, runAll: () => Promise<object>, stop: () => void, features: object, viewer: object }>}
 */
export async function mount(element, { base, app, feature, sites = {}, ui5, theme, keep = null }) {
	const baseUrl = new URL(base, location.href);
	const appUrl = new URL(app, baseUrl).href;
	adoptStyles(element.getRootNode());
	element.classList.add("sbx-root");
	element.replaceChildren();
	const [, sample] = await Promise.all([
		loadUi5({ src: ui5 ?? new URL("resources/sap-ui-core.js", baseUrl).href, theme }),
		fetch(new URL(feature, baseUrl)).then((r) => r.text())
	]);
	const [FlexibleColumnLayout, Page, Button, fLibrary] = await use(["sap/f/FlexibleColumnLayout", "sap/m/Page", "sap/m/Button", "sap/f/library"]);
	const { LayoutType } = fLibrary;

	const store = browserStore({ files: { [`features/${feature.split("/").pop()}`]: sample }, key: keep });
	const viewer = await createViewer({ appUrl, stage: element, text: TEXT });

	// Wide: both columns. A phone (one column): the files, and the app while recording or running,
	// or when asked (App / back).
	let phone = false;
	const showApp = (on) => {
		if (phone) fcl.setLayout(on ? LayoutType.MidColumnFullScreen : LayoutType.OneColumn);
		// the whole app in view, not cut by the window's edge: the steps act where a user can
		if (on) element.scrollIntoView({ block: "nearest" });
	};
	const appButton = new Button({ text: "App", icon: "sap-icon://background", visible: false, press: () => showApp(true) });
	const features = await createFeatures({
		store, viewer, appUrl, sites,
		onActivity: ({ active }) => showApp(active)
	});
	features.control.getContent()[0].insertContent(appButton, 0); // the toolbar, first
	const appPage = new Page({ showHeader: false, enableScrolling: false, title: TEXT.appUnderTest, showNavButton: true,
		navButtonPress: () => showApp(false), content: [viewer.control] }).addStyleClass("sbx-app-page");
	const fcl = new FlexibleColumnLayout({
		layout: LayoutType.TwoColumnsMidExpanded,
		beginColumnPages: [features.control], midColumnPages: [appPage],
		stateChange: (e) => {
			const one = e.getParameter("maxColumnsCount") === 1;
			if (one === phone) return;
			phone = one;
			appButton.setVisible(one);
			appPage.setShowHeader(one);
			fcl.setLayout(one ? LayoutType.OneColumn : LayoutType.TwoColumnsMidExpanded);
		}
	});
	fcl.placeAt(element);

	// the app, loaded before the sandbox says it is ready
	await new Promise((done) => {
		if (viewer.frame.contentDocument?.readyState === "complete" && viewer.frame.contentWindow?.location.href !== "about:blank") done();
		else viewer.frame.addEventListener("load", done, { once: true });
	});
	return { run: features.run, runAll: features.runAll, stop: features.stop, features, viewer };
}
