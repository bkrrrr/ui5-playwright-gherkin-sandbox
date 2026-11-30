// The ui5-playwright-gherkin sandbox: write a feature (or build steps from the library's
// sentences, or record them by using the app), press Run, watch the steps drive the app in the
// frame. UI5 Web Components for the UI. The steps and their catalog (steps.json) are
// ui5-playwright-gherkin's; they run on sandbox-playwright-gherkin's runner and Playwright-like driver.
//
// The app under test is any UI5 app (OpenUI5, SAPUI5) in the frame. UI5 Web Components only draw
// this panel: they come with the package, and a page that uses them too shares one copy.
//
// Typed step definitions are not offered: they would need `new Function`, which a strict Content
// Security Policy forbids. Everything here works under `script-src 'self'`.

// themes (light, dark, high contrast) and translations of the panel, each fetched when first needed
import "@ui5/webcomponents/dist/Assets.js";
import "@ui5/webcomponents/dist/Button.js";
import "@ui5/webcomponents/dist/SegmentedButton.js";
import "@ui5/webcomponents/dist/SegmentedButtonItem.js";
import "@ui5/webcomponents/dist/TabContainer.js";
import "@ui5/webcomponents/dist/Tab.js";
import "@ui5/webcomponents/dist/TextArea.js";
import "@ui5/webcomponents/dist/MessageStrip.js";
import "@ui5/webcomponents/dist/List.js";
import "@ui5/webcomponents/dist/ListItemStandard.js";
import "@ui5/webcomponents/dist/ListItemCustom.js";
import "@ui5/webcomponents/dist/ListItemGroup.js";
import "@ui5/webcomponents/dist/Icon.js";
import "@ui5/webcomponents/dist/Toast.js";
import "@ui5/webcomponents/dist/Select.js";
import "@ui5/webcomponents/dist/Option.js";
import "@ui5/webcomponents/dist/Input.js";
import "@ui5/webcomponents/dist/features/InputSuggestions.js";
import "@ui5/webcomponents/dist/SuggestionItem.js";
import "@ui5/webcomponents/dist/Label.js";
import "@ui5/webcomponents-icons/dist/add.js";
import "@ui5/webcomponents-icons/dist/record.js";
import "@ui5/webcomponents/dist/Menu.js";
import "@ui5/webcomponents/dist/MenuItem.js";
import "@ui5/webcomponents-icons/dist/media-play.js";
import "@ui5/webcomponents-icons/dist/stop.js";
import "@ui5/webcomponents-icons/dist/reset.js";
import "@ui5/webcomponents-icons/dist/copy.js";
import "@ui5/webcomponents-icons/dist/border.js";
import "@ui5/webcomponents-icons/dist/synchronize.js";
import "@ui5/webcomponents-icons/dist/sys-enter-2.js";
import "@ui5/webcomponents-icons/dist/error.js";
import "@ui5/webcomponents-icons/dist/question-mark.js";
import "@ui5/webcomponents-icons/dist/pending.js";
import "@ui5/webcomponents-icons/dist/less.js";
import { createRegistry, formatSnippet, runFeatures } from "sandbox-playwright-gherkin";
import { createPage } from "sandbox-playwright-gherkin/dom";
import { defineSteps } from "ui5-playwright-gherkin/steps/index";
import { Ui5Page } from "ui5-playwright-gherkin/page";
import catalog from "ui5-playwright-gherkin/steps.json";
import { countCheck, describe as describeElement, toSteps } from "ui5-playwright-gherkin/record";
import { adoptStyles } from "./styles.js";

/** "Given I use a phone" ...: the sizes the ui5 fixture uses in Playwright. */
const DEVICE_SIZES = {
	phone: { width: 390, height: 844 },
	tablet: { width: 1024, height: 768 },
	desktop: { width: 1440, height: 900 }
};

