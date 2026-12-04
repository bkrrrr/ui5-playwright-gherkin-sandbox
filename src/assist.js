// The step editor's help as plain code, no Ace, no UI5: what to suggest at the cursor (from
// ui5-playwright-gherkin's catalog, the app on screen and the file itself), and the indentation a
// keyword line gets. editor.js puts it into the CodeEditor.
//
// Suggestions go slot by slot, as the sentences are built (verb · target · location):
//   When |                 → the sentences: I press the …, I write "…" into …, I should see …
//   When I press the |     → the kinds: button, row, tab …
//   … the button "|        → the buttons on screen (and those named in the file)
//   … the button "Save" |  → the locations: at the "…", in the row "…", in the 1. row
//   … at the "|            → the areas: dialog, page footer …
// Picking one that ends in a slot asks for that slot next.

import { AREAS, KINDS, STATES, catalog } from "./engine.js";

const QUOTED = String.raw`"(?:[^"\\]|\\.)*"`;
const TARGET = String.raw`(?:the [\w-]+ ${QUOTED}|${QUOTED}|the \d+\. [\w-]+|an? [\w-]+)`;
const LOCATION = String.raw`(?: at the ${QUOTED}| in the \d+\. row| in the row ${QUOTED})`;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A catalog sentence's text as a pattern: its "<value>" slots match any quoted text. */
const pattern = (text) => escape(text).replace(/"<[^>]+>"/g, QUOTED);
/** A catalog sentence as a reader sees it: slots as … */
const caption = (text) => text.replace(/<location>/g, "").replace(/<target>/g, '…').replace(/<[^>]+>/g, "…");

const STEP = /^(\s*)(Given|When|Then|And|But|\*) (.*)$/;
const KEYWORDS = ["Given ", "When ", "Then ", "And ", "But "];
const SECTIONS = ["Scenario: ", "Background:", "Scenario Outline: ", "Examples:", "Rule: ", "Feature: "];
const KEYS = ["Enter", "Escape", "Tab", "Backspace", "ArrowDown", "ArrowUp", "Control+A"];
const DEVICES = ["phone", "tablet", "desktop"];
const LOCATIONS = [{ text: 'at the "', caption: 'at the "…"', next: true }, { text: 'in the row "', caption: 'in the row "…"', next: true },
	{ text: "in the 1. row", caption: "in the <n>. row" }];

