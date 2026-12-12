// What the sandbox does, without its UI: a run of feature files against the app's frame (ui5-playwright-
// gherkin's runner and frame page), the step builder's sentences and the step reference. The UI (features.js,
// viewer.js) is OpenUI5; this is plain code.

import {
	ANIMATION_MODE, BAD, formatFeature, formatSnippet, isDisabled, runFeatures, setDisabled, SKIP_TAG, stepChecker, world
} from "ui5-playwright-gherkin/runner";
import { framePage } from "ui5-playwright-gherkin/frame";
import catalog from "ui5-playwright-gherkin/steps.json";

export { ANIMATION_MODE, BAD, catalog, formatFeature, isDisabled, setDisabled, SKIP_TAG, stepChecker, world };
const SNIPPET_BODY = "// e.g. await page.getByRole('button', { name: 'Save' }).click();\nreturn 'pending';";

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Step text, with its "strings" emphasised. */
export const stepHtml = (step) => `<b>${esc(step.keyword.trim())}</b> ${step.text.split(/("(?:[^"\\]|\\.)*")/)
	.map((part, i) => (i % 2 ? `<em>${esc(part)}</em>` : esc(part))).join("")}`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// For the editor's suggestions (assist.js): kinds (<kind>: button, row ...), the common ones first (steps.json
// before 0.3.0 called them "words"), areas, states
const CATALOG_KINDS = catalog.kinds ?? catalog.words;
const COMMON = ["button", "row", "input", "select", "text", "title", "tab", "link", "checkbox", "dialog", "searchfield"];
export const KINDS = [...COMMON, ...Object.keys(CATALOG_KINDS).filter((w) => !COMMON.includes(w)).sort()];
export const AREAS = catalog.areas;
export const STATES = catalog.states.filter((s) => !s.startsWith("<"));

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
		macros, signal, tags,
		createWorld: () => world(newPage({ frame, appUrl, signal, delay, onAction, onNavigate }), { sites, animationMode }),
		snippet: (info) => formatSnippet(info, { world: "{ page }", body: SNIPPET_BODY })
	});
}

/** The driver's page on the app's frame. */
export function newPage({ frame, appUrl, signal, delay = () => 0, onAction, onNavigate }) {
	return framePage({ frame, baseURL: appUrl, signal, delay, onAction, onNavigate });
}