const TEXT = {
	speed: "Speed", fast: "Fast", normal: "Normal", slow: "Slow",
	restore: "Restore sample", clearRecording: "Clear recording", stop: "Stop", run: "Run",
	showExample: "Example", showRecording: "My recording", showWhich: "Feature to show", recordingFeature: "My recording",
	cannotNameHover: "No step can name this", recordingEmpty: "Nothing recorded yet. Press Record and use the app.",
	feature: "Feature", steps: "Help", results: "Run", featureLabel: "Feature file",
	featureHint: "Ctrl/⌘ + Enter runs. Every step is verb · target · location; Add a step below writes them for you, Help lists them all.",
	stepsHint: "ui5-playwright-gherkin's sentences: every verb works with every target and location. Click an example to add it at the cursor.",
	builder: "Add a step", builderVerb: "Do", builderValue: "Value", builderKind: "Control", builderText: "Text or label",
	builderWhere: "Where", builderRow: "Row with text", builderAdd: "Add step", anyKind: "anything with this text",
	anywhere: "anywhere", inRow: "in the row …", needText: "Enter the text or label of the control.", needValue: "Enter a value.",
	record: "Record", stopRecording: "Stop recording", recorded: "Recorded",
	recording: "Recording: use the app as usual. Each click and entry becomes a step; right-click (on a phone: press and hold) anything to check it.",
	cannotName: "No step can name this element, so it was not recorded.",
	noRun: "No run yet. Press Run to execute the feature.",
	appUnderTest: "App under test", copy: "Copy snippet", copied: "Copied", copyBlocked: "Copying is blocked in this browser",
	untitled: "Untitled scenario"
};
const STATUS = {
	queued: ["border", "Neutral"],
	running: ["synchronize", "Information"],
	passed: ["sys-enter-2", "Positive"],
	failed: ["error", "Negative"],
	ambiguous: ["error", "Negative"],
	undefined: ["question-mark", "Critical"],
	pending: ["pending", "Critical"],
	skipped: ["less", "Neutral"]
};
const BAD = ["failed", "ambiguous", "undefined", "pending"];
const SNIPPET_BODY = "// e.g. await page.getByRole('button', { name: 'Save' }).click();\nreturn 'pending';";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Step text, with its "strings" emphasised. */
const stepHtml = (step) => `<b>${esc(step.keyword.trim())}</b> ${step.text.split(/("(?:[^"\\]|\\.)*")/)
	.map((part, i) => (i % 2 ? `<em>${esc(part)}</em>` : esc(part))).join("")}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The builder's verbs: ui5-playwright-gherkin's pattern "verb · target · location".
const BUILDER_VERBS = [
	{ label: "press", make: (t, l) => `When I press ${t}${l}` },
	{ label: "write … into", value: true, make: (t, l, v) => `When I write "${v}" into ${t}${l}` },
	{ label: "select … in", value: true, make: (t, l, v) => `When I select "${v}" in ${t}${l}` },
	{ label: "hover over", make: (t, l) => `When I hover over ${t}${l}` },
	{ label: "should see", allowsAny: true, make: (t, l) => `Then I should see ${t}${l}` },
	{ label: "should not see", allowsAny: true, make: (t, l) => `Then I should not see ${t}${l}` },
	{ label: "expect that … is (state)", value: "state", make: (t, l, v) => `Then I expect that ${t}${l} is "${v}"` },
	{ label: "the value of … is", value: true, make: (t, l, v) => `Then the value of ${t}${l} is "${v}"` }
];
// Kinds (<kind>: button, row ...), the common ones first; steps.json before 0.3.0 called them "words"
const CATALOG_KINDS = catalog.kinds ?? catalog.words;
const COMMON = ["button", "row", "input", "select", "text", "title", "tab", "link", "checkbox", "dialog", "searchfield"];
const KINDS = [...COMMON, ...Object.keys(CATALOG_KINDS).filter((w) => !COMMON.includes(w)).sort()];

/** The step reference, from ui5-playwright-gherkin's catalog. Examples insert themselves. */
function reference() {
	const code = (list) => list.map((x) => `<code>${esc(x)}</code>`).join(" ");
	const example = (line) => `<button type="button" class="pg-example" data-example="${esc(line)}" title="Add at the cursor">${esc(line)}</button>`;
	return `<h3>Rules</h3><ul>${catalog.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>
<h3>Verbs</h3><dl>${catalog.verbs.map((v) => `<dt><code>${esc(v.step)}</code></dt><dd>${esc(v.does)}. ${example(v.example)}</dd>`).join("")}</dl>
<h3>Targets</h3><p>${code(catalog.targets)}</p>
<h3>Locations</h3><p>${code(catalog.locations)}</p>
<h3>More steps</h3><dl>${catalog.fixed.map((f) => `<dt><code>${esc(f.step)}</code></dt>${f.does ? `<dd>${esc(f.does)}</dd>` : ""}`).join("")}</dl>
<h3>Areas</h3><p>${code(catalog.areas)}</p>
<h3>States</h3><p>${code(catalog.states)}</p>
<h3>Kinds</h3><p>${code(Object.keys(CATALOG_KINDS))}</p>`;
}

/**
 * Renders the sandbox into `element` (its content is replaced) and loads the app.
 * @param {HTMLElement} element
 * @param {object} options
 * @param {string} options.base  where the app and the feature are, relative to the page
 * @param {string} options.app  the app's page, relative to base; must be same-origin
 * @param {string} options.feature  the sample feature file, relative to base
 * @param {Record<string, string>} [options.sites]  names for `Given I open the site "…"`, as ui5Sites in Playwright
 * @returns {Promise<{ run: () => Promise<object>, stop: () => void }>}
 */
export async function mount(element, { base, app, feature, sites = {} }) {
	adoptStyles(element.getRootNode());
	const baseUrl = new URL(base, location.href);
	const appUrl = new URL(app, baseUrl).href;
	const sample = await (await fetch(new URL(feature, baseUrl))).text();

	element.innerHTML = `<div class="sbx">
<section class="sbx-browser" aria-label="${TEXT.appUnderTest}">
  <div class="sbx-chrome"><span class="sbx-dots"><i></i><i></i><i></i></span><span class="sbx-addr"></span><span class="sbx-now" hidden></span></div>
  <div class="sbx-viewport"><iframe title="${TEXT.appUnderTest}"></iframe><div class="sbx-box" hidden><span></span></div><span class="sbx-checks-opener" id="sbx-checks-opener"></span></div>
</section>
<section class="sbx-panel">
  <div class="sbx-bar">
    <ui5-segmented-button accessible-name="${TEXT.speed}">
      <ui5-segmented-button-item data-ms="0">${TEXT.fast}</ui5-segmented-button-item>
      <ui5-segmented-button-item data-ms="350" selected>${TEXT.normal}</ui5-segmented-button-item>
      <ui5-segmented-button-item data-ms="900">${TEXT.slow}</ui5-segmented-button-item>
    </ui5-segmented-button>
    <span class="sbx-spacer"></span>
    <ui5-button class="sbx-stop" icon="stop" disabled>${TEXT.stop}</ui5-button>
    <ui5-button class="sbx-run" design="Emphasized" icon="media-play" disabled>${TEXT.run}</ui5-button>
  </div>
  <ui5-message-strip class="sbx-recording" design="Information" hide-close-button hidden>${TEXT.recording}</ui5-message-strip>
  <ui5-tabcontainer class="sbx-tabs" content-background-design="Transparent" header-background-design="Transparent">
    <ui5-tab text="${TEXT.steps}" data-tab="help">
      <p class="sbx-hint">${esc(TEXT.stepsHint)}</p>
      <div class="pg-reference">${reference()}</div>
    </ui5-tab>
    <ui5-tab text="${TEXT.feature}" data-tab="feature" selected>
      <div class="sbx-doc">
        <ui5-segmented-button class="sbx-which" accessible-name="${TEXT.showWhich}">
          <ui5-segmented-button-item data-doc="example" selected>${TEXT.showExample}</ui5-segmented-button-item>
          <ui5-segmented-button-item data-doc="recording">${TEXT.showRecording}</ui5-segmented-button-item>
        </ui5-segmented-button>
        <span class="sbx-spacer"></span>
        <ui5-button class="sbx-record" icon="record" disabled>${TEXT.record}</ui5-button>
        <ui5-button class="sbx-restore" design="Transparent" icon="reset">${TEXT.restore}</ui5-button>
      </div>
      <ui5-textarea class="sbx-code" rows="12" accessible-name="${TEXT.featureLabel}" accessible-description="${esc(TEXT.featureHint)}"></ui5-textarea>
      <ui5-message-strip class="sbx-perr" design="Negative" hide-close-button hidden></ui5-message-strip>
      <p class="sbx-hint">${esc(TEXT.featureHint)}</p>
      <fieldset class="pg-builder">
        <legend>${TEXT.builder}</legend>
        <div class="pg-field"><ui5-label for="pg-verb" show-colon>${TEXT.builderVerb}</ui5-label><ui5-select id="pg-verb" class="pg-verb">${BUILDER_VERBS.map((v, i) => `<ui5-option value="${i}">${esc(v.label)}</ui5-option>`).join("")}</ui5-select></div>
        <div class="pg-field pg-value-field" hidden><ui5-label for="pg-value" show-colon>${TEXT.builderValue}</ui5-label><ui5-input id="pg-value" class="pg-value" show-suggestions></ui5-input></div>
        <div class="pg-field"><ui5-label for="pg-kind" show-colon>${TEXT.builderKind}</ui5-label><ui5-select id="pg-kind" class="pg-kind"><ui5-option value="">${TEXT.anyKind}</ui5-option>${KINDS.map((k) => `<ui5-option value="${esc(k)}"${k === "button" ? " selected" : ""}>${esc(k)}</ui5-option>`).join("")}</ui5-select></div>
        <div class="pg-field"><ui5-label for="pg-text" show-colon>${TEXT.builderText}</ui5-label><ui5-input id="pg-text" class="pg-text" show-suggestions></ui5-input></div>
        <div class="pg-field"><ui5-label for="pg-where" show-colon>${TEXT.builderWhere}</ui5-label><ui5-select id="pg-where" class="pg-where"><ui5-option value="">${TEXT.anywhere}</ui5-option>${catalog.areas.map((a) => `<ui5-option value="area:${esc(a)}">at the "${esc(a)}"</ui5-option>`).join("")}<ui5-option value="row">${TEXT.inRow}</ui5-option></ui5-select></div>
        <div class="pg-field pg-row-field" hidden><ui5-label for="pg-row" show-colon>${TEXT.builderRow}</ui5-label><ui5-input id="pg-row" class="pg-row" show-suggestions></ui5-input></div>
        <div class="pg-out"><code class="pg-preview"></code><ui5-button class="pg-add" icon="add">${TEXT.builderAdd}</ui5-button></div>
      </fieldset>
    </ui5-tab>
    <ui5-tab text="${TEXT.results}" data-tab="results">
      <ui5-message-strip class="sbx-summary" hide-close-button hidden></ui5-message-strip>
      <ui5-list class="sbx-results" no-data-text="${TEXT.noRun}"></ui5-list>
    </ui5-tab>
  </ui5-tabcontainer>
</section>
<ui5-toast class="sbx-toast"></ui5-toast>
<ui5-menu class="sbx-checks" opener="sbx-checks-opener"></ui5-menu>
</div>`;

	const $ = (selector) => element.querySelector(selector);
	const frame = $("iframe");
	const box = $(".sbx-box");
	const addr = $(".sbx-addr");
	const now = $(".sbx-now");
	const code = $(".sbx-code");
	const runButton = $(".sbx-run");
	const stopButton = $(".sbx-stop");
	const tabs = Object.fromEntries([...element.querySelectorAll("ui5-tab")].map((t) => [t.dataset.tab, t]));
	let delay = 350;
	let controller = null;

	// Two features: the example, and what the user recorded. The editor shows one; Run runs it.
	const docs = { example: sample, recording: "" };
	let shown = "example";
	const restoreButton = $(".sbx-restore");
	const show = (name) => {
		docs[shown] = code.value;
		shown = name;
		setCode(docs[name]);
		code.placeholder = name === "recording" ? TEXT.recordingEmpty : "";
		restoreButton.textContent = name === "recording" ? TEXT.clearRecording : TEXT.restore;
		for (const item of $(".sbx-which").querySelectorAll("ui5-segmented-button-item")) item.selected = item.dataset.doc === name;
		$(".sbx-perr").hidden = true;
	};
	code.value = sample; // fitted when the size observer below starts
	// The editor grows with its text, wrapped lines included (UI5's own growing counts only line
	// breaks): its height is the text's, at least 12 rows. So the page has the only scrollbar.
	const fitEditor = () => {
		const area = code.shadowRoot?.querySelector("textarea");
		if (!area) return;
		code.style.height = ""; // back to 12 rows, then as tall as the text
		if (area.scrollHeight > area.clientHeight) code.style.height = `${area.scrollHeight + code.offsetHeight - area.clientHeight}px`;
	};
	function setCode(value) {
		code.value = value;
		requestAnimationFrame(fitEditor); // after the component has the new text
	}
	code.addEventListener("input", fitEditor);
	let editorWidth = 0;
	new ResizeObserver(([entry]) => {
		if (Math.round(entry.contentRect.width) === editorWidth) return; // only a new width wraps differently
		editorWidth = Math.round(entry.contentRect.width);
		fitEditor();
	}).observe(code);
	const tab = (name) => { for (const [key, t] of Object.entries(tabs)) t.selected = key === name; };
	$("ui5-segmented-button").addEventListener("selection-change", (e) => { delay = Number(e.detail.selectedItems[0]?.dataset.ms ?? 350); });
	$(".sbx-which").addEventListener("selection-change", (e) => {
		const name = e.detail.selectedItems[0]?.dataset.doc;
		if (name && name !== shown) show(name);
	});
	restoreButton.addEventListener("click", () => {
		setCode(shown === "recording" ? "" : sample);
		$(".sbx-perr").hidden = true;
	});
	stopButton.addEventListener("click", () => controller?.abort(new Error("Stopped")));
	runButton.addEventListener("click", () => run());
	code.addEventListener("keydown", (e) => {
		if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			run();
		}
	});

	// The box over the app: where the step acts (accent colour), green when a check passed. It fades
	// shortly after the step, so it never stays over the app (after a run, a recorded click, a hover).
	let fade = 0;
	const hideBox = () => {
		clearTimeout(fade);
		box.classList.remove("sbx-fading");
		box.hidden = true;
	};
	const highlight = ({ element: target, label, passed }) => {
		if (!delay || !target.isConnected) return;
		clearTimeout(fade);
		box.classList.remove("sbx-fading");
		fade = setTimeout(() => {
			box.classList.add("sbx-fading");
			fade = setTimeout(hideBox, 400);
		}, Math.max(delay, 300) + 600);
		const r = target.getBoundingClientRect();
		Object.assign(box.style, {
			left: `${frame.offsetLeft + r.left - 4}px`, top: `${frame.offsetTop + r.top - 4}px`,
			width: `${r.width + 8}px`, height: `${r.height + 8}px`
		});
		box.dataset.passed = passed ? "yes" : "no";
		box.firstChild.textContent = label;
		box.hidden = false;
		placeLabel();
	};
	// The box's label stays inside the app: moved left at the right edge, below it at the top.
	const placeLabel = () => {
		const label = box.firstChild;
		const width = box.parentElement.clientWidth;
		label.style.maxWidth = `${width - 8}px`;
		label.style.left = `${Math.max(-box.offsetLeft + 4, Math.min(-2, width - box.offsetLeft - label.offsetWidth - 4))}px`;
		const below = box.offsetTop < label.offsetHeight + 4;
		label.style.bottom = below ? "auto" : "";
		label.style.top = below ? "calc(100% + 2px)" : "";
	};
	frame.addEventListener("load", () => {
		hideBox();
		// a new page in the app (a link, a reload): keep recording there
		if (rec && frame.contentDocument && frame.contentDocument !== rec.doc) {
			rec.off();
			rec.doc = frame.contentDocument;
			rec.off = attach(rec.doc);
		}
		frame.contentWindow?.addEventListener("scroll", hideBox, { passive: true });
	});
	const newPage = (signal) => createPage({
		frame, baseURL: appUrl, timeout: 10_000, signal,
		delay: () => delay,
		onAction: highlight,
		onNavigate: (address) => { addr.textContent = new URL(address, location.href).pathname; }
	});
	// each scenario's world: the driver's page and a Ui5Page on it, as the ui5 fixture is in Playwright
	const world = ({ page }) => ({ page, ui5: new Ui5Page(page, { sites, deviceSizes: DEVICE_SIZES }) });

	// ---------- recording: what the user does in the app becomes steps ----------
	//
	// Clicks are held back for a moment: the element is named first (ui5-playwright-gherkin/record),
	// while the page still looks the way the user saw it, then the click is done by the same driver
	// the runs use, so the recording replays. Typing stays native; a changed field becomes a write
	// step before the next click, key or check. Right-click offers checks.

	const recordButton = $(".sbx-record");
	const recordStatus = $(".sbx-recording");
	const checks = $(".sbx-checks");
	const checksOpener = $(".sbx-checks-opener");
	const TARGET = "data-ui5g-target";
	const EDITABLE = "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([readonly]), textarea, [contenteditable=true]";
	const HOVERABLE = "button, a[href], input, textarea, [role=button], [role=link], [role=tab], [role=checkbox], [role=radio], " +
		"[role=switch], [role=combobox], [role=option], [role=menuitem], [role=row], [role=listitem], [role=gridcell], [role=heading]";
	let rec = null; // { page, ui5, doc, interactions, queue, before, values, off, busy }
	let previews = new WeakMap(); // control -> the step it would record, while the page is unchanged

	const toast = (text) => { const t = $(".sbx-toast"); t.textContent = text; t.open = true; };
	const render = () => {
		const lines = toSteps(rec.interactions).map((line) => `    ${line}`);
		setCode(`${rec.before}\n  Scenario: ${rec.scenarioName}\n${lines.join("\n")}${lines.length ? "\n" : ""}`);
		previews = new WeakMap(); // the page changed: names may too
	};
	// While a click is named and done, the recorder is busy: shown on the playground
	// (data-recorder="busy", a progress cursor), so the user waits before typing on.
	let pending = 0;
	const enqueue = (work) => {
		pending++;
		element.dataset.recorder = "busy";
		rec.queue = rec.queue.then(async () => {
			if (!rec) return;
			rec.busy = true;
			try {
				await work();
			} catch (error) {
				toast(error.message);
			} finally {
				if (rec) rec.busy = false;
				if (--pending === 0) element.dataset.recorder = "idle";
			}
		});
	};
	/** A locator for exactly this element, through the driver the runs use. */
	const locatorFor = (el) => {
		for (const marked of rec.doc.querySelectorAll(`[${TARGET}]`)) marked.removeAttribute(TARGET);
		el.setAttribute(TARGET, "");
		return rec.page.locator(`[${TARGET}]`);
	};
	const name = async (el, options) => {
		try {
			return await describeElement(rec.ui5, locatorFor(el), options);
		} catch {
			return null;
		}
	};
	/**
	 * The fields the user typed into, in order: each new value becomes a write step. Not just the
	 * focused field: a click into the next field moves the focus before the recorder looks.
	 */
	const flushTyping = async () => {
		const typed = [...rec.typed];
		rec.typed.clear();
		for (const el of typed) {
			if (!el.isConnected || el.value === rec.values.get(el)) continue;
			rec.values.set(el, el.value);
			const field = await name(el, { input: true });
			if (field) {
				rec.interactions.push({ kind: "write", field: field.text, value: el.value });
				render();
			}
		}
	};

	const onPress = async (el) => {
		await flushTyping();
		const seen = await name(el);
		const role = seen?.facts.role ?? (el.closest("[role]")?.getAttribute("role") ?? "");
		const option = el.closest("[role=option]");
		if (seen || option) {
			const field = role === "combobox" ? (await name(el, { input: true }))?.text : undefined;
			const text = option ? option.innerText.replace(/\s+/g, " ").trim() : seen.facts.names[0];
			rec.interactions.push({ kind: "press", target: seen?.text ?? `the option "${text}"`, role: option ? "option" : role, field, text });
			render();
		} else {
			toast(TEXT.cannotName);
		}
		// For 1.5 s after a touch the app saw itself (a tap into a field), UI5 (jQuery Mobile) ignores
		// mouse events, which the recorder's click consists of: wait until that has passed.
		const sinceTouch = Date.now() - rec.appTouched;
		if (sinceTouch < 1600) await new Promise((resolve) => setTimeout(resolve, 1600 - sinceTouch));
		// the control, as the step will press it (not an icon or text inside it)
		await rec.ui5.press(locatorFor(el.closest(HOVERABLE) ?? el));
	};

	/** The step a click on (or typing into) this control would record, or null. */
	const previewOf = async (control) => {
		if (control.matches(EDITABLE)) {
			const field = await name(control, { input: true });
			return field && `I write … into ${field.text}`;
		}
		const seen = await name(control);
		if (seen?.facts.role === "combobox") {
			const field = await name(control, { input: true });
			if (field) return `I select … in ${field.text}`;
		}
		return seen && `I press ${seen.text}`;
	};

	const onCheck = async (el, x, y) => {
		await flushTyping();
		const seen = await name(el);
		// in or at a table (a row, its title "Products (2)"): how many rows it says it has
		const count = await countCheck(rec.ui5, locatorFor(el)).catch(() => null);
		if (!seen && !count) {
			toast(TEXT.cannotName);
			return;
		}
		const control = el.closest("[role], input, textarea, button") ?? el;
		const states = [
			control.getAttribute("aria-checked") === "true" && "checked",
			control.getAttribute("aria-selected") === "true" && "selected",
			(control.disabled || control.getAttribute("aria-disabled") === "true") && "disabled",
			control.getAttribute("aria-invalid") === "true" && "Error",
			control.getAttribute("aria-expanded") === "true" && "expanded"
		].filter(Boolean);
		const steps = seen ? [`Then I should see ${seen.text}`] : [];
		const input = el.matches(EDITABLE) ? el : null;
		if (input) {
			const field = await name(input, { input: true });
			if (field) steps.push(`Then the value of ${field.text} is "${input.value.replace(/["\\]/g, "\\$&")}"`);
		}
		if (seen) steps.push(...states.map((state) => `Then I expect that ${seen.text} is "${state}"`));
		if (count) steps.push(count);
		checks.replaceChildren(...steps.map((step) => {
			const item = document.createElement("ui5-menu-item");
			item.text = step.replace(/^Then /, "");
			item.dataset.step = step;
			return item;
		}));
		Object.assign(checksOpener.style, { left: `${frame.offsetLeft + x}px`, top: `${frame.offsetTop + y}px` });
		checks.open = true;
	};
	checks.addEventListener("item-click", (e) => {
		if (!rec) return;
		rec.interactions.push({ kind: "check", step: e.detail.item.dataset.step });
		render();
	});

	const attach = (doc) => {
		// the user's own input only (trusted); the replayed clicks are synthetic and pass through
		const live = (e) => rec && e.isTrusted;
		let touched = 0; // when a touch was last taken as a tap or a long press
		const hold = (e) => {
			if (!live(e) || e.target.closest?.(EDITABLE)) return; // typing stays native
			e.preventDefault();
			e.stopImmediatePropagation();
			// in order, even when clicked quickly; a click after a tap is the same press again
			if (e.type === "click" && Date.now() - touched > 1000) enqueue(() => onPress(e.target));
		};
		const types = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"];
		// Touch: a tap is taken at touchend, and cancelling touchend keeps the browser from clicking.
		// touchstart is hidden from the app but not cancelled: cancelling it would block scrolling. Moving the finger is scrolling; pressing and holding offers checks, like a
		// right-click, which phones do not have.
		let touch = null;
		const onTouchStart = (e) => {
			touch = null;
			if (live(e) && e.target.closest?.(EDITABLE)) rec.appTouched = Date.now();
			if (!live(e) || e.target.closest?.(EDITABLE)) return;
			// the app does not see the touch (a half tap would leave UI5 waiting for its end); not
			// cancelled, so the page still scrolls
			e.stopImmediatePropagation();
			if (e.touches.length !== 1) return;
			const { clientX: x, clientY: y } = e.touches[0];
			const current = { x, y, target: e.target, long: false };
			current.timer = setTimeout(() => {
				current.long = true;
				touched = Date.now();
				enqueue(() => onCheck(current.target, x, y));
			}, 600);
			touch = current;
		};
		const onTouchMove = (e) => {
			if (!live(e) || e.target.closest?.(EDITABLE)) return;
			e.stopImmediatePropagation();
			const t = e.touches[0];
			if (touch && t && Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > 10) {
				clearTimeout(touch.timer);
				touch = null;
			}
		};
		const onTouchEnd = (e) => {
			const current = touch;
			touch = null;
			if (live(e) && e.target.closest?.(EDITABLE)) rec.appTouched = Date.now(); // native: the app sees it
			if (!live(e) || e.target.closest?.(EDITABLE)) return;
			e.stopImmediatePropagation();
			if (!current) return;
			clearTimeout(current.timer);
			e.preventDefault(); // no click from the browser: the recorder does it
			e.stopImmediatePropagation();
			touched = Date.now();
			if (!current.long) enqueue(() => onPress(current.target));
		};
		const onTouchCancel = () => {
			if (touch) clearTimeout(touch.timer);
			touch = null;
		};
		// pressing and holding should not select text or open the browser's own menu
		const style = doc.documentElement.style;
		const before = { userSelect: style.webkitUserSelect, callout: style.webkitTouchCallout };
		style.webkitUserSelect = "none";
		style.webkitTouchCallout = "none";
		const onFocus = (e) => { if (live(e) && e.target.matches?.(EDITABLE) && !rec.values.has(e.target)) rec.values.set(e.target, e.target.value); };
		const onInput = (e) => { if (live(e) && e.target.matches?.(EDITABLE)) rec.typed.add(e.target); };
		const onChange = (e) => { if (live(e) && e.target.matches?.(EDITABLE)) enqueue(flushTyping); };
		const onKey = (e) => {
			if (!live(e) || checks.open || !["Enter", "Escape"].includes(e.key)) return; // not: closing the check menu
			enqueue(async () => {
				await flushTyping();
				rec.interactions.push({ kind: "key", key: e.key });
				render();
			});
		};
		const onMenu = (e) => {
			if (!rec) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			if (Date.now() - touched < 1000) return; // Android's long-press menu: the hold already offered checks
			enqueue(() => onCheck(e.target, e.clientX, e.clientY));
		};
		// Hovering shows the step a click would record, named like the click will be (when the
		// recorder is idle: naming takes a moment, and clicks go first).
		let hovered = null;
		let hoverTimer = 0;
		const label = (text) => {
			box.dataset.passed = text ? "yes" : "unnamed";
			box.firstChild.textContent = text ?? TEXT.cannotNameHover;
			placeLabel();
		};
		const onHover = (e) => {
			const control = e.target.closest?.(HOVERABLE);
			if (!rec || rec.busy || !control || control === hovered) return;
			// a tap's mouseover is no hover (and naming the field just tapped would take its focus)
			if (Date.now() - Math.max(touched, rec.appTouched) < 1000 || touch) return;
			hovered = control;
			const r = control.getBoundingClientRect();
			Object.assign(box.style, { left: `${frame.offsetLeft + r.left - 4}px`, top: `${frame.offsetTop + r.top - 4}px`,
				width: `${r.width + 8}px`, height: `${r.height + 8}px` });
			box.hidden = false;
			if (previews.has(control)) {
				label(previews.get(control));
				return;
			}
			clearTimeout(fade); // a hover box stays while hovered
			box.classList.remove("sbx-fading");
			box.dataset.passed = "yes";
			box.firstChild.textContent = "…";
			placeLabel();
			clearTimeout(hoverTimer);
			hoverTimer = setTimeout(() => {
				if (!rec || pending || hovered !== control) return;
				rec.queue = rec.queue.then(async () => {
					if (!rec || hovered !== control) return;
					const text = await previewOf(control);
					previews.set(control, text);
					if (hovered === control && !rec.busy) label(text);
				});
			}, 150);
		};
		for (const type of types) doc.addEventListener(type, hold, true);
		// on the window: it sees a touch before the app's own listeners on the document do (UI5's are
		// registered first), so a hidden touch is hidden from all of them
		const win = doc.defaultView;
		win.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
		win.addEventListener("touchmove", onTouchMove, { capture: true, passive: true });
		win.addEventListener("touchend", onTouchEnd, { capture: true, passive: false });
		win.addEventListener("touchcancel", onTouchCancel, true);
		doc.addEventListener("focusin", onFocus, true);
		doc.addEventListener("input", onInput, true);
		doc.addEventListener("change", onChange, true);
		doc.addEventListener("keydown", onKey, true);
		doc.addEventListener("contextmenu", onMenu, true);
		doc.addEventListener("mouseover", onHover, true);
		// the mouse leaves the app: no box stays behind
		const onLeave = (e) => {
			if (e.relatedTarget) return;
			hovered = null;
			hideBox();
		};
		doc.addEventListener("mouseout", onLeave, true);
		return () => {
			for (const type of types) doc.removeEventListener(type, hold, true);
			onTouchCancel();
			win.removeEventListener("touchstart", onTouchStart, true);
			win.removeEventListener("touchmove", onTouchMove, true);
			win.removeEventListener("touchend", onTouchEnd, true);
			win.removeEventListener("touchcancel", onTouchCancel, true);
			style.webkitUserSelect = before.userSelect;
			style.webkitTouchCallout = before.callout;
			doc.removeEventListener("focusin", onFocus, true);
			doc.removeEventListener("input", onInput, true);
			doc.removeEventListener("change", onChange, true);
			doc.removeEventListener("keydown", onKey, true);
			doc.removeEventListener("contextmenu", onMenu, true);
			doc.removeEventListener("mouseover", onHover, true);
			doc.removeEventListener("mouseout", onLeave, true);
		};
	};

	const startRecording = async () => {
		const page = newPage();
		await page.goto(appUrl); // a fresh start, like a scenario's first step
		// into "My recording", a feature of its own: testers see what they record, and it runs alone
		show("recording");
		const existing = code.value.trim();
		const before = `${existing || `Feature: ${TEXT.recordingFeature}`}\n`;
		const site = Object.entries(sites).find(([, url]) => new URL(url, baseUrl).href === appUrl)?.[0] ?? app;
		const opensInBackground = /Background:[^]*?Given I open the site/.test(before);
		const count = (before.match(/^\s*Scenario:/gm) ?? []).length;
		const scenarioName = count ? `${TEXT.recorded} ${count + 1}` : TEXT.recorded;
		rec = { page, ui5: world({ page }).ui5, doc: frame.contentDocument, interactions: [], queue: Promise.resolve(),
			before, scenarioName, values: new Map(), typed: new Set(), touched: 0, appTouched: 0, busy: false };
		if (!opensInBackground) rec.interactions.push({ kind: "open", site });
		rec.off = attach(rec.doc);
		render();
		tab("feature");
		recordButton.textContent = TEXT.stopRecording;
		recordButton.icon = "stop";
		recordStatus.hidden = false;
		runButton.disabled = true;
	};
	const stopRecording = async () => {
		const current = rec;
		await current.queue;
		await flushTyping().catch(() => {}); // a field still being typed into
		current.off();
		rec = null;
		hideBox();
		recordButton.textContent = TEXT.record;
		recordButton.icon = "record";
		recordStatus.hidden = true;
		runButton.disabled = false;
	};
	recordButton.addEventListener("click", () => (rec ? stopRecording() : startRecording()));

	// ---------- adding steps: the builder and the examples in the reference ----------

	const textarea = () => code.shadowRoot?.querySelector("textarea");
	/** Inserts a step line after the cursor's line, as "And" when it continues the same keyword. */
	const insertStep = (line) => {
		const value = code.value;
		const area = textarea();
		const caret = area ? area.selectionEnd : value.length;
		const lineEnd = value.indexOf("\n", caret) === -1 ? value.length : value.indexOf("\n", caret);
		const before = value.slice(0, lineEnd).split("\n");
		const stepLines = before.filter((l) => /^\s*(Given|When|Then|And|But)\b/.test(l));
		const previous = before.slice().reverse().find((l) => l.trim());
		const indent = (stepLines.at(-1) ?? previous ?? "").match(/^\s*/)[0] + (stepLines.length || !/^\s*(Scenario|Background|Rule|Example)/.test(previous ?? "") ? "" : "  ");
		const lastKeyword = stepLines.map((l) => l.trim().split(/\s/)[0]).filter((k) => !["And", "But"].includes(k)).at(-1);
		const [keyword, ...rest] = line.split(" ");
		const text = `${indent || "    "}${keyword === lastKeyword ? "And" : keyword} ${rest.join(" ")}`;
		setCode(`${value.slice(0, lineEnd)}\n${text}${value.slice(lineEnd)}`);
		const end = lineEnd + 1 + text.length;
		requestAnimationFrame(() => { textarea()?.focus(); textarea()?.setSelectionRange(end, end); });
		tab("feature");
	};
	element.querySelector(".pg-reference").addEventListener("click", (e) => {
		const example = e.target.closest("[data-example]");
		if (example) insertStep(example.dataset.example);
	});

	// What the app shows now, as suggestions: names of buttons, fields, rows, titles
	const appNames = (kind) => {
		const doc = frame.contentDocument;
		if (!doc) return [];
		const visible = (el) => el.getClientRects().length > 0;
		const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").replace(/\s+/g, " ").trim();
		const all = (selector, pick = name) => [...doc.querySelectorAll(selector)].filter(visible).map(pick);
		const rows = () => all("[role=row], tr", (row) => [...row.querySelectorAll("[role=gridcell], td")].map(name).find(Boolean) ?? "");
		const fields = () => [...all("label"), ...all("input[placeholder]", (el) => el.placeholder)];
		const by = {
			button: () => all("button, [role=button]"), link: () => all("a[href], [role=link]"), tab: () => all("[role=tab]"),
			row: rows, item: rows, title: () => all("[role=heading], h1, h2, h3"), heading: () => all("[role=heading], h1, h2, h3"),
			input: fields, field: fields, select: fields, combobox: fields, searchfield: fields, checkbox: () => all("[role=checkbox]")
		};
		const names = (by[kind] ?? (() => [...by.button(), ...fields(), ...by.title(), ...rows()]))();
		return [...new Set(names.filter((n) => n && n.length < 60))].slice(0, 40);
	};
	const suggest = (input, values) => {
		const typed = input.value.toLowerCase();
		input.replaceChildren(...values.filter((v) => v.toLowerCase().includes(typed)).slice(0, 12)
			.map((v) => Object.assign(document.createElement("ui5-suggestion-item"), { text: v })));
	};

	const verbSelect = $(".pg-verb");
	const valueInput = $(".pg-value");
	const kindSelect = $(".pg-kind");
	const textInput = $(".pg-text");
	const whereSelect = $(".pg-where");
	const rowInput = $(".pg-row");
	const preview = $(".pg-preview");
	const addButton = $(".pg-add");
	const sentence = () => {
		const verb = BUILDER_VERBS[Number(verbSelect.selectedOption?.value ?? 0)];
		const kind = kindSelect.selectedOption?.value ?? "";
		const text = textInput.value.trim();
		const where = whereSelect.selectedOption?.value ?? "";
		let target;
		if (!text && verb.allowsAny && kind) target = `${/^[aeiou]/.test(kind) ? "an" : "a"} ${kind}`;
		else if (!text) return { problem: TEXT.needText };
		else target = kind ? `the ${kind} "${text}"` : `"${text}"`;
		const location = where.startsWith("area:") ? ` at the "${where.slice(5)}"` : where === "row" && rowInput.value.trim() ? ` in the row "${rowInput.value.trim()}"` : "";
		const value = valueInput.value.trim();
		if (verb.value && !value) return { problem: TEXT.needValue };
		return { line: verb.make(target, location, value) };
	};
	const update = () => {
		const verb = BUILDER_VERBS[Number(verbSelect.selectedOption?.value ?? 0)];
		$(".pg-value-field").hidden = !verb.value;
		$(".pg-row-field").hidden = whereSelect.selectedOption?.value !== "row";
		const { line, problem } = sentence();
		preview.textContent = line ?? problem;
		preview.classList.toggle("pg-problem", !line);
		addButton.disabled = !line;
	};
	for (const el of [verbSelect, kindSelect, whereSelect]) el.addEventListener("change", update);
	for (const el of [valueInput, textInput, rowInput]) el.addEventListener("input", update);
	textInput.addEventListener("input", () => suggest(textInput, appNames(kindSelect.selectedOption?.value ?? "")));
	textInput.addEventListener("focusin", () => suggest(textInput, appNames(kindSelect.selectedOption?.value ?? "")));
	rowInput.addEventListener("input", () => suggest(rowInput, appNames("row")));
	rowInput.addEventListener("focusin", () => suggest(rowInput, appNames("row")));
	valueInput.addEventListener("input", () => {
		const verb = BUILDER_VERBS[Number(verbSelect.selectedOption?.value ?? 0)];
		suggest(valueInput, verb.value === "state" ? catalog.states.filter((s) => !s.startsWith("<")) : []);
	});
	for (const el of [valueInput, textInput, rowInput]) el.addEventListener("change", update);
	addButton.addEventListener("click", () => {
		const { line } = sentence();
		if (line) insertStep(line);
	});
	update();

	// Results
	const results = $(".sbx-results");
	const summary = $(".sbx-summary");
	const paint = (li, status, result = {}) => {
		const [icon, design] = STATUS[status];
		li.dataset.status = status;
		li.innerHTML = `<div class="sbx-row"><ui5-icon name="${icon}" design="${design}" accessible-name="${status}" show-tooltip></ui5-icon>
<div class="sbx-step"><span>${li.dataset.html}</span>
${result.error ? `<pre class="sbx-error">${esc(result.error.message)}</pre>` : ""}
${result.snippet ? `<pre class="sbx-snippet">${esc(result.snippet)}</pre><ui5-button class="sbx-copy" design="Transparent" icon="copy">${TEXT.copy}</ui5-button>` : ""}
</div><span class="sbx-ms">${result.duration != null && status !== "skipped" ? `${Math.round(result.duration)} ms` : ""}</span></div>`;
		li.querySelector(".sbx-copy")?.addEventListener("click", async () => {
			const toast = $(".sbx-toast");
			try {
				await navigator.clipboard.writeText(result.snippet);
				toast.textContent = TEXT.copied;
			} catch {
				toast.textContent = TEXT.copyBlocked;
			}
			toast.open = true;
		});
	};
	const showParseErrors = (errors) => {
		const perr = $(".sbx-perr");
		perr.textContent = errors.map((e) => `Line ${e.line}, column ${e.column}: ${e.message}`).join("\n");
		perr.hidden = false;
		tab("feature");
	};

	// Scrolling along a run: it starts with the app at the top (below a sticky page header, the
	// sandbox's scroll-margin-top), then the page glides so the running step stays at about the
	// same height on screen, never above that start. Wide screens only; stacked, the app stays put.
	const sbx = $(".sbx");
	const topOfApp = () => sbx.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(sbx).scrollMarginTop || "0");
	// One gentle animation that each new step only retargets: a part of the way per frame, at most
	// 48px. Scrolling by the user (wheel, touch, keys) lets go; "reduce motion" jumps instead.
	let target = 0;
	let gliding = 0;
	const towards = () => {
		const end = Math.min(target, document.documentElement.scrollHeight - innerHeight); // as far as the page goes
		const rest = end - scrollY;
		const from = scrollY;
		if (Math.abs(rest) >= 1) scrollTo(0, scrollY + Math.sign(rest) * Math.min(48, Math.max(1, Math.abs(rest) * 0.12)));
		gliding = Math.abs(rest) >= 1 && scrollY !== from ? requestAnimationFrame(towards) : 0; // there, or stuck
	};
	const letGo = () => {
		cancelAnimationFrame(gliding);
		gliding = 0;
	};
	for (const type of ["wheel", "touchstart", "keydown"]) addEventListener(type, letGo, { passive: true });
	const glide = (y) => {
		target = Math.max(0, Math.round(y));
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) scrollTo(0, target);
		else if (!gliding) gliding = requestAnimationFrame(towards);
	};
	// The app floats only down to the sandbox's bottom edge: past the point where it meets it, its
	// top would be cut off. So the page goes no further; the last steps sit lower on the screen.
	const appBox = $(".sbx-browser");
	const lastWholeApp = () => sbx.getBoundingClientRect().bottom + scrollY - parseFloat(getComputedStyle(sbx).scrollMarginTop || "0") - appBox.offsetHeight;
	const follow = (li) => {
		if (!matchMedia("(min-width: 60rem)").matches) return;
		const wanted = li.getBoundingClientRect().top + scrollY - innerHeight * 0.55;
		glide(Math.max(topOfApp(), Math.min(wanted, lastWholeApp())));
	};

	async function run() {
		if (controller || runButton.disabled || rec) return;
		glide(topOfApp());
		const registry = createRegistry();
		defineSteps(registry.group("ui5-playwright-gherkin"));
		controller = new AbortController();
		const { signal } = controller;
		runButton.disabled = true;
		stopButton.disabled = false;
		$(".sbx-perr").hidden = true;
		summary.hidden = true;
		tabs.results.text = TEXT.results;
		const rows = new Map(); // step id -> li

		const execution = runFeatures([{ uri: "sandbox.feature", source: code.value }], {
			registry,
			signal,
			createWorld: () => world({ page: newPage(signal) }),
			snippet: (info) => formatSnippet(info, { world: "{ page }", body: SNIPPET_BODY })
		});
		execution.on("run-started", ({ scenarios, errors, definitionErrors }) => {
			if (errors.length) {
				showParseErrors(errors);
				return;
			}
			results.replaceChildren(...scenarios.map((s) => {
				const group = document.createElement("ui5-li-group");
				group.headerText = `${(s.name || TEXT.untitled) + (s.example ? ` (${Object.values(s.example.values).join(", ")})` : "")} · line ${s.example?.line ?? s.line}`;
				for (const step of s.steps) {
					const li = document.createElement("ui5-li-custom");
					li.dataset.html = stepHtml(step);
					li.accessibleName = `${step.keyword.trim()} ${step.text}`;
					paint(li, "queued");
					rows.set(step.id, li);
					group.append(li);
				}
				return group;
			}));
			if (definitionErrors.length) {
				summary.design = "Negative";
				summary.textContent = definitionErrors.map((d) => `${d.keyword ?? "Step"}('${d.pattern}'): ${d.message}`).join("\n");
				summary.hidden = false;
			}
			tab("results");
		});
		execution.on("step-started", ({ step }) => {
			const li = rows.get(step.id);
			paint(li, "running");
			follow(li);
			now.hidden = false;
			now.textContent = `${step.keyword.trim()} ${step.text}`;
		});
		execution.on("step-finished", ({ step, result }) => paint(rows.get(step.id), result.status, result));

		try {
			const result = await execution.result;
			if (!result.errors.length) {
				const c = result.scenarios;
				const bad = BAD.reduce((n, s) => n + c[s], 0);
				const parts = [plural(c.total, "scenario"), c.passed && `${c.passed} passed`, c.failed && `${c.failed} failed`,
					c.ambiguous && `${c.ambiguous} ambiguous`, c.undefined && `${c.undefined} undefined`,
					c.pending && `${c.pending} pending`, c.skipped && `${c.skipped} skipped`].filter(Boolean);
				summary.design = bad ? "Negative" : "Positive";
				summary.textContent = `${parts.join(" · ")} · ${plural(result.steps.total, "step")} in ${(result.duration / 1000).toFixed(1)} s${result.stopped ? " (stopped)" : ""}`;
				summary.hidden = false;
				tabs.results.text = bad ? `${TEXT.results} · ${bad} not passed` : `${TEXT.results} ✓`;
			}
			return result;
		} finally {
			now.hidden = true;
			hideBox();
			controller = null;
			runButton.disabled = false;
			stopButton.disabled = true;
		}
	}

	await newPage().goto(appUrl);
	runButton.disabled = false;
	recordButton.disabled = false;
	return { run, stop: () => controller?.abort(new Error("Stopped")) };
}
