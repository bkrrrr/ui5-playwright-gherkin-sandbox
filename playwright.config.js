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
		{ name: "desktop", use: { ...devices["Desktop Chrome"] }, grepInvert: /@phone/ },
		{ name: "safari", use: { ...devices["Desktop Safari"] }, grepInvert: /@phone/ },
		{ name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ }
	]
});
