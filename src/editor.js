// The feature editor: OpenUI5's CodeEditor (Ace) in Gherkin, with the steps' help from assist.js:
// - suggestions slot by slot (sentence, kind, the names on screen, location), as you type or with
//   Ctrl+Space;
// - a keyword line takes its indentation as it is typed (Feature 0, Scenario 2, steps 4), and
//   Format (Shift+Alt+F) lays out the whole file as Cucumber's formatter does;
// - lines that no sentence matches, or that do not parse, are marked;
// - Ctrl/⌘ + Enter runs.
// It grows with its text: the column around it scrolls, not the editor.

import { indentFor, inDocString, keywordAt, namesInText, suggest } from "./assist.js";
import { formatFeature, stepChecker } from "./engine.js";
import { use } from "./ui5.js";

const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';
const KEYWORD_TYPED = /^(\s*)((?:Given|When|Then|And|But|\*) |(?:Feature|Rule|Background|Scenario|Scenario Outline|Scenario Template|Example|Examples|Scenarios):)$/;

/**
 * @param {object} options
 * @param {string} options.label  the editor's accessible name
 * @param {(kind: string) => string[]} [options.names]  what the app shows of a kind ("" any), for suggestions
 * @param {() => string[]} [options.sites]  site names, for `Given I open the site "…"`
 * @param {() => string | null} [options.macros]  the repo's steps/macros.feature: its sentences count as known
 * @param {() => void} [options.onChange]  the user changed the text
 * @param {() => void} [options.onRun]  Ctrl/⌘ + Enter
 * @param {number} [options.minLines]
 */
