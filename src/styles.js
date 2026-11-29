// The sandbox's styles, adopted by the document (or shadow root) it is mounted in: nothing to load
// or link, and no inline <style>, so a strict Content Security Policy needs no exception.
//
// Colours, fonts and corners follow the SAP theme parameters UI5 Web Components set (--sap…). A
// page restyles the sandbox with these custom properties, on the mount element or any ancestor:
//
//   --sbx-line         borders                       --sbx-surface      the address bar, snippets
//   --sbx-muted        hints, durations              --sbx-tint         the step preview, examples
//   --sbx-accent-text  the current step, examples    --sbx-tint-strong  an example on hover
//   --sbx-font         text                          --sbx-radius       corners of the app and fields
//   --sbx-mono         code                          --sbx-ease         the highlight box's motion
//   --sbx-accent       the box where a step acts     --sbx-sticky-top   where the app floats, below a sticky header (1rem)
//   --sbx-app-height   the app's height on wide screens (default: the window's, up to 42rem)
//
// The selectors are plain classes (.sbx-…, .pg-…), after the page's own style sheets: a page rule
// with a more specific selector wins.

const line = "var(--sbx-line, var(--sapGroup_TitleBorderColor, rgba(85, 107, 130, .2)))";
const muted = "var(--sbx-muted, var(--sapContent_LabelColor, #556b82))";
const accentText = "var(--sbx-accent-text, var(--sapLinkColor, #0064d9))";
const font = "var(--sbx-font, var(--sapFontFamily, system-ui, sans-serif))";
const mono = 'var(--sbx-mono, ui-monospace, "SF Mono", Menlo, Consolas, monospace)';
const surface = "var(--sbx-surface, var(--sapGroup_ContentBackground, #fff))";
const tint = "var(--sbx-tint, color-mix(in srgb, var(--sapBrandColor, #0a6ed1) 10%, transparent))";
const tintStrong = "var(--sbx-tint-strong, color-mix(in srgb, var(--sapBrandColor, #0a6ed1) 17%, transparent))";
const radius = "var(--sbx-radius, var(--sapElement_BorderCornerRadius, .75rem))";
const ease = "var(--sbx-ease, cubic-bezier(.2, .8, .2, 1))";
const accent = "var(--sbx-accent, var(--sapBrandColor, #0a6ed1))";
const negative = "var(--sapNegativeColor, #e00)";
const positive = "var(--sapPositiveColor, #2b7c2b)";

