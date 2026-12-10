// What the sandbox does, without its UI: the steps (ui5-playwright-gherkin's, on sandbox-playwright-
// gherkin's runner and driver), a run of feature files against the app's frame, the step builder's
// sentences and the step reference. The UI (features.js, viewer.js) is OpenUI5; this is plain code.

import { createRegistry, formatSnippet, parse, runFeatures } from "sandbox-playwright-gherkin";
import prettyModule from "@cucumber/gherkin-utils/dist/src/pretty.js";
import { createPage } from "sandbox-playwright-gherkin/dom";
import { defineSteps } from "ui5-playwright-gherkin/steps/index";
import { defineMacroText } from "ui5-playwright-gherkin/macros-text";
import { Ui5Page } from "ui5-playwright-gherkin/page";
import catalog from "ui5-playwright-gherkin/steps.json";

export { catalog };

/** "Given I use a phone" ...: the sizes the ui5 fixture uses in Playwright. */
export const DEVICE_SIZES = {
	phone: { width: 390, height: 844 },
	tablet: { width: 1024, height: 768 },
	desktop: { width: 1440, height: 900 }
};

/** A feature is disabled with this tag on its Feature line: CI skips it, and so does Run all. */
export const SKIP_TAG = "@skip";

export const BAD = ["failed", "ambiguous", "undefined", "pending"];
const SNIPPET_BODY = "// e.g. await page.getByRole('button', { name: 'Save' }).click();\nreturn 'pending';";

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Step text, with its "strings" emphasised. */
export const stepHtml = (step) => `<b>${esc(step.keyword.trim())}</b> ${step.text.split(/("(?:[^"\\]|\\.)*")/)
	.map((part, i) => (i % 2 ? `<em>${esc(part)}</em>` : esc(part))).join("")}`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The builder's verbs: ui5-playwright-gherkin's pattern "verb · target · location".
