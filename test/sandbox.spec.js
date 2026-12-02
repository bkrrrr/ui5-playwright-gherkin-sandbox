// Tests against the built demo (npm run build first), served as GitHub Pages serves it: under
// /ui5-playwright-gherkin-sandbox/. No request may go to another host or outside that path.
import { test, expect } from "@playwright/test";

/** Collects requests to other hosts, failed responses and errors while a page is open. */
function watch(page) {
	const problems = [];
	page.on("request", (r) => {
		const url = new URL(r.url());
		if (!["localhost", "127.0.0.1"].includes(url.hostname) && !url.protocol.startsWith("data")) problems.push(`third-party request: ${r.url()}`);
	});
	page.on("console", (m) => {
		const ui5UnloadWarning = m.text() === "Permissions policy violation: unload is not allowed in this document."
			&& m.location().url.endsWith("/app/resources/sap-ui-custom.js");
		if (m.type() === "error" && !ui5UnloadWarning) {
			problems.push(`console: ${m.text()}`);
		}
	});
	page.on("pageerror", (e) => problems.push(`error: ${e.message}`));
	page.on("response", (r) => {
		if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`);
	});
	return problems;
}

test("the demo page loads in the page's theme, nothing from other hosts", async ({ page }) => {
	const problems = watch(page);
	await page.goto("./");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await expect(page.locator(".sandbox").getByRole("button", { name: "Run" })).toBeEnabled({ timeout: 30_000 });
	expect(await page.evaluate(() => document.documentElement.dataset.theme)).toMatch(/^sap_horizon/);
	expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain("Lato");
	expect(problems).toEqual([]);
});

test("the demo app is an OpenUI5 app with its own OpenUI5, nothing from other hosts", async ({ page }) => {
	const problems = watch(page);
	await page.goto("app/index.html");
	await expect(page.getByText("Notebook")).toBeVisible({ timeout: 30_000 });
	await page.getByRole("button", { name: "Add" }).click();
	await expect(page.getByRole("dialog", { name: "New product" })).toBeVisible();
	expect(problems).toEqual([]);
});

test("the sandbox runs its sample against the demo app, nothing from other hosts", async ({ page }) => {
	test.setTimeout(120_000);
	const problems = watch(page);
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(sandbox.frameLocator("iframe").getByText("Notebook")).toBeVisible({ timeout: 30_000 });
	await expect(sandbox.getByRole("button", { name: "Run" })).toBeEnabled();
	await sandbox.getByRole("option", { name: "Fast" }).click();
	await sandbox.getByRole("button", { name: "Run" }).click();
	await expect(sandbox.getByText(/6 scenarios · 6 passed · 28 steps/)).toBeVisible({ timeout: 60_000 });
	await expect(sandbox.locator(".sbx-box")).toBeHidden(); // no box stays over the app
	expect(problems).toEqual([]);
});

test("the app keeps its size and floats along while the page follows the steps", async ({ page }) => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 1400, height: 900 });
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	const app = sandbox.locator(".sbx-browser");
	await expect(sandbox.frameLocator("iframe").getByText("Notebook")).toBeVisible({ timeout: 30_000 });
	// the editor is as tall as its text, wrapped lines included: no scrollbar of its own
	const overflow = () => sandbox.locator("ui5-textarea").evaluate((host) => {
		const area = host.shadowRoot.querySelector("textarea");
		return area.scrollHeight - area.clientHeight;
	});
	await expect.poll(overflow).toBeLessThanOrEqual(1);
	const before = await app.boundingBox();
	await sandbox.getByRole("option", { name: "Normal" }).click();
	await sandbox.getByRole("button", { name: "Run" }).click();
	// a run starts with the app at the top, below the page's sticky header (3.5rem + 1rem)
	await expect.poll(async () => Math.round((await app.boundingBox()).y), { timeout: 30_000 }).toBe(72); // glides; slow under load
	await expect(sandbox.getByText(/6 scenarios · 6 passed/)).toBeVisible({ timeout: 90_000 });
	expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0); // the page followed the steps down
	await expect(sandbox.getByRole("tab", { name: "Run ✓" })).toBeVisible();
	// at the last result, the app is still in view, at its size: it floated along
	await sandbox.locator("ui5-li-custom").last().scrollIntoViewIfNeeded();
	const after = await app.boundingBox();
	expect(Math.round(after.height)).toBe(Math.round(before.height));
	expect(after.y).toBeGreaterThanOrEqual(0);
	expect(after.y + after.height).toBeLessThanOrEqual(900);
});

test("a failing step explains itself in the sandbox", async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(sandbox.getByRole("button", { name: "Run" })).toBeEnabled({ timeout: 30_000 });
	await sandbox.locator("ui5-textarea textarea").fill('Feature: X\n\n  Scenario: Wrong button\n    Given I open the site "Products"\n    When I press the button "Remove"\n');
	await sandbox.getByRole("option", { name: "Fast" }).click();
	await sandbox.getByRole("button", { name: "Run" }).click();
	await expect(sandbox.getByText(/1 failed/)).toBeVisible({ timeout: 60_000 });
	await expect(sandbox.locator(".sbx-error")).toContainText('"Add"'); // the message names the button that exists
});

test("the step builder writes ui5-playwright-gherkin sentences from what the app shows", async ({ page }) => {
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(sandbox.getByRole("button", { name: "Run" })).toBeEnabled({ timeout: 30_000 });
	// suggestions are what the app shows: wait until it has drawn its buttons
	await expect(sandbox.frameLocator("iframe").getByRole("button", { name: "Add" })).toBeVisible({ timeout: 30_000 });
	const text = sandbox.locator(".pg-text input");
	await text.fill("Ad");
	await expect(page.getByRole("option", { name: "Add" })).toBeVisible(); // suggested from the app's buttons
	await text.fill("Add");
	await expect(sandbox.locator(".pg-preview")).toHaveText('When I press the button "Add"');
	await sandbox.getByRole("button", { name: "Add step" }).click();
	expect(await sandbox.locator("ui5-textarea").evaluate((el) => el.value)).toContain('When I press the button "Add"');
	// examples from the step reference insert themselves too
	await sandbox.getByRole("tab", { name: "Help" }).click();
	await sandbox.getByRole("button", { name: 'Then I should not see a dialog' }).click();
	expect(await sandbox.locator("ui5-textarea").evaluate((el) => el.value)).toMatch(/(Then|And) I should not see a dialog/);
});

test("phone: recording with taps, and what is tapped still happens @phone", async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(sandbox.getByRole("button", { name: "Record" })).toBeEnabled({ timeout: 30_000 });
	await sandbox.getByRole("button", { name: "Record" }).tap();
	await expect(sandbox.getByText(/Recording: use the app/)).toBeVisible();
	const app = page.frameLocator(".sandbox iframe");
	await app.getByRole("button", { name: "Add" }).tap();
	await expect(app.getByRole("dialog")).toBeVisible(); // a tap is not swallowed
	// the dialog has opened (it comes late, loaded on first use: what the steps wait for too)
	await expect(sandbox).toHaveAttribute("data-recorder", "idle");
	await expect(app.locator(".sapUiPopupInitial")).toHaveCount(0);
	await app.getByRole("textbox", { name: "Name" }).tap();
	await expect(app.getByRole("textbox", { name: "Name" })).toBeFocused();
	// fill, not single keys: UI5 selects a field's text a few ms after focusing it, which overwrites
	// a key typed faster than a person can (the steps fill too)
	await app.getByRole("textbox", { name: "Name" }).fill("Tablet");
	// right after tapping into a field: UI5 ignores mouse events for a moment, the recorder waits
	await app.getByRole("button", { name: "Save" }).tap();
	await expect(app.getByRole("dialog")).toBeHidden({ timeout: 15_000 });
	await expect(app.getByRole("row").filter({ hasText: "Tablet" })).toHaveCount(1);
	const value = await sandbox.locator("ui5-textarea").evaluate((el) => el.value);
	expect(value).toContain('And I write "Tablet" into "Name" at the "dialog"');
	expect(value).toContain('And I press the button "Save" at the "dialog"');
});

test("recording goes on when the app loads a new page", async ({ page }) => {
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(sandbox.getByRole("button", { name: "Record" })).toBeEnabled({ timeout: 30_000 });
	await sandbox.getByRole("button", { name: "Record" }).click();
	await expect(sandbox.getByText(/Recording: use the app/)).toBeVisible();
	const app = page.frameLocator(".sandbox iframe");
	// a new document in the app's frame, as a link or another app would load
	await page.frames()[1].evaluate(() => location.reload());
	await expect(app.getByRole("button", { name: "Add" })).toBeVisible({ timeout: 30_000 });
	await app.getByRole("button", { name: "Add" }).click();
	await expect(app.getByRole("dialog")).toBeVisible(); // held, named and done by the recorder
	await expect.poll(() => sandbox.locator("ui5-textarea").evaluate((el) => el.value)).toContain('When I press the button "Add"');
});

test.describe("recording", () => {
	test.use({ viewport: { width: 1400, height: 2000 } }); // the whole app in view: clicks land in it
	test("clicks, typing and checks become steps that replay", async ({ page }) => {
		test.setTimeout(180_000);
		const problems = watch(page);
		await page.goto("./");
		const sandbox = page.locator(".sandbox");
		await expect(sandbox.getByRole("button", { name: "Record" })).toBeEnabled({ timeout: 30_000 });
		await sandbox.getByRole("button", { name: "Record" }).click();
		await expect(sandbox.getByText(/Recording: use the app/)).toBeVisible(); // listening from now on
		const app = page.frameLocator(".sandbox iframe");
		// only the recorded scenario: the sample has some of the same lines
		const editor = () => sandbox.locator("ui5-textarea").evaluate((el) => el.value.slice(el.value.indexOf("Scenario: Recorded")));
		const idle = () => expect(sandbox).toHaveAttribute("data-recorder", "idle"); // the click is named and done
		// what the steps wait for too: no dialog still opening (UI5 blocks keys in it until then)
		const opened = async () => {
			await expect(app.getByRole("dialog")).toBeVisible();
			await expect(app.locator(".sapUiPopupInitial")).toHaveCount(0);
		};
		const recorded = async (line) => {
			await expect.poll(editor, { message: `recorded: ${line}` }).toContain(line).catch(async (error) => {
				const value = await editor();
				throw new Error(`${error.message}\nrecorded so far:\n${value}`);
			});
		};

		// the toggle shows the recording, and the helper the step a click would record
		await expect(sandbox.getByRole("option", { name: "My recording" })).toHaveAttribute("aria-selected", "true");
		await app.getByRole("button", { name: "Add" }).hover();
		await expect(sandbox.locator(".sbx-box span")).toHaveText('I press the button "Add"');
		await app.getByRole("button", { name: "Add" }).click();
		await recorded('When I press the button "Add"');
		await idle();
		// the box of the replayed click fades; and leaving the app takes the hover box away
		await page.mouse.move(5, 5);
		await expect(sandbox.locator(".sbx-box")).toBeHidden({ timeout: 5_000 });
		await opened(); // the dialog comes late (loaded on first use): the press could not wait for it
		// fill, not single keys: UI5 selects a field's text shortly after focusing it, which under load
		// can land after the first typed key (the app's behaviour, not the recorder's)
		await app.getByRole("textbox", { name: "Name" }).fill("Tablet");
		// straight into the next field: the first one's entry must not get lost
		await app.getByRole("spinbutton", { name: "Price" }).fill("399");
		await app.locator("[id$='--category-label']").click(); // what a user clicks on a Select
		await recorded('And I write "Tablet" into "Name" at the "dialog"');
		await recorded('And I write "399" into "Price" at the "dialog"');
		await idle();
		await app.getByRole("option", { name: "Tablets" }).click();
		await recorded('And I select "Tablets" in "Category" at the "dialog"');
		await idle();
		await app.getByRole("button", { name: "Save" }).click();
		await recorded('And I press the button "Save" at the "dialog"');
		await idle();
		await app.getByText("Product \"Tablet\" added").click({ button: "right" });
		await page.locator(".sbx-checks ui5-menu-item").first().click();
		await recorded('Then I should see the text "Product \\"Tablet\\" added"');
		await app.getByRole("row").filter({ hasText: "Monitor" }).getByRole("button", { name: "Delete" }).click();
		await app.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
		await recorded('And I press the button "Delete" at the "dialog"');
		await idle();
		// the table's counter: the title as it reads, and the rows it says it has (Tablet in, Monitor out)
		await expect(app.getByText("Products (3)")).toBeVisible();
		await app.getByText("Products (3)").click({ button: "right" });
		const items = page.locator(".sbx-checks ui5-menu-item");
		await expect.poll(() => items.evaluateAll((els) => els.map((el) => el.text))) // the label is a property
			.toEqual(['I should see the title "Products (3)"', "I should see 3 rows"]);
		await items.nth(1).click();
		await recorded("Then I should see 3 rows");
		await sandbox.getByRole("button", { name: "Stop recording" }).click();
		expect(await editor()).toContain('And I write "Tablet" into "Name" at the "dialog"');

		// what was recorded replays on its own; the example is untouched
		expect(await editor()).toContain('Given I open the site "Products"');
		await sandbox.getByRole("option", { name: "Fast" }).click();
		await sandbox.getByRole("button", { name: "Run" }).click();
		await expect(sandbox.getByText(/1 scenario · 1 passed/)).toBeVisible({ timeout: 90_000 });
		await sandbox.getByRole("tab", { name: "Feature" }).click(); // Run showed the results
		await sandbox.getByRole("option", { name: "Example" }).click();
		expect(await sandbox.locator("ui5-textarea").evaluate((el) => el.value)).not.toContain("Scenario: Recorded");
		expect(problems).toEqual([]);
	});
});
