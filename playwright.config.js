// The demo in Chromium, WebKit and on a phone, from dist/ (npm run build), under the path GitHub
// Pages serves it at.
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
	testDir: "test",
	fullyParallel: true,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? "github" : "list",
	use: { baseURL: "http://localhost:4174/ui5-playwright-gherkin-sandbox/" },
	webServer: {
		command: "node scripts/serve.js dist 4174 ui5-playwright-gherkin-sandbox",
		url: "http://localhost:4174/ui5-playwright-gherkin-sandbox/",
		reuseExistingServer: !process.env.CI
	},
	projects: [
		// the desktop projects keep the test driver's standard desktop window (DEVICE_SIZES.desktop, 1440 x 900), not the
		// device's 1280 x 720: a narrower window lays the table out with fewer columns, and the checks then fail
		{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }, grepInvert: /@phone/ },
		{ name: "safari", use: { ...devices["Desktop Safari"], viewport: { width: 1440, height: 900 } }, grepInvert: /@phone/ },
		{ name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ }
	]
});
