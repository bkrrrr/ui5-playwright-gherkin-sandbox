// Runs first, before anything is drawn: picks the Horizon theme that matches the visitor's system
// settings (light, dark, high contrast), for the page (<html data-theme>) and for UI5 Web
// Components (their data-ui5-config). Nothing is stored; no cookie, no localStorage.
(function () {
	"use strict";
	var media = function (q) { return window.matchMedia && window.matchMedia(q).matches; };
	var dark = media("(prefers-color-scheme: dark)");
	var theme = media("(prefers-contrast: more)") || media("(forced-colors: active)")
		? (dark ? "sap_horizon_hcb" : "sap_horizon_hcw")
		: (dark ? "sap_horizon_dark" : "sap_horizon");
	var root = document.documentElement;
	root.dataset.theme = theme;
	root.classList.add("js");
	var config = document.querySelector("script[data-ui5-config]");
	if (config) {
		var settings = JSON.parse(config.textContent || "{}");
		settings.theme = theme;
		config.textContent = JSON.stringify(settings);
	}
}());
