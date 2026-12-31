// The feature editor: OpenUI5's CodeEditor (Ace) in Gherkin, with the steps' help from assist.js:
// - suggestions slot by slot (sentence, kind, the names on screen, location), as you type or with
//   Ctrl+Space;
// - a keyword line takes its indentation as it is typed (Feature 0, Scenario 2, steps 4), and the
//   whole file is laid out as Cucumber's formatter does when the editor loses the focus, after 3
//   seconds without typing, and on Shift+Alt+F (only while it parses, and only spaces and line breaks
//   change; the cursor stays where it was);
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
 * @param {() => void} [options.onChange]  the user changed the text
 * @param {() => void} [options.onRun]  Ctrl/⌘ + Enter
 * @param {number} [options.minLines]
 * @param {number} [options.formatAfter]  ms without typing before the file is formatted (0: only on leaving it and Shift+Alt+F)
 */
export async function createEditor({ label, names = () => [], sites = () => [], onChange = () => {}, onRun = () => {}, minLines = 12,
	formatAfter = 3000 }) {
	const [CodeEditor, aceModule] = await use(["sap/ui/codeeditor/CodeEditor", "sap/ui/codeeditor/js/ace/ace"]);
	const { Range } = (aceModule ?? globalThis.ace).require("ace/range");

	let quiet = false; // a change the code made, not the user
	let touched = false; // the cursor has been placed since the text was loaded
	let tidying = false; // the code formats: the user's change still, but no new wait for a pause
	let pause = 0;
	const control = new CodeEditor({
		type: "gherkin", width: "100%", height: "auto", maxLines: 100_000, editable: false, syntaxHints: true,
		liveChange: () => {
			control.setProperty("value", ace.getValue(), true); // a new rendering keeps what is typed
			if (!quiet) onChange();
			if (!quiet && !tidying && formatAfter) {
				clearTimeout(pause);
				const waited = () => (Date.now() - keyAt < 500 ? (pause = setTimeout(waited, 500)) : format({ typing: true }));
				pause = setTimeout(waited, formatAfter);
			}
			queueCheck();
		}
	}).addStyleClass("sbx-code");
	const ace = control.getAceEditor();
	const session = ace.getSession();
	ace.setOptions({ minLines, showPrintMargin: false, enableSnippets: false, fontFamily: MONO, fontSize: "13px" });
	session.setOptions({ tabSize: 2, useSoftTabs: true });
	ace.textInput.getElement().setAttribute("aria-label", label);
	ace.on("focus", () => { touched = true; });
	// a leaving that lasts: Safari's Ace blurs for a moment while it handles a key (a format then loses the
	// key), and the suggestions' list takes the focus for a while; not when another file came in meanwhile.
	// Escape moves the focus from the text to the editor's frame (Ace's keyboard mode, to tab on), and Enter
	// back: that is not leaving it either
	let loads = 0;
	const inside = () => ace.isFocused() || ace.container.contains(document.activeElement);
	ace.on("blur", () => {
		const loaded = loads;
		setTimeout(() => { if (loaded === loads && !inside() && !ace.completer?.activated) format(); }, 150);
	});
	ace.renderer.scroller.addEventListener("blur", () => {
		const loaded = loads;
		setTimeout(() => { if (loaded === loads && !inside() && !ace.completer?.activated) format(); }, 150);
	});
	// a pause means no keys either (arrows, Escape): a format then never meets a key on its way
	let keyAt = 0;
	ace.container.addEventListener("keydown", () => { keyAt = Date.now(); }, true);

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

	// Ace filters the list a moment after a key: picked before that, what was typed meanwhile would stay ("bubutton")
	ace.container.addEventListener("keydown", (e) => {
		const list = ace.completer;
		if (["Enter", "Tab"].includes(e.key) && list?.activated && list.completions) list.updateCompletions(true);
	}, true);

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
		const marks = checker(ace.getValue());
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

	/**
	 * Lays the file out as Cucumber's formatter does. False while it does not parse.
	 * Only what changes is replaced (one step to undo, the view stays), and the cursor keeps its place in
	 * the text: the same line, after the same characters. typing: a pause in typing, the person is still
	 * at it: nothing while the suggestions are open or the cursor is on an empty line (the formatter would
	 * take the line away), and the line keeps its trailing space (the next word goes after it).
	 */
	function format({ typing = false } = {}) {
		clearTimeout(pause);
		if (!control.getEditable()) return true;
		const text = ace.getValue();
		const formatted = formatFeature(text);
		if (formatted === null) return false;
		if (formatted === text) return true;
		// only spaces and line breaks may change: what the parser passes over (text after a table row's last
		// "|", say) stays, and the file is left as it is until that is fixed
		const visible = (t) => t.replace(/\s+/g, "");
		if (visible(formatted) !== visible(text)) return false;
		const { row, column } = ace.getCursorPosition();
		const line = session.getLine(row);
		if (typing && (!line.trim() || ace.completer?.activated)) return true;
		const before = text.split("\n");
		const after = formatted.split("\n");
		// the cursor's line among the lines with text (the formatter adds and removes only empty ones)
		const nth = before.slice(0, row + 1).filter((l) => l.trim()).length - 1;
		const rows = after.flatMap((l, i) => (l.trim() ? [i] : []));
		let place = null;
		if (line.trim() && rows.length === before.filter((l) => l.trim()).length) {
			const to = rows[nth];
			const head = line.slice(0, column);
			const marks = head.replace(/\s/g, "").length; // the characters before the cursor, without spaces
			let col = 0;
			for (let seen = 0; col < after[to].length && seen < marks; col++) if (!/\s/.test(after[to][col])) seen++;
			if (/\s$/.test(head) && marks) {
				if (col < after[to].length && /\s/.test(after[to][col])) col++;
				else if (typing && col >= after[to].length) { // typing on at the end: the space stays, the cursor after it
					after[to] += line.slice(line.trimEnd().length);
					col = after[to].length;
				}
			}
			place = { row: to, column: col };
		}
		const next = after.join("\n");
		if (next === text) return true;
		let start = 0;
		while (start < text.length && start < next.length && text[start] === next[start]) start++;
		let end = 0;
		while (end < text.length - start && end < next.length - start && text[text.length - 1 - end] === next[next.length - 1 - end]) end++;
		const doc = session.getDocument();
		const range = Range.fromPoints(doc.indexToPosition(start), doc.indexToPosition(text.length - end));
		tidying = true;
		try {
			session.replace(range, next.slice(start, next.length - end));
		} finally {
			tidying = false;
		}
		ace.moveCursorToPosition(place ?? { row: Math.min(row, session.getLength() - 1), column: Number.MAX_SAFE_INTEGER });
		ace.clearSelection();
		return true;
	}

	return {
		control,
		/** The text as it is now (CodeEditor's value lags until the editor loses focus). */
		value: () => ace.getValue(),
		/** Another file: its text, a fresh undo history, the cursor at the start. */
		load(text) {
			clearTimeout(pause);
			loads++;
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
		/** Formats now (as on leaving the editor); false while the file does not parse. */
		format: () => format(),
		setEditable: (on) => control.setEditable(on)
	};
}
