// Tests against the built demo (npm run build first), served as GitHub Pages serves it: under
// /ui5-playwright-gherkin-sandbox/. No request may go to another host or outside that path.
import { spawnSync } from "node:child_process";
import { test, expect } from "./test.js";

/** Collects requests to other hosts, failed responses and errors while a page is open. */
function watch(page) {
	const problems = [];
	page.on("request", (r) => {
		const url = new URL(r.url());
		if (!["localhost", "127.0.0.1"].includes(url.hostname) && !url.protocol.startsWith("data")) problems.push(`third-party request: ${r.url()}`);
	});
	page.on("console", (m) => {
		const ui5UnloadWarning = m.text() === "Permissions policy violation: unload is not allowed in this document."
			&& /\/app\/resources\/sap-ui-(custom|core)\.js$/.test(m.location().url);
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

// a failed test shows where the run in the sandbox stood
test.afterEach(async ({ page }, info) => {
	if (info.status === info.expectedStatus) return;
	const text = (sel) => page.locator(sel).allInnerTexts().then((all) => all.join(" | ").replace(/\s+/g, " ").slice(0, 1500)).catch(() => "?");
	console.log(`[${info.title}] failed: ${await text(".sbx-row:has(.sbx-error)")}\nstrip: ${await text(".sandbox .sapMMsgStrip")}\nnow: ${await text(".sbx-now")}`);
});

const run = (sandbox) => sandbox.getByRole("button", { name: "Run", exact: true });
/** The feature editor (CodeEditor, which is Ace): its text, and text put in as a paste would. */
const editor = (sandbox) => sandbox.locator(".sbx-code");
// in the page: the Ace editor inside the CodeEditor control at el
const source = (sandbox) => editor(sandbox).evaluate((el) => sap.ui.require("sap/ui/core/Element").closestTo(el).getAceEditor().getValue());
const write = (sandbox, text) => editor(sandbox).evaluate((el, t) => sap.ui.require("sap/ui/core/Element").closestTo(el).getAceEditor().setValue(t, 1), text);
const popup = (page) => page.locator(".ace_autocomplete");
// Escape closes the suggestions; without them it moves the focus to the editor's frame (Ace's keyboard mode)
const closeSuggestions = async (page) => {
	await page.waitForTimeout(400);
	if (await popup(page).isVisible()) await page.keyboard.press("Escape");
	await expect(popup(page)).toBeHidden();
};
/** The run speed, a Select in the toolbar. */
async function speed(sandbox, name) {
	await sandbox.locator(".sapMSltLabel[title='Speed']").click(); // the Select as a user sees it (its combobox lies under the label)
	await sandbox.page().getByRole("option", { name, exact: true }).click();
}
/** New, Disable, Enable, Delete: in the toolbar, or in its overflow menu when the column is narrow. */
async function fileAction(sandbox, name) {
	const button = sandbox.locator(".sbx-features").getByRole("button", { name, exact: true });
	if (!(await button.isVisible())) {
		await sandbox.locator(".sbx-features [id$='-overflowButton']").first().click();
	}
	await sandbox.page().locator(".sapMPopover:visible, .sbx-features").getByRole("button", { name, exact: true }).first().click();
}
const tab = (sandbox, name) => sandbox.locator(".sbx-files").getByRole("tab", { name: new RegExp(`^${name.replace(".", "\\.")}`) });

test("the demo page loads in the page's theme, nothing from other hosts", async ({ page }) => {
	const problems = watch(page);
	await page.goto("./");
	await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
	await expect(run(page.locator(".sandbox"))).toBeEnabled({ timeout: 30_000 });
	expect(await page.evaluate(() => document.documentElement.dataset.theme)).toMatch(/^sap_horizon/);
	expect(await page.evaluate(() => sap.ui.require("sap/ui/core/Theming").getTheme())).toMatch(/^sap_horizon/);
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
	await expect(tab(sandbox, "products.feature")).toBeVisible();
	await expect(run(sandbox)).toBeEnabled();
	await speed(sandbox, "Fast");
	await run(sandbox).click();
	await expect(sandbox.getByText(/6 scenarios · 6 passed · 28 steps/)).toBeVisible({ timeout: 60_000 });
	await expect(sandbox.getByRole("option", { name: "Run ✓" })).toBeVisible();
	await expect(sandbox.locator(".sbx-box")).toBeHidden(); // no box stays over the app
	expect(problems).toEqual([]);
});

test("the app keeps its place and size while the results follow the steps", async ({ page }) => {
	test.setTimeout(200_000);
	await page.setViewportSize({ width: 1400, height: 900 });
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	const app = sandbox.locator(".sbx-viewer");
	await expect(sandbox.frameLocator("iframe").getByText("Notebook")).toBeVisible({ timeout: 30_000 });
	// the editor is as tall as its text, wrapped lines included: no scrollbar of its own
	const height = () => editor(sandbox).evaluate((el) => {
		const ace = sap.ui.require("sap/ui/core/Element").closestTo(el).getAceEditor();
		return { bar: ace.renderer.scrollBarV.isVisible, tall: ace.container.offsetHeight >= ace.session.getScreenLength() * ace.renderer.lineHeight };
	});
	await expect.poll(async () => { const h = await height(); return !h.bar && h.tall; }).toBe(true);
	await speed(sandbox, "Normal");
	await run(sandbox).click();
	// a run first brings the whole sandbox into view; from then on nothing moves
	await expect(sandbox.locator(".sbx-row").first()).toBeVisible();
	await expect(app).toBeInViewport({ ratio: 0.99 }); // sub-pixel edges
	const before = await app.boundingBox();
	await expect(sandbox.getByText(/6 scenarios · 6 passed/)).toBeVisible({ timeout: 150_000 });
	await expect(sandbox.locator(".sbx-row").last()).toBeInViewport(); // the column followed the steps down
	const after = await app.boundingBox();
	for (const side of ["x", "y", "width", "height"]) expect(Math.abs(after[side] - before[side]), side).toBeLessThanOrEqual(1); // a pixel of rounding
});

test("a failing step explains itself in the sandbox", async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(run(sandbox)).toBeEnabled({ timeout: 30_000 });
	await write(sandbox, 'Feature: X\n\n  Scenario: Wrong button\n    Given I open the site "Products"\n    When I press the button "Remove"\n');
	await speed(sandbox, "Fast");
	await run(sandbox).click();
	await expect(sandbox.getByText(/1 failed/)).toBeVisible({ timeout: 60_000 });
	await expect(sandbox.locator(".sbx-error")).toContainText('"Add"'); // the message names the button that exists
});

test("examples from the step reference insert themselves at the cursor", async ({ page }) => {
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(run(sandbox)).toBeEnabled({ timeout: 30_000 });
	// examples from the step reference insert themselves too
	await sandbox.getByRole("option", { name: "Help" }).click();
	await sandbox.getByRole("button", { name: "Then I should not see a dialog" }).click();
	await expect.poll(() => source(sandbox)).toMatch(/(Then|And) I should not see a dialog/);
});

test("the editor suggests sentences slot by slot, with what the app shows; Ctrl+Enter runs", async ({ page }) => {
	test.setTimeout(120_000);
	const problems = watch(page);
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(sandbox.frameLocator("iframe").getByRole("button", { name: "Add" })).toBeVisible({ timeout: 30_000 });
	await fileAction(sandbox, "New");
	await page.getByRole("dialog").getByRole("textbox").fill("suggested");
	await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
	await expect(tab(sandbox, "suggested.feature")).toBeVisible();
	await speed(sandbox, "Fast");
	await editor(sandbox).locator(".ace_content").click();
	await page.keyboard.press("Control+End");
	const pick = async (typed, shown) => {
		await page.keyboard.type(typed);
		await expect(popup(page)).toBeVisible();
		await expect(popup(page).locator(".ace_selected")).toContainText(shown);
		await page.keyboard.press("Enter");
	};
	await pick("Wh", "When");   // a keyword, then the sentences
	await pick("I pr", 'I press the <kind> "');   // then the kinds
	await pick("bu", 'button "');   // then the buttons the app shows
	await pick("Ad", "Add");
	await expect.poll(() => source(sandbox)).toBe('Feature: Suggested\n\n  Scenario: Suggested\n    Given I open the site "Products"\n    When I press the button "Add"');
	await page.keyboard.type(" ");   // where: at the "...", in the row "..."
	await expect(popup(page)).toContainText('at the "');
	await page.keyboard.press("Escape");
	await expect(editor(sandbox)).toHaveAttribute("data-marks", "0");   // every step is one the library knows
	await page.keyboard.press("Control+Enter");
	await expect(sandbox.getByText(/1 scenario · 1 passed/)).toBeVisible({ timeout: 60_000 });
	expect(problems).toEqual([]);
});

test("the editor marks steps no sentence matches, indents keyword lines as they are typed, and formats on leaving it and when typing pauses", async ({ page }) => {
	test.setTimeout(90_000); // pauses of 3 s on purpose
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(run(sandbox)).toBeEnabled({ timeout: 30_000 });
	await fileAction(sandbox, "New");
	await page.getByRole("dialog").getByRole("textbox").fill("messy");
	await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
	await expect(tab(sandbox, "messy.feature")).toBeVisible();
	await write(sandbox, 'Feature: Messy\nScenario: One\nGiven I open the site "Products"\n      When I fly away\n  # back to the list\nThen I should see rows\n|a|bb|\n');
	await expect(editor(sandbox)).toHaveAttribute("data-marks", "1");
	await expect(editor(sandbox).locator(".sbx-mark-warning")).toHaveCount(1);
	// leaving the editor formats it
	await editor(sandbox).locator(".ace_content").click();
	await page.evaluate(() => document.activeElement?.blur());
	await expect.poll(() => source(sandbox)).toBe('Feature: Messy\n\n  Scenario: One\n    Given I open the site "Products"\n    When I fly away\n    # back to the list\n    Then I should see rows\n      | a | bb |\n');
	// a keyword line takes its place as it is typed
	await editor(sandbox).locator(".ace_content").click();
	await page.keyboard.press("Control+End");
	await page.keyboard.type("Scenario:");
	await closeSuggestions(page); // Enter would take a suggestion
	await page.keyboard.press("Enter");
	await page.keyboard.type("Then ");
	await closeSuggestions(page);
	await expect.poll(() => source(sandbox), { timeout: 6000 }).toMatch(/\n {2}Scenario:\n {4}Then \n?$/); // formatted meanwhile: the end of the file gets its line break
	// a pause in typing formats too: the cursor stays after what was typed, with its space, and typing goes on
	await page.keyboard.type("I should see rows");
	await closeSuggestions(page);
	await page.keyboard.press("Enter");
	await page.keyboard.type("      |x|yy| "); // one row: after Enter, Ace starts the next with its own "|"
	await closeSuggestions(page);
	await expect.poll(() => source(sandbox), { timeout: 6000 }).toMatch(/\n {4}Then I should see rows\n {6}\| x \| yy \| \n$/);
	await page.keyboard.type("!");
	await expect.poll(() => source(sandbox)).toMatch(/\| x \| yy \| !\n$/);
	// what the formatter would drop (text after a row's last "|") stays, also after a pause
	await page.waitForTimeout(3500);
	expect(await source(sandbox)).toMatch(/\| x \| yy \| !\n$/);
	// a file that does not parse is left as it is
	const broken = 'Feature: Messy\n  Scenario: One\n    When I press the button "Add"\n    Oops\n';
	await write(sandbox, broken);
	await expect(editor(sandbox).locator(".sbx-mark-error")).toHaveCount(1);
	await page.evaluate(() => document.activeElement?.blur());
	await page.waitForTimeout(3500);
	expect(await source(sandbox)).toBe(broken);
});

test("feature files: new, disabled (Run all skips it), deleted", async ({ page }) => {
	test.setTimeout(120_000);
	const problems = watch(page);
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(run(sandbox)).toBeEnabled({ timeout: 30_000 });
	await fileAction(sandbox, "New");
	await page.getByRole("dialog").getByRole("textbox").fill("orders");
	await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
	await expect(tab(sandbox, "orders.feature")).toBeVisible();
	await expect.poll(() => source(sandbox)).toMatch(/^Feature: Orders\n\n {2}Scenario: Orders\n {4}Given I open the site "Products"\n$/);
	await write(sandbox, 'Feature: Orders\n\n  Scenario: Fails on purpose\n    Given I open the site "Products"\n    Then I should see the button "Nothing"\n');
	// disabled: @skip on the Feature line, and Run all leaves it out
	await fileAction(sandbox, "Disable");
	await expect.poll(() => source(sandbox)).toMatch(/^@skip\nFeature: Orders/);
	await speed(sandbox, "Fast");
	await sandbox.getByRole("button", { name: "Run all" }).click();
	await expect(sandbox.getByText(/^6 scenarios · 6 passed/)).toBeVisible({ timeout: 90_000 });
	// deleted after asking
	await tab(sandbox, "orders.feature").click();
	await fileAction(sandbox, "Delete");
	await page.getByRole("alertdialog").getByRole("button", { name: "OK" }).click();
	await expect(tab(sandbox, "orders.feature")).toHaveCount(0);
	await expect(tab(sandbox, "products.feature")).toHaveAttribute("aria-selected", "true");
	expect(problems).toEqual([]);
});

test("phone: recording with taps, and what is tapped still happens @phone", async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(sandbox.getByRole("button", { name: "Record" })).toBeEnabled({ timeout: 30_000 });
	await sandbox.getByRole("button", { name: "Record" }).tap();
	await expect(sandbox.getByText(/Recording: use the app/)).toBeVisible(); // the app, full width
	const app = page.frameLocator(".sandbox iframe");
	await app.getByRole("button", { name: "Add" }).tap();
	await expect(app.getByRole("dialog")).toBeVisible(); // a tap is not swallowed
	// the dialog has opened (it comes late, loaded on first use: what the steps wait for too)
	await expect(sandbox.locator(".sbx-viewer")).toHaveAttribute("data-recorder", "idle");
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
	await expect.poll(() => source(sandbox)).toContain('And I press the button "Save" at the "dialog"');
	expect(await source(sandbox)).toContain('And I write "Tablet" into "Name" at the "dialog"');
});

test("recording goes on when the app loads a new page", async ({ page }) => {
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(sandbox.getByRole("button", { name: "Record" })).toBeEnabled({ timeout: 30_000 });
	await sandbox.getByRole("button", { name: "Record" }).click();
	await expect(sandbox.getByText(/Recording: use the app/)).toBeVisible();
	const app = page.frameLocator(".sandbox iframe");
	// a new document in the app's frame, as a link or another app would load
	await page.frames()[1].waitForLoadState();
	// a navigation that ends the evaluation (WebKit) is the new document this wants
	await page.frames()[1].evaluate(() => { setTimeout(() => location.reload(), 0); }).catch(() => {});
	await expect(app.getByRole("button", { name: "Add" })).toBeVisible({ timeout: 30_000 });
	await app.getByRole("button", { name: "Add" }).click();
	await expect(app.getByRole("dialog")).toBeVisible(); // held, named and done by the recorder
	await expect.poll(() => source(sandbox)).toContain('When I press the button "Add"');
});

test.describe("recording", () => {
	test.use({ viewport: { width: 1600, height: 2000 } }); // the whole app in view: clicks land in it
	test("clicks, typing and checks become steps that replay", async ({ page }) => {
		test.setTimeout(180_000);
		const problems = watch(page);
		await page.goto("./");
		const sandbox = page.locator(".sandbox");
		await expect(sandbox.getByRole("button", { name: "Record" })).toBeEnabled({ timeout: 30_000 });
		// into a file of its own, so it runs alone
		await fileAction(sandbox, "New");
		await page.getByRole("dialog").getByRole("textbox").fill("recorded");
		await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
		await expect(tab(sandbox, "recorded.feature")).toBeVisible();
		await write(sandbox, "Feature: My recording\n");
		await sandbox.getByRole("button", { name: "Record" }).click();
		await expect(sandbox.getByText(/Recording: use the app/)).toBeVisible(); // listening from now on
		const app = page.frameLocator(".sandbox iframe");
		const recordedSoFar = () => source(sandbox);
		const idle = () => expect(sandbox.locator(".sbx-viewer")).toHaveAttribute("data-recorder", "idle"); // the click is named and done
		// what the steps wait for too: no dialog still opening (UI5 blocks keys in it until then)
		const opened = async () => {
			await expect(app.getByRole("dialog")).toBeVisible();
			await expect(app.locator(".sapUiPopupInitial")).toHaveCount(0);
		};
		const recorded = async (line) => {
			await expect.poll(recordedSoFar, { message: `recorded: ${line}` }).toContain(line).catch(async (error) => {
				throw new Error(`${error.message}\nrecorded so far:\n${await recordedSoFar()}`);
			});
		};
		const checks = page.locator(".sbx-checks .sapMLIB");

		// the helper shows the step a click would record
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
		await checks.first().click();
		await recorded('Then I should see the text "Product \\"Tablet\\" added"');
		await app.getByRole("row").filter({ hasText: "Monitor" }).getByRole("button", { name: "Delete" }).click();
		await app.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
		await recorded('And I press the button "Delete" at the "dialog"');
		await idle();
		// the table's counter: the title as it reads, and the rows it says it has (Tablet in, Monitor out)
		await expect(app.getByText("Products (3)")).toBeVisible();
		await app.getByText("Products (3)").click({ button: "right" });
		await expect.poll(() => checks.allInnerTexts()).toEqual(['I should see the title "Products (3)"', "I should see 3 rows"]);
		await checks.nth(1).click();
		await recorded("Then I should see 3 rows");
		await sandbox.getByRole("button", { name: "Stop recording" }).click();

		// what was recorded replays on its own; the sample is untouched
		expect(await recordedSoFar()).toContain('Given I open the site "Products"');
		await speed(sandbox, "Fast");
		await run(sandbox).click();
		await expect(sandbox.getByText(/1 scenario · 1 passed/)).toBeVisible({ timeout: 90_000 });
		await tab(sandbox, "products.feature").click();
		await expect.poll(() => source(sandbox)).not.toMatch(/Scenario: Recorded/);
		expect(problems).toEqual([]);
	});
});

const open = async (page) => {
	await page.goto("./");
	const sandbox = page.locator(".sandbox");
	await expect(run(sandbox)).toBeEnabled({ timeout: 30_000 });
	return { sandbox, app: page.frameLocator(".sandbox iframe") };
};
const record = async (sandbox) => {
	await sandbox.getByRole("button", { name: "Record" }).click();
	await expect(sandbox.getByText(/Recording: use the app/)).toBeVisible();
};
const idle = (sandbox) => expect(sandbox.locator(".sbx-viewer")).toHaveAttribute("data-recorder", "idle");

test("the command says how it is used", () => {
	const { status, stderr } = spawnSync(process.execPath, ["bin/ui5-playwright-gherkin-sandbox.js"], { encoding: "utf8" });
	expect(status).toBe(1);
	expect(stderr).toContain("Usage: ui5-playwright-gherkin-sandbox build-app <dir>");
});

test("the theme follows the system's", async ({ page }) => {
	await page.emulateMedia({ colorScheme: "light" });
	await open(page);
	await page.emulateMedia({ colorScheme: "dark" });
	await expect.poll(() => page.evaluate(() => sap.ui.require("sap/ui/core/Theming").getTheme())).toBe("sap_horizon_dark");
});

test("a run of a file that does not parse says where", async ({ page }) => {
	const { sandbox } = await open(page);
	await write(sandbox, 'Feature: Messy\n  Scenario: One\n    When I press the button "Add"\n    Oops\n');
	await run(sandbox).click();
	await expect(sandbox.getByText(/^line 4, column 5: /)).toBeVisible();
});

test("a step no sentence matches: the snippet for it can be copied", async ({ page, context }) => {
	const { sandbox } = await open(page);
	await write(sandbox, "Feature: X\n\n  Scenario: Own step\n    When I fly away\n");
	await run(sandbox).click();
	await expect(sandbox.getByText(/1 undefined/)).toBeVisible({ timeout: 60_000 });
	const copy = sandbox.getByRole("button", { name: "Copy snippet" });
	await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("not allowed")); });
	await copy.click();
	await expect(page.getByText("Copying is blocked in this browser")).toBeVisible();
	await page.evaluate(() => { delete navigator.clipboard.writeText; });
	await context.grantPermissions(["clipboard-read", "clipboard-write"]);
	await copy.click();
	await expect(page.getByText("Copied", { exact: true })).toBeVisible();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("When('I fly away'");
});

