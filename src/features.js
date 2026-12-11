// The feature files of a store, in OpenUI5: a tab per file; New, Disable/Enable, Delete; Run (this
// file) and Run all (all but the disabled ones); Feature | Run | Help: the editor with the step
// builder and Record, the results, the step reference. Runs and recordings drive the app in the
// viewer (viewer.js) with the sandbox's own runner, or a host's (`runner`, `recorder`: Abnamo runs
// them in its container's browser).

import { BAD, BUILDER_VERBS, AREAS, KINDS, STATES, esc, insertStep, isDisabled, plural, referenceHtml, runFiles, sentence, setDisabled, stepHtml } from "./engine.js";
import { createEditor } from "./editor.js";
import { startRecording } from "./recorder.js";
import { adoptStyles } from "./styles.js";
import { use } from "./ui5.js";

export const TEXT = {
	speed: "Speed", fast: "Fast", normal: "Normal", slow: "Slow",
	stop: "Stop", run: "Run", runAll: "Run all", runHint: "Run this feature file (Ctrl/⌘ + Enter)", runAllHint: "Run every feature file but the disabled ones",
	newFile: "New", newTitle: "New feature file", newName: "Name", create: "Create", cancel: "Cancel", exists: "There is a file of that name",
	delete: "Delete", deleteConfirm: "Delete {0}?", disable: "Disable", enable: "Enable", disabled: "disabled",
	disableHint: "Disabled features (@skip) are skipped by Run all and by CI",
	feature: "Feature", results: "Run", help: "Help", section: "Show",
	noFiles: "No feature files yet. New creates one.", noFilesTitle: "No feature files",
	featureLabel: "Feature file",
	featureHint: "Every step is verb · target · location: type a keyword and pick from the suggestions (Ctrl+Space shows them), slot by slot, with the names the app shows. Marked lines are steps no sentence matches. Ctrl/⌘ + Enter runs. The file is formatted as Cucumber does when you pause or leave it.",
	stepsHint: "ui5-playwright-gherkin's sentences: every verb works with every target and location. Click an example to add it at the cursor.",
	builder: "Add a step", builderVerb: "Do", builderValue: "Value", builderKind: "Control", builderText: "Text or label",
	builderWhere: "Where", builderRow: "Row with text", builderAdd: "Add step", anyKind: "anything with this text",
	anywhere: "anywhere", inRow: "in the row …", needText: "Enter the text or label of the control.", needValue: "Enter a value.",
	record: "Record", stopRecording: "Stop recording", recorded: "Recorded", recordingFeature: "My recording",
	recording: "Recording: use the app as usual. Each click and entry becomes a step; right-click (on a phone: press and hold) anything to check it.",
	cannotName: "No step can name this element, so it was not recorded.", cannotNameHover: "No step can name this",
	checks: "Check",
	noRun: "No run yet. Run executes this feature file, Run all every one.", noRunTitle: "No run yet",
	copy: "Copy snippet", copied: "Copied", copyBlocked: "Copying is blocked in this browser",
	untitled: "Untitled scenario", appUnderTest: "App under test"
};
const STATUS = {
	queued: ["border", "Neutral"], running: ["synchronize", "Information"], passed: ["sys-enter-2", "Positive"],
	failed: ["error", "Negative"], ambiguous: ["error", "Negative"], undefined: ["question-mark", "Critical"],
	pending: ["pending", "Critical"], skipped: ["less", "Neutral"]
};
const fileName = (path) => path.split("/").pop();

/**
 * @param {object} options
 * @param {ReturnType<import("./store.js").browserStore>} options.store  the feature files (features/…)
 * @param {Awaited<ReturnType<import("./viewer.js").createViewer>>} options.viewer
 * @param {string} options.appUrl  the app's page
 * @param {Record<string, string>} [options.sites]
 * @param {() => string | null} [options.macros]  the repo's steps/macros.feature
 * @param {(job: { features: { uri: string, source: string }[], tags?: string, signal: AbortSignal }) => Promise<object>} [options.runner]
 *   a host's runner instead of the sandbox's: resolves with { scenarios: [{ name, uri, steps: [{ keyword, text, status, error? }] }], errors? }
 * @param {{ start(site: string): Promise<void>, poll(): Promise<{ steps: string[], problems?: string[] }>, stop(): Promise<{ steps: string[], data?: object }> }} [options.recorder]
 *   a host's recorder instead of the sandbox's
 * @param {() => boolean} [options.recordData]  whether a recording also records the OData data the app reads (for a mock server)
 * @param {(data: { services: object[] }, scenario: { path: string, name: string }) => void | ((text: string) => string)
 *   | Promise<void | ((text: string) => string)>} [options.onRecordedData]
 *   the data of a recording that ended, for the host to keep (where, how: its business). It may return a
 *   function that rewrites the feature's text (stand-ins for personal data the steps typed): saved with it
 * @param {(path: string) => void} [options.onSaved]
 * @param {(activity: { kind: "run" | "record", active: boolean }) => void} [options.onActivity]  a phone layout shows the app meanwhile
 * @param {string} [options.select]  the file to show first
 * @param {boolean | "all" | "controls" | "host"} [options.parts]  for a host that lays the parts out itself. true or "all": `control`
 *   then holds the files and the editor only (Feature | Help), and the run controls (`runControls`) and the results
 *   (`results`) are the host's to place. "controls": only the run controls are the host's; the results stay in
 *   `control` (Feature | Run | Help). "host": every part is the host's: `control` is the editor alone (no file tabs,
 *   no sections), `help` the step reference, `results` the results, `controls` the buttons by name, and the files
 *   are chosen through `files()`, `open(path)` and `newFile()`; `onFiles` tells when they change
 * @param {(files: { path: string, disabled: boolean }[], current: string | null) => void} [options.onFiles]  with parts "host"
 * @param {() => void} [options.onFeature]  with parts "host": the editor should come into view (an example from the help was added)
 * @param {(results: { title: string, show: boolean }) => void} [options.onResults]  with parts: the results' title
 *   ("Run · 2 not passed"), and show: true when a run starts and the host should bring the results into view
 */