export async function createEditor({ label, names = () => [], sites = () => [], macros = () => null, onChange = () => {}, onRun = () => {}, minLines = 12 }) {
	const [CodeEditor, aceModule] = await use(["sap/ui/codeeditor/CodeEditor", "sap/ui/codeeditor/js/ace/ace"]);
	const { Range } = (aceModule ?? globalThis.ace).require("ace/range");

	let quiet = false; // a change the code made, not the user
	let touched = false; // the cursor has been placed since the text was loaded
	const control = new CodeEditor({
		type: "gherkin", width: "100%", height: "auto", maxLines: 100_000, editable: false, syntaxHints: true,
		liveChange: () => {
			control.setProperty("value", ace.getValue(), true); // a new rendering keeps what is typed
			if (!quiet) onChange();
			queueCheck();
		}
	}).addStyleClass("sbx-code");
	const ace = control.getAceEditor();
	const session = ace.getSession();
	ace.setOptions({ minLines, showPrintMargin: false, enableSnippets: false, fontFamily: MONO, fontSize: "13px" });
	session.setOptions({ tabSize: 2, useSoftTabs: true });
	ace.textInput.getElement().setAttribute("aria-label", label);
	ace.on("focus", () => { touched = true; });

	// CodeEditor writes its value into Ace on every rendering: keep the cursor and the marks
	const rendered = control.onAfterRendering;
	control.onAfterRendering = function (...args) {
		const cursor = ace.getCursorPosition();
		quiet = true;
		try {
			rendered.apply(this, args);
		} finally {
			quiet = false;
		}
		ace.moveCursorToPosition(cursor);
		ace.clearSelection();
		check();
	};

	const lines = () => session.getDocument().getAllLines();

	// ---------- suggestions ----------
	ace.completers = [{
		id: "ui5-playwright-gherkin",
		triggerCharacters: [" ", '"'],
		getCompletions(editor, _session, pos, _prefix, callback) {
			const all = lines();
			const text = ace.getValue();
			const result = suggest({
				line: all[pos.row], column: pos.column, keyword: keywordAt(all, pos.row), inDocString: inDocString(all, pos.row),
				names: (kind) => [...names(kind), ...namesInText(text, kind)], sites: sites()
			});
			callback(null, result.items.map((item, i) => ({
				caption: item.caption ?? item.text, value: item.text, meta: item.meta, score: 1000 - i,
				range: { start: { row: pos.row, column: result.from }, end: { row: pos.row, column: result.to } },
				...(item.next && { command: "startAutocomplete" }) // the slot it ends in: suggest again
			})));
		}
	}];

	// ---------- indentation: a keyword line takes its place as the keyword is typed ----------
	ace.commands.on("afterExec", (e) => {
		if (e.command.name !== "insertstring") return;
		const { row, column } = ace.getCursorPosition();
		const line = session.getLine(row);
		const typed = column === line.length && line.match(KEYWORD_TYPED);
		if (!typed || inDocString(lines(), row)) return;
		const indent = indentFor(lines(), row);
		if (indent !== null && indent !== typed[1]) session.replace(new Range(row, 0, row, typed[1].length), indent);
	});

	// ---------- keys ----------
	// Ctrl/⌘ + Enter runs wherever the focus is in the editor (Ace's keyboard mode moves it off the text)
	ace.container.addEventListener("keydown", (e) => {
		if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
		e.preventDefault();
		e.stopPropagation();
		onRun();
	}, true);
	ace.commands.addCommand({ name: "sbxFormat", bindKey: { win: "Shift-Alt-F", mac: "Shift-Alt-F" }, exec: () => format() });

	// ---------- marks: what does not parse, and steps no sentence matches ----------
	const checker = stepChecker();
	let markers = [];
	let checking = 0;
	function check() {
		clearTimeout(checking);
		checking = 0;
		const marks = checker(ace.getValue(), macros());
		session.setAnnotations(marks.map((m) => ({ row: m.line - 1, column: Math.max(0, (m.column ?? 1) - 1), text: m.text, type: m.type })));
		for (const id of markers) session.removeMarker(id);
		markers = marks.map((m) => {
			const row = m.line - 1;
			const text = session.getLine(row) ?? "";
			const start = text.length - text.trimStart().length;
			return session.addMarker(new Range(row, start, row, Math.max(text.length, start + 1)), `sbx-mark sbx-mark-${m.type}`, "text");
		});
		control.getDomRef()?.setAttribute("data-marks", String(marks.length));
	}
	const queueCheck = () => {
		clearTimeout(checking);
		checking = setTimeout(check, 250);
	};

	/** Lays the file out as Cucumber's formatter does. False while it does not parse. */
	function format() {
		const text = ace.getValue();
		const formatted = formatFeature(text);
		if (formatted === null) return false;
		if (formatted !== text) {
			const { row } = ace.getCursorPosition();
			session.getDocument().setValue(formatted); // one step to undo
			ace.moveCursorTo(Math.min(row, session.getLength() - 1), Number.MAX_SAFE_INTEGER);
			ace.clearSelection();
		}
		return true;
	}

	return {
		control,
		/** The text as it is now (CodeEditor's value lags until the editor loses focus). */
		value: () => ace.getValue(),
		/** Another file: its text, a fresh undo history, the cursor at the start. */
		load(text) {
			quiet = true;
			try {
				control.setProperty("value", text, true);
				session.setValue(text);
			} finally {
				quiet = false;
			}
			touched = false;
			check();
		},
		/** The text changed by code (a step added, a recording, @skip): undoable, no onChange. */
		setText(text) {
			if (text === ace.getValue()) return;
			const cursor = ace.getCursorPosition();
			quiet = true;
			try {
				control.setProperty("value", text, true);
				session.getDocument().setValue(text);
			} finally {
				quiet = false;
			}
			ace.moveCursorToPosition(cursor);
			ace.clearSelection();
		},
		/** Where a step goes in: at the cursor once the user has put it somewhere, else at the end. */
		caret: () => (touched ? session.getDocument().positionToIndex(ace.getCursorPosition()) : ace.getValue().length),
		/** Focus, with the cursor at this index of the text. */
		focus(index) {
			ace.focus();
			if (index != null) {
				ace.moveCursorToPosition(session.getDocument().indexToPosition(index));
				ace.clearSelection();
			}
		},
		format,
		setEditable: (on) => control.setEditable(on)
	};
}