test("feature files: a name that is taken, and none left", async ({ page }) => {
	const { sandbox } = await open(page);
	await fileAction(sandbox, "New");
	const dialog = page.getByRole("dialog");
	await dialog.getByRole("textbox").fill("products");
	await dialog.getByRole("button", { name: "Create" }).click();
	await expect(dialog.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
	await dialog.getByRole("button", { name: "Cancel" }).click();
	await expect(dialog).toBeHidden();
	await fileAction(sandbox, "Delete");
	await page.getByRole("alertdialog").getByRole("button", { name: "OK" }).click();
	await expect(sandbox.getByText("No feature files", { exact: true })).toBeVisible();
	await expect(editor(sandbox)).toBeHidden();
});

test.describe("recording in a window that shows the whole app", () => {
	test.use({ viewport: { width: 1600, height: 2000 } });
	test("recording: what hovering shows, keys, a field's value, and what no step can name", async ({ page }) => {
		test.setTimeout(90_000);
		const { sandbox, app } = await open(page);
		await record(sandbox);
		const label = sandbox.locator(".sbx-box span");
		await app.getByRole("button", { name: "Add" }).click();
		await expect(app.getByRole("dialog")).toBeVisible();
		await idle(sandbox);
		await expect(app.locator(".sapUiPopupInitial")).toHaveCount(0);

		const name = app.getByRole("textbox", { name: "Name" });
		await name.hover();
		await expect(label).toHaveText('I write … into "Name" at the "dialog"');
		await app.getByRole("combobox", { name: "Category" }).hover({ force: true });
		await expect(label).toHaveText('I select … in "Category" at the "dialog"');
		await name.hover(); // named already
		await expect(label).toHaveText('I write … into "Name" at the "dialog"');

		await name.fill("Tablet");
		await name.click({ button: "right" });
		await page.locator(".sbx-checks .sapMLIB").filter({ hasText: "the value of" }).click();
		await expect.poll(() => source(sandbox)).toContain('Then the value of "Name" at the "dialog" is "Tablet"');
		await name.press("Escape");
		await expect.poll(() => source(sandbox)).toContain('When I press "Escape" key');
		await expect(app.getByRole("dialog")).toBeHidden();
		await idle(sandbox);

		await app.locator("body").evaluate((body) => body.insertAdjacentHTML("beforeend", `<span id="decor" aria-hidden="true"
			style="position:fixed;z-index:9;bottom:0;left:0;width:20px;height:20px;background:red"></span>`));
		const before = await source(sandbox);
		const notNamed = page.getByText("No step can name this element, so it was not recorded.");
		await app.locator("#decor").click();
		await expect(notNamed).toHaveCount(1);
		await idle(sandbox);
		await app.locator("#decor").click({ button: "right" });
		await expect(notNamed).toHaveCount(2);
		expect(await source(sandbox)).toBe(before);
	});
});

test("phone: pressing and holding offers checks, scrolling is not a tap @phone", async ({ page }) => {
	const { sandbox, app } = await open(page);
	await sandbox.getByRole("button", { name: "Record" }).tap();
	await expect(sandbox.getByText(/Recording: use the app/)).toBeVisible();
	const recorded = async () => (await source(sandbox)).split(/Scenario: Recorded.*/)[1]?.trim();
	await expect.poll(recorded).toBe("");
	const { x, y, width, height } = await app.getByRole("button", { name: "Add" }).boundingBox();
	const at = { x: x + width / 2, y: y + height / 2 };
	const client = await page.context().newCDPSession(page);
	const touch = (type, ...touchPoints) => client.send("Input.dispatchTouchEvent", { type, touchPoints });

	await touch("touchStart", at);
	const checks = page.locator(".sbx-checks .sapMLIB");
	await expect(checks.first()).toBeVisible(); // while the finger is down
	await touch("touchEnd");
	await checks.first().tap();
	const check = 'Then I should see the button "Add"';
	await expect.poll(recorded).toBe(check);
	await expect(checks).toHaveCount(0);
	await idle(sandbox);

	await touch("touchStart", at);
	await touch("touchMove", { x: at.x, y: at.y + 60 });
	await touch("touchEnd");
	await idle(sandbox);
	expect(await recorded()).toBe(check);
	await expect(app.getByRole("dialog")).toHaveCount(0);
});