export async function createFeatures({ store, viewer, appUrl, sites = {}, macros = () => null, runner, recorder, recordData = () => false,
	onRecordedData = () => {}, onSaved = () => {}, onActivity = () => {}, select,
	parts = false, onResults = () => {}, onFiles = () => {}, onFeature = () => {} }) {
	const [Page, OverflowToolbar, ToolbarSpacer, Button, SegmentedButton, SegmentedButtonItem, IconTabBar, IconTabFilter, VBox,
		MessageStrip, Text, Label, Select, Item, Input, HTML, Panel, FlexBox, MessageToast, MessageBox, Dialog,
		ResponsivePopover, List, StandardListItem, IconPool, InvisibleText, OverflowToolbarLayoutData, IllustratedMessage] = await use(["sap/m/Page", "sap/m/OverflowToolbar", "sap/m/ToolbarSpacer",
		"sap/m/Button", "sap/m/SegmentedButton", "sap/m/SegmentedButtonItem", "sap/m/IconTabBar", "sap/m/IconTabFilter", "sap/m/VBox",
		"sap/m/MessageStrip", "sap/m/Text", "sap/m/Label", "sap/m/Select", "sap/ui/core/Item", "sap/m/Input",
		"sap/ui/core/HTML", "sap/m/Panel", "sap/m/FlexBox", "sap/m/MessageToast", "sap/m/MessageBox", "sap/m/Dialog",
		"sap/m/ResponsivePopover", "sap/m/List", "sap/m/StandardListItem", "sap/ui/core/IconPool", "sap/ui/core/InvisibleText", "sap/m/OverflowToolbarLayoutData", "sap/m/IllustratedMessage"]);

	// parts: true (or "all"): the run controls and the results are the host's; "controls": the run controls only,
	// the results stay here (Feature | Run | Help)
	const hostControls = Boolean(parts);
	const hostFiles = parts === "host";
	const hostResults = parts === true || parts === "all" || hostFiles;
	adoptStyles(document);
	let delay = 350;
	let controller = null; // the run now
	let rec = null; // the recording now
	let current = null; // the file shown
	let saving = 0;
	let saved = Promise.resolve();

	/** A DOM element as a control: it is put back after every rendering, so it never loses its content. */
	const dom = (el) => {
		const html = new HTML({ content: "<div></div>", sanitizeContent: false });
		html.addEventDelegate({ onAfterRendering: () => html.getDomRef()?.replaceChildren(el) });
		return html;
	};

	// ---------- the toolbar: runs, then files ----------
	// A column can be narrow (a phone, three columns in Abnamo): the runs never go into the overflow
	// menu, the file actions may.
	const always = () => new OverflowToolbarLayoutData({ priority: "NeverOverflow" });
	const mayHide = () => new OverflowToolbarLayoutData({ priority: "Low" });
	const newButton = new Button({ text: TEXT.newFile, icon: "sap-icon://add", layoutData: mayHide(), press: () => newFile() });
	const disableButton = new Button({ text: TEXT.disable, icon: "sap-icon://hide", tooltip: TEXT.disableHint, layoutData: mayHide(), press: () => toggleDisabled() });
	const deleteButton = new Button({ text: TEXT.delete, icon: "sap-icon://delete", layoutData: mayHide(), press: () => removeFile() });
	const speedLabel = new InvisibleText({ text: TEXT.speed }).toStatic();
	const speed = new Select({
		selectedKey: "350", tooltip: TEXT.speed, ariaLabelledBy: [speedLabel], autoAdjustWidth: true, layoutData: always(),
		items: [["0", TEXT.fast], ["350", TEXT.normal], ["900", TEXT.slow]].map(([key, text]) => new Item({ key, text })),
		change: (e) => { delay = Number(e.getParameter("selectedItem").getKey()); }
	});
	const stopButton = new Button({ icon: "sap-icon://stop", tooltip: TEXT.stop, enabled: false, layoutData: always(), press: () => controller?.abort(new Error("Stopped")) });
	const runButton = new Button({ text: TEXT.run, icon: "sap-icon://media-play", type: "Emphasized", tooltip: TEXT.runHint, enabled: false, layoutData: always(), press: () => run() });
	const runAllButton = new Button({ text: TEXT.runAll, icon: "sap-icon://media-forward", tooltip: TEXT.runAllHint, enabled: false, layoutData: always(), press: () => runAll() });
	const runControls = [runButton, runAllButton, stopButton, speed];
	const toolbar = hostControls ? null : new OverflowToolbar({ content: [...runControls, new ToolbarSpacer(), newButton, disableButton, deleteButton] });

	// ---------- the sections ----------
	const sectionItems = { feature: new SegmentedButtonItem({ key: "feature", text: TEXT.feature }),
		results: new SegmentedButtonItem({ key: "results", text: TEXT.results }), help: new SegmentedButtonItem({ key: "help", text: TEXT.help }) };
	const sections = new SegmentedButton({ selectedKey: "feature", tooltip: TEXT.section,
		items: hostResults ? [sectionItems.feature, sectionItems.help] : Object.values(sectionItems),
		selectionChange: (e) => show(e.getParameter("item").getKey()) });
	const recordButton = new Button({ text: TEXT.record, icon: "sap-icon://record", enabled: false, layoutData: always(), press: () => (rec ? stopRecording() : record()) });
	// with parts, Record goes with the run controls (the host's), and the file actions come here: as icons
	// (their names as tooltips), so that they fit next to the sections and never go into a menu
	// (with parts "host" the host places them: they keep their names and may go into its overflow)
	const iconsOnly = hostControls && !hostFiles;
	if (hostControls) runControls.push(recordButton);
	if (iconsOnly) for (const b of [newButton, disableButton, deleteButton]) b.setTooltip(b.getText()).setText("").setLayoutData(always());
	const sectionBar = new OverflowToolbar({ style: "Clear", content: hostFiles ? [] : hostControls
		? [sections, new ToolbarSpacer(), newButton, disableButton, deleteButton]
		: [sections, new ToolbarSpacer(), recordButton] });

	const parseErrors = new MessageStrip({ type: "Error", showIcon: true, visible: false });
	const editor = await createEditor({
		label: TEXT.featureLabel, names: (kind) => appNames(kind), sites: () => Object.keys(sites), macros,
		onChange: () => { queueSave(); updateDisabledButton(); }, onRun: () => run()
	});
	const hint = (text) => new Text({ text }).addStyleClass("sbx-hint");

	// the step builder
	const verb = new Select({ width: "100%", items: BUILDER_VERBS.map((v, i) => new Item({ key: String(i), text: v.label })), change: () => update() });
	const value = new Input({ width: "100%", showSuggestion: true, liveChange: () => update(), suggest: () => suggestFor(value, STATES) });
	const kind = new Select({ width: "100%", selectedKey: "button", items: [new Item({ key: "", text: TEXT.anyKind }), ...KINDS.map((k) => new Item({ key: k, text: k }))], change: () => update() });
	const target = new Input({ width: "100%", showSuggestion: true, startSuggestion: 0, liveChange: () => update(), suggest: () => suggestFor(target, appNames(kind.getSelectedKey())) }).addStyleClass("pg-text");
	const where = new Select({ width: "100%", items: [new Item({ key: "", text: TEXT.anywhere }), ...AREAS.map((a) => new Item({ key: `area:${a}`, text: `at the "${a}"` })), new Item({ key: "row", text: TEXT.inRow })], change: () => update() });
	const row = new Input({ width: "100%", showSuggestion: true, startSuggestion: 0, liveChange: () => update(), suggest: () => suggestFor(row, appNames("row")) });
	const field = (label, control) => new VBox({ items: [new Label({ text: label, labelFor: control, showColon: true }), control] }).addStyleClass("pg-field");
	const valueField = field(TEXT.builderValue, value);
	const rowField = field(TEXT.builderRow, row);
	const preview = new Text({ text: "" }).addStyleClass("pg-preview");
	const addButton = new Button({ text: TEXT.builderAdd, icon: "sap-icon://add", press: () => { const { line } = built(); if (line) insert(line); } });
	const builder = new Panel({ headerText: TEXT.builder, content: [
		new FlexBox({ wrap: "Wrap", items: [field(TEXT.builderVerb, verb), valueField, field(TEXT.builderKind, kind), field(TEXT.builderText, target), field(TEXT.builderWhere, where), rowField] }).addStyleClass("pg-builder"),
		new FlexBox({ alignItems: "Center", items: [preview, addButton] }).addStyleClass("pg-out")
	] }).addStyleClass("sbx-builder");
	const featureSection = new VBox({ items: [parseErrors, editor.control, hint(TEXT.featureHint), builder] }).addStyleClass("sbx-feature");

	const summary = new MessageStrip({ showIcon: true, visible: false });
	const resultsEl = document.createElement("div");
	resultsEl.className = "sbx-results";
	// before the first run: an illustrated empty state (Fiori), gone once a run lays out its results
	const noRun = new IllustratedMessage({ illustrationType: "sapIllus-NoActivities", illustrationSize: "Spot", title: TEXT.noRunTitle, description: TEXT.noRun });
	const resultsSection = new VBox({ visible: false, items: [summary, noRun, dom(resultsEl)] });
	// with parts: the results on a page of their own, which scrolls (and follows the running step)
	const resultsPage = hostResults ? new Page({ showHeader: false, enableScrolling: true, content: [resultsSection] }).addStyleClass("sbx-features sbx-results-page") : null;
	if (hostResults) resultsSection.setVisible(true);

	const referenceEl = document.createElement("div");
	referenceEl.className = "pg-reference";
	referenceEl.innerHTML = referenceHtml();
	referenceEl.addEventListener("click", (e) => {
		const example = e.target.closest("[data-example]");
		if (example) insert(example.dataset.example);
	});
	const helpSection = new VBox({ visible: hostFiles, items: [hint(TEXT.stepsHint), dom(referenceEl)] }).addStyleClass("sbx-help");

	const noFiles = new IllustratedMessage({ illustrationType: "sapIllus-NoEntries", illustrationSize: "Spot", title: TEXT.noFilesTitle, description: TEXT.noFiles,
		visible: false, additionalContent: [new Button({ text: TEXT.newFile, icon: "sap-icon://add", type: "Emphasized", press: () => newFile() })] });
	// with parts "host" there are no file tabs and no sections: the host lists the files and places the editor and the help
	const tabs = hostFiles ? null : new IconTabBar({ expandable: false, applyContentPadding: false, headerMode: "Inline", tabDensityMode: "Compact",
		select: (e) => { open(e.getParameter("key")); show("feature"); },
		content: hostResults ? [noFiles, sectionBar, featureSection, helpSection] : [noFiles, sectionBar, featureSection, resultsSection, helpSection] }).addStyleClass("sbx-files");
	const page = hostFiles ? new VBox({ items: [noFiles, featureSection] }).addStyleClass("sbx-features sbx-host")
		: new Page({ showHeader: false, enableScrolling: true, content: hostControls ? [tabs] : [toolbar, tabs] }).addStyleClass("sbx-features");

	let shown = "feature";
	const resultsTitle = (title) => (hostResults ? onResults({ title, show: false }) : sectionItems.results.setText(title));
	const show = (name) => {
		if (hostResults && name === "results") {
			onResults({ title: sectionItems.results.getText(), show: true });
			return;
		}
		if (hostFiles) {
			if (name === "feature") onFeature();
			return;
		}
		shown = name;
		sections.setSelectedKey(name);
		featureSection.setVisible(name === "feature");
		if (!hostResults) resultsSection.setVisible(name === "results"); // with parts the results are the host's, always shown
		helpSection.setVisible(name === "help");
	};

	// ---------- files ----------
	const disabledOf = new Map();
	async function refresh(selectPath = current) {
		const paths = (await store.list()).filter((p) => p.endsWith(".feature") && p.startsWith("features/"));
		tabs?.destroyItems();
		disabledOf.clear();
		for (const path of paths) {
			const disabled = isDisabled(await store.read(path).catch(() => ""));
			disabledOf.set(path, disabled);
			tabs?.addItem(new IconTabFilter({ key: path, text: fileName(path), tooltip: path + (disabled ? ` (${TEXT.disabled})` : ""),
				icon: disabled ? "sap-icon://hide" : "" }));
		}
		const next = paths.includes(selectPath) ? selectPath : paths[0] ?? null;
		noFiles.setVisible(!next);
		sectionBar.setVisible(Boolean(next));
		if (hostFiles) featureSection.setVisible(Boolean(next));
		else if (next) show(shown);
		else for (const c of [featureSection, helpSection, ...(hostResults ? [] : [resultsSection])]) c.setVisible(false);
		await open(next);
	}
	async function open(path) {
		await flushSave();
		current = path;
		if (path) tabs?.setSelectedKey(path);
		editor.load(path ? await store.read(path).catch(() => "") : "");
		editor.setEditable(Boolean(path));
		parseErrors.setVisible(false);
		for (const b of [disableButton, deleteButton, recordButton]) b.setEnabled(Boolean(path) && !controller);
		runButton.setEnabled(Boolean(path) && !controller && !rec);
		runAllButton.setEnabled((await store.list()).some((p) => p.endsWith(".feature")) && !controller && !rec);
		updateDisabledButton();
		announce();
	}
	const listed = () => [...disabledOf].map(([path, disabled]) => ({ path, disabled }));
	const announce = () => { if (hostFiles) onFiles(listed(), current); };
	function updateDisabledButton() {
		const disabled = isDisabled(editor.value());
		const label = disabled ? TEXT.enable : TEXT.disable;
		(iconsOnly ? disableButton.setTooltip(label) : disableButton.setText(label)).setIcon(disabled ? "sap-icon://show" : "sap-icon://hide");
		if (current && disabledOf.get(current) !== disabled) {
			disabledOf.set(current, disabled);
			const tab = tabs?.getItems().find((t) => t.getKey() === current);
			tab?.setIcon(disabled ? "sap-icon://hide" : "").setTooltip(current + (disabled ? ` (${TEXT.disabled})` : ""));
			announce();
		}
	}
	// the editor's text is saved a moment after typing stops, and before anything else uses it
	function queueSave() {
		clearTimeout(saving);
		const path = current;
		const text = editor.value();
		saving = setTimeout(() => {
			saving = 0;
			saved = saved.then(() => store.write(path, text)).then(() => onSaved(path), (error) => MessageToast.show(String(error.message ?? error)));
		}, 400);
	}
	async function flushSave() {
		if (saving) {
			clearTimeout(saving);
			saving = 0;
			const path = current;
			const text = editor.value();
			saved = saved.then(() => store.write(path, text)).then(() => onSaved(path));
		}
		await saved.catch(() => {});
	}
	function setText(text) {
		editor.setText(text);
		queueSave();
		updateDisabledButton();
	}

	function newFile() {
		const name = new Input({ width: "100%", placeholder: "orders", valueLiveUpdate: true });
		const dialog = new Dialog({
			title: TEXT.newTitle, contentWidth: "24rem",
			content: [new Label({ text: TEXT.newName, labelFor: name }), name],
			beginButton: new Button({ text: TEXT.create, type: "Emphasized", press: async () => {
				const raw = name.getValue().trim().replace(/\.feature$/, "");
				if (!raw) return;
				const path = `features/${raw.replace(/[^\w/-]+/g, "-").replace(/^\/+|\/+$/g, "")}.feature`;
				if ((await store.list()).includes(path)) {
					name.setValueState("Error").setValueStateText(TEXT.exists);
					return;
				}
				const title = raw.split("/").pop().replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase());
				const site = Object.keys(sites)[0];
				await store.write(path, `Feature: ${title}\n\n  Scenario: ${title}\n${site ? `    Given I open the site "${site}"\n` : ""}`);
				onSaved(path);
				dialog.close();
				await refresh(path);
				show("feature");
			} }),
			endButton: new Button({ text: TEXT.cancel, press: () => dialog.close() }),
			afterClose: () => dialog.destroy()
		}).addStyleClass("sapUiContentPadding");
		dialog.open();
	}
	function removeFile() {
		const path = current;
		if (!path) return;
		MessageBox.confirm(TEXT.deleteConfirm.replace("{0}", fileName(path)), {
			emphasizedAction: MessageBox.Action.OK,
			onClose: async (action) => {
				if (action !== MessageBox.Action.OK) return;
				clearTimeout(saving);
				saving = 0;
				await store.remove(path);
				onSaved(path);
				current = null;
				await refresh();
			}
		});
	}
	function toggleDisabled() {
		if (current) setText(setDisabled(editor.value(), !isDisabled(editor.value())));
	}

	// ---------- adding steps: the builder and the examples in the reference ----------
	function insert(line) {
		const next = insertStep(editor.value(), editor.caret(), line);
		setText(next.value);
		show("feature");
		setTimeout(() => editor.focus(next.caret), 0);
	}
	const built = () => sentence({ verb: Number(verb.getSelectedKey() || 0), kind: kind.getSelectedKey(), text: target.getValue(),
		where: where.getSelectedKey(), row: row.getValue(), value: value.getValue() });
	function update() {
		const chosen = BUILDER_VERBS[Number(verb.getSelectedKey() || 0)];
		valueField.setVisible(Boolean(chosen.value));
		rowField.setVisible(where.getSelectedKey() === "row");
		const { line, problem } = built();
		preview.setText(line ?? (problem === "value" ? TEXT.needValue : TEXT.needText)).toggleStyleClass("pg-problem", !line);
		addButton.setEnabled(Boolean(line));
	}
	// What the app shows now, as suggestions: names of buttons, fields, rows, titles
	function appNames(which) {
		const doc = viewer.frame.contentDocument;
		if (!doc) return [];
		const visible = (el) => el.getClientRects().length > 0;
		const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").replace(/\s+/g, " ").trim();
		const all = (selector, pick = name) => [...doc.querySelectorAll(selector)].filter(visible).map(pick);
		const rows = () => all("[role=row], tr", (r) => [...r.querySelectorAll("[role=gridcell], td")].map(name).find(Boolean) ?? "");
		const fields = () => [...all("label"), ...all("input[placeholder]", (el) => el.placeholder)];
		const by = {
			button: () => all("button, [role=button]"), link: () => all("a[href], [role=link]"), tab: () => all("[role=tab]"),
			row: rows, item: rows, title: () => all("[role=heading], h1, h2, h3"), heading: () => all("[role=heading], h1, h2, h3"),
			input: fields, field: fields, select: fields, combobox: fields, searchfield: fields, checkbox: () => all("[role=checkbox]")
		};
		const names = (by[which] ?? (() => [...by.button(), ...fields(), ...by.title(), ...rows()]))();
		return [...new Set(names.filter((n) => n && n.length < 60))].slice(0, 40);
	}
	function suggestFor(input, values) {
		const chosen = BUILDER_VERBS[Number(verb.getSelectedKey() || 0)];
		if (input === value && chosen.value !== "state") values = [];
		input.destroySuggestionItems();
		for (const v of values) input.addSuggestionItem(new Item({ text: v }));
	}
	update();

	// ---------- results ----------
	const glyph = (name) => IconPool.getIconInfo(name) ?? { content: "", fontFamily: "SAP-icons" };
	function paint(li, status, result = {}) {
		const [icon, design] = STATUS[status];
		const info = glyph(icon);
		li.dataset.status = status;
		li.innerHTML = `<span class="sbx-icon sbx-${design}" style="font-family:${esc(info.fontFamily)}" role="img" aria-label="${status}" title="${status}">${esc(info.content)}</span>
<div class="sbx-step"><span>${li.dataset.html}</span>
${result.error ? `<pre class="sbx-error">${esc(result.error.message ?? result.error)}</pre>` : ""}
${result.snippet ? `<pre class="sbx-snippet">${esc(result.snippet)}</pre><button type="button" class="sbx-copy">${TEXT.copy}</button>` : ""}
</div><span class="sbx-ms">${result.duration != null && status !== "skipped" ? `${Math.round(result.duration)} ms` : ""}</span>`;
		li.querySelector(".sbx-copy")?.addEventListener("click", async () => {
			try {
				await navigator.clipboard.writeText(result.snippet);
				MessageToast.show(TEXT.copied);
			} catch {
				MessageToast.show(TEXT.copyBlocked);
			}
		});
	}
	// the column follows the running step; only the column scrolls, never the page around the sandbox
	let followed = null; // the row followed last: again once the summary has pushed it down
	const follow = (li) => {
		followed = li;
		const column = (resultsPage ?? page).getDomRef("cont");
		if (!column || !li?.isConnected || !li.getClientRects().length) return; // not laid out (yet)
		const row = li.getBoundingClientRect();
		const box = column.getBoundingClientRect();
		const margin = 16;
		const by = row.bottom > box.bottom - margin ? row.bottom - box.bottom + margin : row.top < box.top + margin ? row.top - box.top - margin : 0;
		// at once, not smoothly: a smooth scroll that the next step interrupts ends short (WebKit)
		if (by) column.scrollTop += by;
	};
	function showParseErrors(errors) {
		parseErrors.setText(errors.map((e) => `${e.uri && e.uri !== current ? `${fileName(e.uri)} ` : ""}line ${e.line}, column ${e.column}: ${e.message}`).join("\n")).setVisible(true);
		show("feature");
	}
	/** One group per scenario, a row per step, all queued. Returns step id -> row. */
	function lay(scenarios) {
		const rows = new Map();
		const several = new Set(scenarios.map((s) => s.uri)).size > 1;
		noRun.setVisible(false);
		resultsEl.replaceChildren(...scenarios.map((s) => {
			const group = document.createElement("section");
			group.className = "sbx-group";
			const head = document.createElement("h4");
			const line = s.example?.line ?? s.line; // a host's runner may not know it
			const where = [several && fileName(s.uri), line && `line ${line}`].filter(Boolean).join(" ");
			head.textContent = `${(s.name || TEXT.untitled) + (s.example ? ` (${Object.values(s.example.values).join(", ")})` : "")}${where ? ` · ${where}` : ""}`;
			const list = document.createElement("ul");
			list.setAttribute("aria-label", head.textContent);
			for (const [i, step] of s.steps.entries()) {
				const li = document.createElement("li");
				li.className = "sbx-row";
				li.dataset.html = stepHtml({ keyword: step.keyword ?? "", text: step.text });
				li.setAttribute("aria-label", `${(step.keyword ?? "").trim()} ${step.text}`);
				paint(li, "queued");
				rows.set(step.id ?? `${s.name}#${i}`, li);
				list.append(li);
			}
			group.append(head, list);
			return group;
		}));
		return rows;
	}
	function summarize(c, steps, seconds, stopped) {
		const bad = BAD.reduce((n, s) => n + (c[s] ?? 0), 0);
		const parts = [plural(c.total, "scenario"), c.passed && `${c.passed} passed`, c.failed && `${c.failed} failed`,
			c.ambiguous && `${c.ambiguous} ambiguous`, c.undefined && `${c.undefined} undefined`,
			c.pending && `${c.pending} pending`, c.skipped && `${c.skipped} skipped`].filter(Boolean);
		summary.setType(bad ? "Error" : "Success")
			.setText(`${parts.join(" · ")}${steps != null ? ` · ${plural(steps, "step")}` : ""}${seconds != null ? ` in ${seconds.toFixed(1)} s` : ""}${stopped ? " (stopped)" : ""}`)
			.setVisible(true);
		sectionItems.results.setText(bad ? `${TEXT.results} · ${bad} not passed` : `${TEXT.results} ✓`);
		resultsTitle(sectionItems.results.getText());
		// the summary above the rows pushes them down once it is drawn: follow the last one again then
		requestAnimationFrame(() => requestAnimationFrame(() => follow(followed)));
	}

	// ---------- runs ----------
	const busy = (on) => {
		for (const b of [runButton, runAllButton, recordButton, newButton, deleteButton, disableButton]) b.setEnabled(!on && Boolean(current || b === newButton || b === runAllButton));
		stopButton.setEnabled(on);
		tabs?.getItems().forEach((t) => t.setEnabled(!on));
	};
	async function execute(features, { tags } = {}) {
		if (controller || rec || !features.length) return null;
		controller = new AbortController();
		const { signal } = controller;
		busy(true);
		onActivity({ kind: "run", active: true });
		parseErrors.setVisible(false);
		summary.setVisible(false);
		sectionItems.results.setText(TEXT.results);
		resultsTitle(TEXT.results);
		try {
			if (runner) return await executeElsewhere(features, { tags, signal });
			let rows = new Map();
			const execution = runFiles(features, {
				frame: viewer.frame, appUrl, sites, tags, macros: macros(), signal, delay: () => delay,
				onAction: (action) => viewer.highlight(action, delay), onNavigate: (url) => viewer.address(url)
			});
			execution.on("run-started", ({ scenarios, errors, definitionErrors }) => {
				if (errors.length) {
					showParseErrors(errors);
					return;
				}
				rows = lay(scenarios);
				if (definitionErrors.length) {
					summary.setType("Error").setText(definitionErrors.map((d) => `${d.keyword ?? "Step"}('${d.pattern}'): ${d.message}`).join("\n")).setVisible(true);
				}
				show("results");
			});
			execution.on("step-started", ({ step }) => {
				const li = rows.get(step.id);
				paint(li, "running");
				follow(li);
				viewer.now(`${step.keyword.trim()} ${step.text}`);
			});
			execution.on("step-finished", ({ step, result }) => paint(rows.get(step.id), result.status, result));
			const result = await execution.result;
			if (!result.errors.length) summarize(result.scenarios, result.steps.total, result.duration / 1000, result.stopped);
			return result;
		} finally {
			viewer.now(null);
			viewer.hideBox();
			controller = null;
			busy(false);
			onActivity({ kind: "run", active: false });
		}
	}
	/** A host's runner: results come at the end. */
	async function executeElsewhere(features, { tags, signal }) {
		const started = Date.now();
		noRun.setVisible(false);
		resultsEl.innerHTML = `<p class="sbx-hint">…</p>`;
		show("results");
		const result = await runner({ features, tags, signal });
		if (result.errors?.length) {
			showParseErrors(result.errors);
			return result;
		}
		const scenarios = result.scenarios ?? [];
		const rows = lay(scenarios);
		const counts = { total: scenarios.length };
		for (const s of scenarios) {
			for (const [i, step] of s.steps.entries()) paint(rows.get(step.id ?? `${s.name}#${i}`), step.status, { error: step.error, duration: step.duration });
			const status = s.status ?? (s.steps.find((st) => BAD.includes(st.status))?.status ?? (s.steps.every((st) => st.status === "skipped") ? "skipped" : "passed"));
			counts[status] = (counts[status] ?? 0) + 1;
		}
		summarize(counts, scenarios.reduce((n, s) => n + s.steps.length, 0), (Date.now() - started) / 1000, signal.aborted);
		return result;
	}
	async function run() {
		if (!current) return null;
		await flushSave();
		return execute([{ uri: current, source: editor.value() }]);
	}
	async function runAll() {
		await flushSave();
		const paths = (await store.list()).filter((p) => p.endsWith(".feature") && p.startsWith("features/"));
		const features = await Promise.all(paths.map(async (uri) => ({ uri, source: await store.read(uri) })));
		return execute(features.filter((f) => !isDisabled(f.source)), { tags: "not @skip" });
	}

	// ---------- recording ----------
	let checkMenu = null;
	function offerChecks(steps, x, y) {
		return new Promise((done) => {
			checkMenu?.destroy();
			let picked = null;
			const list = new List({ items: steps.map((step) => new StandardListItem({ title: step.replace(/^Then /, ""), type: "Active",
				press: () => { picked = step; checkMenu.close(); } })) });
			checkMenu = new ResponsivePopover({ showHeader: false, placement: "Bottom", content: [list],
				afterClose: () => done(picked) }).addStyleClass("sbx-checks");
			checkMenu.openBy(viewer.opener(x, y));
		});
	}
	const siteOfApp = () => Object.entries(sites).find(([, url]) => new URL(url, appUrl).href === new URL(appUrl, location.href).href)?.[0] ?? Object.keys(sites)[0];
	async function record() {
		if (controller || rec || !current) return;
		await flushSave();
		const existing = editor.value().trim();
		const before = `${existing || `Feature: ${TEXT.recordingFeature}`}\n`;
		const opensInBackground = /Background:[^]*?Given I open the site/.test(before);
		const count = (before.match(/^\s*Scenario:/gm) ?? []).length;
		const scenarioName = count ? `${TEXT.recorded} ${count + 1}` : TEXT.recorded;
		const site = opensInBackground ? undefined : siteOfApp();
		show("feature");
		busy(true);
		stopButton.setEnabled(false);
		recordButton.setEnabled(true).setText(TEXT.stopRecording).setIcon("sap-icon://stop");
		viewer.note(TEXT.recording);
		onActivity({ kind: "record", active: true });
		try {
			const scenario = { path: current, name: scenarioName };
			const keepData = async (data) => {
				if (!data?.services?.length) return;
				try {
					const rewrite = await onRecordedData(data, scenario);
					if (typeof rewrite === "function") setText(rewrite(editor.value()));
				} catch (error) {
					MessageToast.show(String(error?.message ?? error));
				}
			};
			if (recorder) {
				await recorder.start(site, { data: recordData() });
				const write = (steps) => setText(`${before}\n  Scenario: ${scenarioName}\n${steps.map((s) => `    ${s}`).join("\n")}\n`);
				const timer = setInterval(async () => { const now = await recorder.poll().catch(() => null); if (now) write(now.steps); }, 1000);
				rec = { stop: async () => {
					clearInterval(timer);
					const done = await recorder.stop();
					write(done.steps);
					await keepData(done.data);
				} };
			} else {
				const inPage = await startRecording({
					viewer, appUrl, sites, before, scenarioName, site, onText: setText, offerChecks,
					toast: (message) => MessageToast.show(message), onBusy: (on) => viewer.busy(on),
					text: { cannotName: TEXT.cannotName, cannotNameHover: TEXT.cannotNameHover }, data: recordData()
				});
				rec = { stop: async () => {
					const { data } = await inPage.stop();
					await keepData(data);
				} };
			}
		} catch (error) {
			rec = null;
			stopped();
			MessageToast.show(String(error.message ?? error));
		}
	}
	function stopped() {
		recordButton.setText(TEXT.record).setIcon("sap-icon://record");
		viewer.note(null);
		busy(false);
		onActivity({ kind: "record", active: false });
	}
	async function stopRecording() {
		const current_ = rec;
		rec = null;
		await current_?.stop();
		await flushSave();
		stopped();
	}

	await refresh(select);
	return {
		control: page,
		/** With parts (any): Run, Run all, Stop, Speed and Record, for the host's toolbar. */
		runControls: hostControls ? runControls : null,
		/** With parts true, "all" or "host": the results, a page that scrolls. */
		results: resultsPage,
		/** With parts "host": the step reference (its examples are added to the file at the cursor). */
		help: hostFiles ? helpSection : null,
		/** With parts (any): the buttons by name, for the host to place. */
		controls: hostControls ? { run: runButton, runAll: runAllButton, stop: stopButton, speed, record: recordButton,
			newFile: newButton, disable: disableButton, delete: deleteButton } : null,
		/** The feature files, each with whether it is disabled (@skip). */
		files: listed,
		/** Shows a file in the editor. */
		open: async (path) => { if (path !== current) await (disabledOf.has(path) ? open(path) : refresh(path)); },
		newFile: () => newFile(),
		run, runAll,
		stop: () => controller?.abort(new Error("Stopped")),
		record, stopRecording,
		/** Reads the store again (another repo, files changed elsewhere). */
		refresh: (path) => refresh(path),
		/** The file shown. */
		current: () => current,
		/** Waits until the editor's text is in the store. */
		flush: flushSave,
		destroy() {
			controller?.abort(new Error("Stopped"));
			checkMenu?.destroy();
			page.destroy();
			resultsPage?.destroy();
			if (hostFiles) for (const c of [sectionBar, sections, helpSection, newButton, disableButton, deleteButton]) c.destroy();
			if (hostControls) for (const c of runControls) c.destroy();
		}
	};
}