// The sentences up to their first slot, and the verbs whose target is followed by a location
const starters = [];
const verbs = []; // { head: pattern before the target, tail: { text, next } after the location, or null }
const addStarter = (keyword, text, shown, next) => {
	if (!starters.some((s) => s.text === text)) starters.push({ keyword, text, caption: shown, next, meta: keyword.toLowerCase() });
};
for (const { step } of [...catalog.verbs, ...catalog.fixed]) {
	const [keyword, ...words] = step.split(" ");
	const body = words.join(" ");
	const target = body.indexOf("<target>");
	const slot = body.search(/"<|<(?!location>)/);
	const head = body.slice(0, target);
	const after = body.slice(target + "<target>".length);
	if (target >= 0) {
		const tail = after.replace("<location>", "").trim();
		verbs.push({ head: pattern(head.trimEnd()), tail: tail && { text: tail.slice(0, tail.indexOf('"') + 1), caption: caption(tail), next: tail.includes("<state>") } });
	}
	if (target >= 0 && (slot < 0 || target <= slot)) {
		const rest = caption(after);
		addStarter(keyword, `${head}the `, `${head}the <kind> "…"${rest}`, true);
		addStarter(keyword, `${head}"`, `${head}"…"${rest}`, true);
		if (catalog.expressions.includes(`${keyword} ${head}a/an {word}`)) addStarter(keyword, `${head}a `, `${head}a <kind>${rest}`, true);
	} else if (slot >= 0 && body[slot] === '"') {
		addStarter(keyword, body.slice(0, slot + 1), caption(body), true);
	} else if (slot < 0) {
		addStarter(keyword, body.replace("<location>", ""), caption(body), false);
	}
}
// write "…" into …, select "…" in …: the value, then the word that leads to the target
const leads = verbs.map((v) => v.head.match(/^(.*") ([a-z]+)$/)).filter(Boolean).map(([, before, word]) => ({ before, word }));
const verbHead = new RegExp(`^(?:${verbs.map((v) => v.head).join("|")})$`);

/** Quotes in a step's text so far: odd = the cursor is inside one. Escaped quotes do not count. */
const openQuote = (text) => {
	let open = -1;
	for (let i = 0; i < text.length; i++) {
		if (text[i] === "\\") i++;
		else if (text[i] === '"') open = open < 0 ? i : -1;
	}
	return open;
};

/**
 * What to suggest at the cursor.
 * @param {object} at
 * @param {string} at.line  the line the cursor is on
 * @param {number} at.column
 * @param {string | null} [at.keyword]  Given, When or Then: what And/But continue (keywordAt)
 * @param {boolean} [at.inDocString]
 * @param {(kind: string) => string[]} [at.names]  names of that kind ("" any) on screen and in the file
 * @param {string[]} [at.sites]
 * @returns {{ from: number, to: number, items: { text: string, caption?: string, meta?: string, next?: boolean }[] }}
 *   replace from…to of the line with an item's text; `next`: its slot follows, suggest again
 */
export function suggest({ line, column, keyword = null, inDocString = false, names = () => [], sites = [] }) {
	const before = line.slice(0, column);
	const none = { from: column, to: column, items: [] };
	if (inDocString) return none;

	// the start of a line: a keyword
	const start = before.match(/^(\s*)([A-Za-z]*)$/);
	if (start) {
		const typed = start[2].toLowerCase();
		const items = [...KEYWORDS.map((k) => ({ text: k, meta: "step", next: true })), ...SECTIONS.map((s) => ({ text: s, meta: "keyword" }))]
			.filter((k) => k.text.toLowerCase().startsWith(typed) && k.text.trim().toLowerCase() !== typed);
		return { from: start[1].length, to: column, items };
	}

	const step = before.match(STEP);
	if (!step) return none;
	const rest = step[3];
	const from = column - rest.length;
	const quote = openQuote(rest);

	// in a "…": the slot's names
	if (quote >= 0) {
		const typed = rest.slice(quote + 1).toLowerCase();
		const pre = rest.slice(0, quote).trimEnd();
		const after = line.slice(column);
		const close = after.indexOf('"');
		// on to the closing quote: when it is right here, or ends the word being changed
		const to = close >= 0 && (close === 0 || /^(\s|$)/.test(after.slice(close + 1))) ? column + close + 1 : column;
		const list = (values, meta) => values.map((v) => ({ text: `${v}"`, caption: v, meta }));
		const kind = pre.match(/ the ([\w-]+)$/)?.[1];
		let items;
		if (/ site$/.test(pre)) items = list(sites, "site");
		else if (/(^| )at the$/.test(pre)) items = [...list(AREAS, "area"), ...list(names(""), "on screen")];
		else if (/ in the row$/.test(pre)) items = list(names("row"), "row");
		else if (/ is$/.test(pre)) items = /^the value of /.test(rest) ? [] : list(STATES, "state");
		else if (/ as$|^I (write|select)$|^the URL should contain$/.test(pre)) items = [];
		else if (/^I use an?$/.test(pre)) items = list(DEVICES, "device");
		else if (/ into$/.test(pre)) items = list(names("input"), "field");
		else if (/ in$/.test(pre)) items = list(names("select"), "field");
		else if (kind && KINDS.includes(kind)) items = list(names(kind), kind);
		else if (pre === "I press") items = [...list(names("button"), "button"), ...KEYS.map((k) => ({ text: `${k}" key`, caption: `${k}" key`, meta: "key" }))];
		else items = list(names(""), "on screen");
		const seen = new Set();
		items = items.filter((i) => i.caption.toLowerCase().includes(typed) && !seen.has(i.text) && seen.add(i.text));
		items.sort((a, b) => Number(!a.caption.toLowerCase().startsWith(typed)) - Number(!b.caption.toLowerCase().startsWith(typed)));
		return { from: from + quote + 1, to, items };
	}
	if (rest.endsWith('"')) return none; // a "…" just closed: Enter is a new line, not a suggestion

	// after a whole target: where, and what follows it (is "…", as "…")
	if (rest.endsWith(" ")) {
		const typed = rest.slice(0, -1);
		for (const verb of verbs) {
			const tail = verb.tail ? [{ text: verb.tail.text, caption: verb.tail.caption, next: verb.tail.next }] : [];
			if (new RegExp(`^${verb.head} ${TARGET}$`).test(typed)) return { from: column, to: column, items: [...LOCATIONS, ...tail].map((i) => ({ ...i, meta: "where" })) };
			if (new RegExp(`^${verb.head} ${TARGET}${LOCATION}$`).test(typed) && tail.length) return { from: column, to: column, items: tail.map((i) => ({ ...i, meta: "then" })) };
		}
		for (const { before: value, word } of leads) {
			if (new RegExp(`^${value}$`).test(typed)) {
				return { from: column, to: column, items: [{ text: `${word} the `, caption: `${word} the <kind> "…"`, next: true, meta: "target" },
					{ text: `${word} "`, caption: `${word} "…"`, next: true, meta: "target" }] };
			}
		}
	}

	// the target's kind: the button "…", a dialog
	const article = rest.match(/^(.*) (the|an?) ([\w-]*)$/);
	if (article && verbHead.test(article[1]) && (article[2] === "the" || starters.some((s) => s.text === `${article[1]} a `))) {
		const typed = article[3].toLowerCase();
		const quoted = article[2] === "the";
		return { from: column - article[3].length, to: column, items: KINDS.filter((k) => k.startsWith(typed))
			.map((k) => ({ text: quoted ? `${k} "` : k, caption: quoted ? `${k} "…"` : k, meta: "kind", next: quoted })) };
	}

	// a sentence: the ones that begin with what is typed, the keyword's own first
	const typed = rest.toLowerCase();
	const words = typed.split(/\s+/).filter(Boolean);
	let items = starters.filter((s) => s.text.toLowerCase().startsWith(typed) && s.text.toLowerCase() !== typed);
	if (!items.length && words.length) items = starters.filter((s) => words.every((w) => s.caption.toLowerCase().includes(w)));
	const own = (s) => (keyword && s.keyword === keyword ? 0 : 1);
	items = [...items].sort((a, b) => own(a) - own(b));
	return { from, to: column, items: items.map(({ text, caption: shown, next, meta }) => ({ text, caption: shown, next, meta })) };
}

/** Given, When or Then: the keyword an And/But on this line continues (or its own). */
export function keywordAt(lines, row) {
	for (let i = row; i >= 0; i--) {
		const k = lines[i].match(/^\s*(Given|When|Then)\b/)?.[1];
		if (k) return k;
		if (/^\s*(Scenario|Background|Example|Rule|Feature)/.test(lines[i])) break;
	}
	return null;
}

/** Is this line inside a """ or ``` doc string? */
export const inDocString = (lines, row) => lines.slice(0, row).filter((l) => /^\s*("""|```)/.test(l)).length % 2 === 1;

/**
 * The indentation a line gets from its keyword, as Cucumber's formatter writes it: Feature 0, Rule
 * and Scenario 2, steps and Examples 4 (two more each inside a Rule). Null: a line without one.
 */
export function indentFor(lines, row) {
	const text = lines[row].trim();
	const base = lines.slice(0, row).some((l) => /^\s*Rule:/.test(l)) ? 2 : 0;
	if (/^Feature:/.test(text)) return "";
	if (/^Rule:/.test(text)) return "  ";
	if (/^(Background|Scenario|Scenario Outline|Scenario Template|Example):/.test(text)) return " ".repeat(base + 2);
	if (/^(Examples|Scenarios):/.test(text) || /^(Given|When|Then|And|But|\*)(\s|$)/.test(text)) return " ".repeat(base + 4);
	return null;
}

/** Names a file already uses for a kind ("" any target): suggested next to what is on screen. */
export function namesInText(source, kind) {
	const found = [];
	const add = (re) => { for (const m of source.matchAll(re)) found.push(m[1].replace(/\\"/g, '"')); };
	const name = String.raw`"((?:[^"\\]|\\.)*)"`;
	if (!kind || kind === "row") add(new RegExp(String.raw`in the row ${name}`, "g"));
	if (!kind || ["input", "field", "textbox", "textarea", "searchfield"].includes(kind)) add(new RegExp(String.raw`into ${name}`, "g"));
	if (!kind || ["select", "combobox", "field"].includes(kind)) add(new RegExp(String.raw`\bin ${name}`, "g"));
	if (kind) add(new RegExp(String.raw`the ${escape(kind)} ${name}`, "g"));
	else add(new RegExp(String.raw`(?:the [\w-]+|press|over|see|that|of) ${name}`, "g"));
	return [...new Set(found)].filter((n) => n && n.length < 60);
}