export const css = `
/* the app on the left, the panel on the right. The panel grows with its content and the page
   scrolls; the app keeps one size and floats along (sticky), so it never jumps. Stacked on narrow
   screens. */
.sbx { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 1rem; align-items: start;
	scroll-margin-top: var(--sbx-sticky-top, 1rem);
	/* at least the window below the header: a run can always bring the app to the top, and the page
	   does not shrink when the editor gives way to the (still empty) results */
	min-height: calc(100vh - var(--sbx-sticky-top, 1rem)); }
@media (max-width: 60rem) { .sbx { grid-template-columns: 1fr; min-height: 0; } .sbx .sbx-browser { position: relative; top: auto; height: 28rem; } }
.sbx-browser { position: sticky; top: var(--sbx-sticky-top, 1rem); z-index: 1;
	height: var(--sbx-app-height, min(42rem, calc(100vh - var(--sbx-sticky-top, 1rem) - 1.5rem))); display: flex; flex-direction: column; min-height: 0; overflow: hidden;
	border-radius: ${radius}; border: 1px solid ${line}; background: var(--sapBackgroundColorDefault, #fff); }
.sbx-chrome { display: flex; align-items: center; gap: .75rem; padding: .5rem .75rem; font-size: .8125rem; color: ${muted};
	border-bottom: 1px solid ${line}; background: ${surface}; }
.sbx-dots { display: inline-flex; gap: .3rem; }
.sbx-dots i { width: .6rem; height: .6rem; border-radius: 50%; background: ${line}; }
.sbx-addr { font-family: ${mono}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sbx-now { margin-left: auto; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: ${accentText}; }
.sbx-viewport { position: relative; flex: 1; min-height: 0; }
.sbx-viewport iframe { display: block; width: 100%; height: 100%; border: 0; background: #fff; }
.sbx-box { position: absolute; pointer-events: none; border: 2px solid ${accent}; border-radius: .375rem;
	background: color-mix(in srgb, ${accent} 12%, transparent); transition: all .15s ${ease}, opacity .4s ${ease}; }
.sbx-box.sbx-fading { opacity: 0; }
.sbx-box[data-passed="yes"] { border-color: ${positive}; background: color-mix(in srgb, ${positive} 12%, transparent); }
.sbx-box span { position: absolute; left: -2px; bottom: 100%; margin-bottom: 2px; padding: .1rem .4rem; border-radius: .25rem;
	font-size: .75rem; color: #fff; background: ${accent}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sbx-box[data-passed="yes"] span { background: ${positive}; }
.sbx-box[data-passed="unnamed"] { border-color: ${negative}; background: color-mix(in srgb, ${negative} 12%, transparent); }
.sbx-box[data-passed="unnamed"] span { background: ${negative}; }
.sbx-panel { display: flex; flex-direction: column; min-width: 0; }
.sbx-bar { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-bottom: .25rem; }
.sbx-spacer { flex: 1; }
.sbx-doc { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-bottom: .5rem; }
/* a step scrolled to stays clear of a sticky page header */
.sbx-results ui5-li-custom { scroll-margin-top: calc(var(--sbx-sticky-top, 1rem) + 1rem); scroll-margin-bottom: 1.5rem; }
/* the editor grows with its text: its measuring copy must use the same (monospace) font */
.sbx-code { width: 100%; font-family: ${mono}; --sapFontFamily: ${mono}; }
.sbx-hint { margin: .5rem .25rem; color: ${muted}; font-size: .8125rem; }
.sbx-row { display: flex; align-items: flex-start; gap: .625rem; padding: .375rem 0; width: 100%; }
.sbx-row ui5-icon { flex: none; margin-top: .2rem; }
.sbx-step { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: .25rem; white-space: normal; line-height: 1.4; }
.sbx-step em { font-style: normal; color: ${accentText}; }
.sbx-ms { flex: none; color: ${muted}; font-size: .75rem; }
.sbx-error, .sbx-snippet { margin: 0; width: 100%; box-sizing: border-box; white-space: pre-wrap; font-family: ${mono}; font-size: .75rem;
	padding: .375rem .5rem; border-radius: .375rem; }
.sbx-error { color: var(--sapNegativeTextColor, #a00); background: color-mix(in srgb, ${negative} 8%, transparent); }
.sbx-snippet { background: ${surface}; }
.sbx-checks-opener { position: absolute; width: 1px; height: 1px; pointer-events: none; }
.sbx-recording { margin-bottom: .5rem; }
[data-recorder="busy"] .sbx-viewport { cursor: progress; }

/* the step builder and the step reference */
.pg-builder { margin: .75rem 0 0; padding: .75rem; border: 1px solid ${line}; border-radius: ${radius};
	display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 11rem), 1fr)); gap: .5rem .75rem; }
.pg-builder legend { padding: 0 .375rem; font-weight: 700; font-size: .875rem; }
.pg-field { display: flex; flex-direction: column; gap: .125rem; min-width: 0; }
.pg-field[hidden] { display: none; }
.pg-field ui5-select, .pg-field ui5-input { width: 100%; }
.pg-out { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; }
.pg-preview { flex: 1; min-width: 12rem; font-family: ${mono}; font-size: .8125rem; padding: .375rem .5rem; border-radius: .375rem; background: ${tint}; }
.pg-preview.pg-problem { background: none; color: ${muted}; font-family: ${font}; }
.pg-reference { font-size: .875rem; }
.pg-reference h3 { margin: 1rem 0 .25rem; font-size: .9375rem; }
.pg-reference ul { margin: 0; padding-left: 1.1rem; }
.pg-reference dl { margin: 0; }
.pg-reference dt { margin-top: .5rem; }
.pg-reference dd { margin: .125rem 0 0 1rem; color: ${muted}; }
.pg-reference code { font-family: ${mono}; font-size: .8125rem; }
.pg-reference p code { display: inline-block; margin: .125rem .25rem .125rem 0; padding: 0 .3rem; border-radius: .25rem; background: ${tint}; }
.pg-example { display: block; margin-top: .25rem; padding: .25rem .5rem; border: 0; border-radius: .375rem; cursor: pointer; text-align: left;
	font: .8125rem/1.4 ${mono}; color: ${accentText}; background: ${tint}; }
.pg-example:hover { background: ${tintStrong}; }
`;

const adopted = new WeakSet();
let sheet;

/** Adds the styles to a document or shadow root, once. */
export function adoptStyles(root) {
	if (adopted.has(root) || !root.adoptedStyleSheets) return;
	sheet ??= new CSSStyleSheet();
	if (!sheet.cssRules.length) sheet.replaceSync(css);
	root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
	adopted.add(root);
}
