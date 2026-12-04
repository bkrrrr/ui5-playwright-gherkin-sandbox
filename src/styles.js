// The sandbox's styles, adopted by the document (or shadow root) it is mounted in: nothing to load
// or link, and no inline <style>, so a strict Content Security Policy needs no exception.
//
// Colours, fonts and corners follow the theme parameters OpenUI5 sets (--sap…). A page restyles the
// sandbox with these custom properties, on the mount element or any ancestor:
//
//   --sbx-line         borders                       --sbx-surface      the address bar, snippets
//   --sbx-muted        hints, durations              --sbx-tint         the step preview, examples
//   --sbx-accent-text  the current step, examples    --sbx-tint-strong  an example on hover
//   --sbx-font         text                          --sbx-radius       corners of the app
//   --sbx-mono         code                          --sbx-ease         the highlight box's motion
//   --sbx-accent       the box where a step acts     --sbx-height       the sandbox's height (mount())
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
/* mount(): the two columns get a height of their own; each scrolls inside */
.sbx-root { position: relative; display: block; box-sizing: border-box; height: var(--sbx-height, min(52rem, calc(100vh - 2rem))); }
.sbx-root > .sapFFCL { height: 100%; }

/* the app: kept over its place (viewer.js), never inside it */
.sbx-viewer-spot { width: 100%; height: 100%; }
.sbx-viewer { position: absolute; z-index: 1; display: flex; flex-direction: column; box-sizing: border-box; overflow: hidden;
	border-radius: ${radius}; border: 1px solid ${line}; background: var(--sapBackgroundColor, #fff); }
.sbx-chrome { flex: none; display: flex; align-items: center; gap: .75rem; padding: .5rem .75rem; font: .8125rem ${font}; color: ${muted};
	border-bottom: 1px solid ${line}; background: ${surface}; }
.sbx-dots { display: inline-flex; gap: .3rem; }
.sbx-dots i { width: .6rem; height: .6rem; border-radius: 50%; background: ${line}; }
.sbx-addr { font-family: ${mono}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sbx-now { margin-left: auto; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: ${accentText}; }
.sbx-note { flex: none; padding: .5rem .75rem; font: .8125rem/1.4 ${font}; color: var(--sapInformativeTextColor, #0064d9);
	background: var(--sapInformationBackgroundColor, #e8f3ff); border-bottom: 1px solid ${line}; }
.sbx-note[hidden] { display: none; }
.sbx-viewport { position: relative; flex: 1; min-height: 0; overflow: hidden; }
.sbx-viewport iframe { position: absolute; left: 0; top: 0; display: block; width: 100%; height: 100%; border: 0; background: #fff; transform-origin: 0 0; }
.sbx-viewer[data-recorder="busy"] .sbx-viewport { cursor: progress; }
.sbx-box { position: absolute; pointer-events: none; border: 2px solid ${accent}; border-radius: .375rem;
	background: color-mix(in srgb, ${accent} 12%, transparent); transition: all .15s ${ease}, opacity .4s ${ease}; }
.sbx-box[hidden] { display: none; }
.sbx-box.sbx-fading { opacity: 0; }
.sbx-box[data-passed="yes"] { border-color: ${positive}; background: color-mix(in srgb, ${positive} 12%, transparent); }
.sbx-box span { position: absolute; left: -2px; bottom: 100%; margin-bottom: 2px; padding: .1rem .4rem; border-radius: .25rem;
	font: .75rem ${font}; color: #fff; background: ${accent}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sbx-box[data-passed="yes"] span { background: ${positive}; }
.sbx-box[data-passed="unnamed"] { border-color: ${negative}; background: color-mix(in srgb, ${negative} 12%, transparent); }
.sbx-box[data-passed="unnamed"] span { background: ${negative}; }
.sbx-checks-opener { position: absolute; width: 1px; height: 1px; pointer-events: none; }

/* the feature files */
.sbx-features .sapMPageEnableScrolling { padding: 0 .5rem 1rem; }
.sbx-files .sapMITBContent { padding: 0; }
/* the editor (editor.js: CodeEditor, which is Ace) grows with its text; its suggestions and tooltips
   open on the page's body, so their rules are not under .sbx-code */
.sbx-code { box-sizing: border-box; border: 1px solid var(--sapField_BorderColor, ${line}); border-radius: var(--sapField_BorderCornerRadius, .5rem); overflow: hidden; }
.sbx-code:focus-within { outline: var(--sapContent_FocusWidth, 2px) var(--sapContent_FocusStyle, solid) var(--sapContent_FocusColor, ${accent}); outline-offset: 1px; }
.sbx-code .ace_editor { font-family: ${mono}; }
.sbx-code .ace_gutter { color: ${muted}; }
.sbx-code .sbx-mark { position: absolute; border-bottom: 2px dotted; }
.sbx-code .sbx-mark-warning { border-color: var(--sapCriticalColor, #e76500); }
.sbx-code .sbx-mark-error { border-color: ${negative}; }
.ace_editor.ace_autocomplete { width: min(36rem, 92vw); border: 1px solid ${line}; border-radius: .5rem; font-family: ${mono}; font-size: 13px;
	color: var(--sapList_TextColor, #1d2d3e); background: var(--sapList_Background, #fff); box-shadow: var(--sapContent_Shadow1, 0 2px 8px rgba(0, 0, 0, .15)); }
.ace_editor.ace_autocomplete .ace_marker-layer .ace_active-line { background: var(--sapList_SelectionBackgroundColor, ${tint}); }
.ace_editor.ace_autocomplete .ace_line-hover { border: 0; background: var(--sapList_Hover_Background, ${tint}); }
.ace_editor.ace_autocomplete .ace_completion-highlight { color: ${accentText}; text-shadow: none; font-weight: bold; }
.ace_editor.ace_autocomplete .ace_completion-meta { color: ${muted}; opacity: 1; font-family: ${font}; }
.ace_tooltip { max-width: min(32rem, 90vw); padding: .375rem .5rem; border: 1px solid ${line}; border-radius: .375rem; font: .8125rem/1.4 ${font};
	color: var(--sapTextColor, #1d2d3e); background: var(--sapList_Background, #fff); background-image: none; box-shadow: var(--sapContent_Shadow1, 0 2px 8px rgba(0, 0, 0, .15)); white-space: normal; }
.sbx-hint { display: block; margin: .5rem .25rem; color: ${muted}; font-size: .8125rem; }

/* results */
.sbx-results { font: .875rem/1.4 ${font}; }
.sbx-group h4 { margin: .75rem 0 .25rem; font-size: .875rem; }
.sbx-group ul { margin: 0; padding: 0; list-style: none; }
.sbx-row { display: flex; align-items: flex-start; gap: .625rem; padding: .375rem 0; border-bottom: 1px solid ${line};
	scroll-margin: 1rem 0; }
.sbx-icon { flex: none; width: 1rem; margin-top: .1rem; text-align: center; font-size: 1rem; }
.sbx-Positive { color: ${positive}; } .sbx-Negative { color: ${negative}; } .sbx-Critical { color: var(--sapCriticalColor, #e76500); }
.sbx-Information { color: ${accent}; } .sbx-Neutral { color: ${muted}; }
.sbx-step { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: .25rem; white-space: normal; }
.sbx-step em { font-style: normal; color: ${accentText}; }
.sbx-ms { flex: none; color: ${muted}; font-size: .75rem; }
.sbx-error, .sbx-snippet { margin: 0; width: 100%; box-sizing: border-box; white-space: pre-wrap; font-family: ${mono}; font-size: .75rem;
	padding: .375rem .5rem; border-radius: .375rem; }
.sbx-error { color: var(--sapNegativeTextColor, #a00); background: color-mix(in srgb, ${negative} 8%, transparent); }
.sbx-snippet { background: ${surface}; }
.sbx-copy { border: 0; padding: .25rem .5rem; border-radius: .375rem; cursor: pointer; font: .8125rem ${font}; color: ${accentText}; background: ${tint}; }

/* the step builder and the step reference */
.sbx-builder { margin-top: .75rem; }
.pg-builder { gap: .5rem .75rem; }
.pg-field { flex: 1 1 11rem; min-width: 0; }
.pg-out { gap: .5rem; margin-top: .75rem; }
.pg-preview { flex: 1; min-width: 12rem; font-family: ${mono}; font-size: .8125rem; padding: .375rem .5rem; border-radius: .375rem; background: ${tint}; }
.pg-preview.pg-problem { background: none; color: ${muted}; font-family: ${font}; }
.pg-reference { font: .875rem/1.45 ${font}; color: var(--sapTextColor, #1d2d3e); }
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