export const BUILDER_VERBS = [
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
export const KINDS = [...COMMON, ...Object.keys(CATALOG_KINDS).filter((w) => !COMMON.includes(w)).sort()];
export const AREAS = catalog.areas;
export const STATES = catalog.states.filter((s) => !s.startsWith("<"));

/**
 * A step sentence from the builder's choices, or the problem that keeps it from being one.
 * @returns {{ line?: string, problem?: "text" | "value" }}
 */
export function sentence({ verb: verbIndex = 0, kind = "", text = "", where = "", row = "", value = "" }) {
	const verb = BUILDER_VERBS[verbIndex];
	text = text.trim();
	let target;
	if (!text && verb.allowsAny && kind) target = `${/^[aeiou]/.test(kind) ? "an" : "a"} ${kind}`;
	else if (!text) return { problem: "text" };
	else target = kind ? `the ${kind} "${text}"` : `"${text}"`;
	const location = where.startsWith("area:") ? ` at the "${where.slice(5)}"` : where === "row" && row.trim() ? ` in the row "${row.trim()}"` : "";
	if (verb.value && !value.trim()) return { problem: "value" };
	return { line: verb.make(target, location, value.trim()) };
}

/** The step reference, from ui5-playwright-gherkin's catalog, as HTML. Examples are buttons (data-example). */
export function referenceHtml() {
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
 * Inserts a step line after the cursor's line, as "And" when it continues the same keyword.
 * @returns {{ value: string, caret: number }}
 */
export function insertStep(value, caret, line) {
	const lineEnd = value.indexOf("\n", caret) === -1 ? value.length : value.indexOf("\n", caret);
	const before = value.slice(0, lineEnd).split("\n");
	const stepLines = before.filter((l) => /^\s*(Given|When|Then|And|But)\b/.test(l));
	const previous = before.slice().reverse().find((l) => l.trim());
	const indent = (stepLines.at(-1) ?? previous ?? "").match(/^\s*/)[0] + (stepLines.length || !/^\s*(Scenario|Background|Rule|Example)/.test(previous ?? "") ? "" : "  ");
	const lastKeyword = stepLines.map((l) => l.trim().split(/\s/)[0]).filter((k) => !["And", "But"].includes(k)).at(-1);
	const [keyword, ...rest] = line.split(" ");
	const text = `${indent || "    "}${keyword === lastKeyword ? "And" : keyword} ${rest.join(" ")}`;
	return { value: `${value.slice(0, lineEnd)}\n${text}${value.slice(lineEnd)}`, caret: lineEnd + 1 + text.length };
}

/** Is this feature disabled (@skip on its Feature line, or on a tag line right above it)? */
export function isDisabled(source) {
	const lines = source.split("\n");
	const at = lines.findIndex((l) => /^\s*Feature:/.test(l));
	if (at < 0) return false;
	for (let i = at - 1; i >= 0 && /^\s*(@|#|$)/.test(lines[i]); i--) {
		if (lines[i].trim().split(/\s+/).includes(SKIP_TAG)) return true;
	}
	return false;
}

/** The feature with @skip added (disabled) or removed (enabled). */
export function setDisabled(source, disabled) {
	if (isDisabled(source) === disabled) return source;
	const lines = source.split("\n");
	const at = lines.findIndex((l) => /^\s*Feature:/.test(l));
	if (at < 0) return source;
	if (disabled) {
		const indent = lines[at].match(/^\s*/)[0];
		const tagLine = at > 0 && /^\s*@/.test(lines[at - 1]) ? at - 1 : -1;
		if (tagLine >= 0) lines[tagLine] = `${lines[tagLine].trimEnd()} ${SKIP_TAG}`;
		else lines.splice(at, 0, `${indent}${SKIP_TAG}`);
	} else {
		for (let i = at - 1; i >= 0 && /^\s*(@|#|$)/.test(lines[i]); i--) {
			if (!/^\s*@/.test(lines[i])) continue;
			const kept = lines[i].trim().split(/\s+/).filter((t) => t !== SKIP_TAG);
			if (kept.length) lines[i] = `${lines[i].match(/^\s*/)[0]}${kept.join(" ")}`;
			else lines.splice(i, 1);
		}
	}
	return lines.join("\n");
}

/** The steps a run knows: ui5-playwright-gherkin's and the repo's macros. */
function registryFor(macros) {
	const registry = createRegistry();
	defineSteps(registry.group("ui5-playwright-gherkin"));
	if (macros) defineMacroText(registry, macros, "steps/macros.feature");
	return registry;
}

/**
 * What the editor marks in a feature file, without running it: syntax errors, and steps that no
 * sentence matches (a run would call them undefined) or that several match (ambiguous).
 * @returns {(source: string, macros?: string | null) => { line: number, column?: number, type: "error" | "warning", text: string }[]}
 */
export function stepChecker() {
	let registry = null;
	let known;
	return (source, macros = null) => {
		if (!registry || known !== macros) {
			registry = registryFor(macros);
			known = macros;
		}
		const { errors, scenarios } = parse(source);
		const marks = errors.map((e) => ({ line: e.line, column: e.column, type: "error", text: e.message.replace(/^\(\d+:\d+\): /, "") }));
		const seen = new Set();
		for (const step of scenarios.flatMap((s) => s.steps)) {
			if (seen.has(step.line)) continue; // Background steps come with every scenario
			seen.add(step.line);
			const matches = registry.match(step.text).length;
			if (matches === 0) marks.push({ line: step.line, type: "warning", text: "No sentence of the steps says this: a run stops here. Help lists them all." });
			if (matches > 1) marks.push({ line: step.line, type: "warning", text: `${matches} sentences match this step: a run stops here.` });
		}
		return marks;
	};
}

const pretty = prettyModule.default ?? prettyModule;
/**
 * The feature file in Cucumber's own layout (@cucumber/gherkin-utils): two spaces per level, tables
 * aligned; comments go to the indentation of the line they precede. Null while it does not parse.
 */
export function formatFeature(source) {
	const { errors, gherkinDocument } = parse(source);
	if (errors.length || !gherkinDocument) return null;
	const lines = pretty(gherkinDocument).split("\n");
	for (let i = lines.length - 1, next = ""; i >= 0; i--) {
		if (/^\s*#/.test(lines[i]) && !/^#\s*language:/.test(lines[i])) lines[i] = next + lines[i].trimStart();
		else if (lines[i].trim()) next = lines[i].match(/^\s*/)[0];
	}
	return lines.join("\n");
}

/**
 * Runs features against the app's frame.
 * @param {{ uri: string, source: string }[]} features
 * @param {object} options
 * @param {HTMLIFrameElement} options.frame  the app, same origin
 * @param {string} options.appUrl  what a relative site resolves against
 * @param {Record<string, string>} [options.sites]
 * @param {string} [options.tags]  a tag expression: only scenarios that match
 * @param {string | null} [options.macros]  the repo's steps/macros.feature
 * @param {AbortSignal} [options.signal]
 * @param {() => number} [options.delay]  ms between actions (to watch the run)
 * @param {(action: object) => void} [options.onAction]  where a step acts (the highlight box)
 * @param {(url: string) => void} [options.onNavigate]
 * @param {string} [options.animationMode]  UI5's animation mode for the sites opened (default "none")
 * @returns the execution of sandbox-playwright-gherkin's runFeatures (on(...), result)
 */
export function runFiles(features, {
	frame, appUrl, sites = {}, tags, macros, signal, delay, onAction, onNavigate, animationMode = ANIMATION_MODE
}) {
	return runFeatures(features, {
		registry: registryFor(macros),
		signal,
		...(tags && { filter: { tags } }),
		createWorld: () => world(newPage({ frame, appUrl, signal, delay, onAction, onNavigate }), sites, animationMode),
		snippet: (info) => formatSnippet(info, { world: "{ page }", body: SNIPPET_BODY })
	});
}

/** The driver's page on the app's frame. */
export function newPage({ frame, appUrl, signal, delay = () => 0, onAction, onNavigate }) {
	return createPage({ frame, baseURL: appUrl, timeout: 10_000, signal, delay, onAction, onNavigate });
}

/**
 * UI5's animation mode for the sites a run opens: "none", as ui5-playwright-gherkin recommends for
 * tests. Dialogs, lists and toasts appear and go at once, so no step waits for a fade.
 */
export const ANIMATION_MODE = "none";

/** A scenario's world: the driver's page and a Ui5Page on it, as the ui5 fixture is in Playwright. */
export function world(page, sites = {}, animationMode = ANIMATION_MODE) {
	return { page, ui5: new Ui5Page(page, { sites, deviceSizes: DEVICE_SIZES, animationMode }) };
}
