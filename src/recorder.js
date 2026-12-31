// Recording: what the user does in the app becomes steps.
//
// Clicks are held back for a moment: the element is named first (ui5-playwright-gherkin/record),
// while the page still looks the way the user saw it, then the click is done by the same driver
// the runs use, so the recording replays. Typing stays native; a changed field becomes a write
// step before the next click, key or check. Right-click (on a phone: press and hold) offers checks.

import { countCheck, describe as describeElement, toSteps, watchFrameData } from "ui5-playwright-gherkin/record";
import { newPage, world } from "./engine.js";

const TARGET = "data-ui5g-target";
const EDITABLE = "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([readonly]), textarea, [contenteditable=true]";
const HOVERABLE = "button, a[href], input, textarea, [role=button], [role=link], [role=tab], [role=checkbox], [role=radio], " +
	"[role=switch], [role=combobox], [role=option], [role=menuitem], [role=row], [role=listitem], [role=gridcell], [role=heading]";

/**
 * @param {object} options
 * @param {ReturnType<import("./viewer.js").createViewer>} options.viewer  the app's frame and its box
 * @param {string} options.appUrl
 * @param {Record<string, string>} options.sites
 * @param {string} options.before  the feature so far: the new scenario goes after it
 * @param {string} options.scenarioName
 * @param {string} [options.site]  the site the recording starts at (its first step), if the feature does not open one
 * @param {(text: string) => void} options.onText  the feature with the scenario so far
 * @param {(message: string) => void} options.toast
 * @param {(steps: string[], x: number, y: number) => Promise<string | null>} options.offerChecks  the check the user picked
 * @param {(busy: boolean) => void} [options.onBusy]
 * @param {{ cannotName: string, cannotNameHover: string }} options.text
 * @param {boolean} [options.data]  also record the OData data the app reads (for a mock server): stop() returns it
 */
export async function startRecording({ viewer, appUrl, sites, before, scenarioName, site, onText, toast, offerChecks, onBusy = () => {}, text,
	data = false }) {
	const { frame } = viewer;
	const page = newPage({ frame, appUrl });
	const watching = data ? watchFrameData(frame) : null; // before the app loads: its manifest and $metadata
	await page.goto(appUrl); // a fresh start, like a scenario's first step
	const rec = { page, ui5: world(page, { sites }).ui5, doc: frame.contentDocument, interactions: [], queue: Promise.resolve(),
		values: new Map(), typed: new Set(), appTouched: 0, busy: false, checksOpen: false };
	if (site) rec.interactions.push({ kind: "open", site });
	let previews = new WeakMap(); // control -> the step it would record, while the page is unchanged
	let active = true;

	const render = () => {
		const lines = toSteps(rec.interactions).map((line) => `    ${line}`);
		onText(`${before}\n  Scenario: ${scenarioName}\n${lines.join("\n")}${lines.length ? "\n" : ""}`);
		previews = new WeakMap(); // the page changed: names may too
	};
	// While a click is named and done, the recorder is busy, so the user waits before typing on.
	let pending = 0;
	const enqueue = (work) => {
		pending++;
		onBusy(true);
		rec.queue = rec.queue.then(async () => {
			if (!active) return;
			rec.busy = true;
			try {
				await work();
			} catch (error) {
				toast(error.message);
			} finally {
				rec.busy = false;
				if (--pending === 0) onBusy(false);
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
			const label = option ? option.innerText.replace(/\s+/g, " ").trim() : seen.facts.names[0];
			rec.interactions.push({ kind: "press", target: seen?.text ?? `the option "${label}"`, role: option ? "option" : role, field, text: label });
			render();
		} else {
			toast(text.cannotName);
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
			toast(text.cannotName);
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
		rec.checksOpen = true;
		const picked = await offerChecks(steps, x, y).finally(() => { rec.checksOpen = false; });
		if (picked && active) {
			rec.interactions.push({ kind: "check", step: picked });
			render();
		}
	};

	const attach = (doc) => {
		// the user's own input only (trusted); the replayed clicks are synthetic and pass through
		const live = (e) => active && e.isTrusted;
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
		// touchstart is hidden from the app but not cancelled: cancelling it would block scrolling.
		// Moving the finger is scrolling; pressing and holding offers checks, like a right-click.
		let touch = null;
		const onTouchStart = (e) => {
			touch = null;
			if (live(e) && e.target.closest?.(EDITABLE)) rec.appTouched = Date.now();
			if (!live(e) || e.target.closest?.(EDITABLE)) return;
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
			touched = Date.now();
			if (!current.long) enqueue(() => onPress(current.target));
		};
		const onTouchCancel = () => {
			if (touch) clearTimeout(touch.timer);
			touch = null;
		};
		// pressing and holding should not select text or open the browser's own menu
		const style = doc.documentElement.style;
		const kept = { userSelect: style.webkitUserSelect, callout: style.webkitTouchCallout };
		style.webkitUserSelect = "none";
		style.webkitTouchCallout = "none";
		const onFocus = (e) => { if (live(e) && e.target.matches?.(EDITABLE) && !rec.values.has(e.target)) rec.values.set(e.target, e.target.value); };
		const onInput = (e) => { if (live(e) && e.target.matches?.(EDITABLE)) rec.typed.add(e.target); };
		const onChange = (e) => { if (live(e) && e.target.matches?.(EDITABLE)) enqueue(flushTyping); };
		const onKey = (e) => {
			if (!live(e) || rec.checksOpen || !["Enter", "Escape"].includes(e.key)) return; // not: closing the check menu
			enqueue(async () => {
				await flushTyping();
				rec.interactions.push({ kind: "key", key: e.key });
				render();
			});
		};
		const onMenu = (e) => {
			if (!active) return;
			e.preventDefault();
			e.stopImmediatePropagation();
			if (Date.now() - touched < 1000) return; // Android's long-press menu: the hold already offered checks
			enqueue(() => onCheck(e.target, e.clientX, e.clientY));
		};
		// Hovering shows the step a click would record, named like the click will be (when the
		// recorder is idle: naming takes a moment, and clicks go first).
		let hovered = null;
		let hoverTimer = 0;
		const onHover = (e) => {
			const control = e.target.closest?.(HOVERABLE);
			if (!active || rec.busy || !control || control === hovered) return;
			// a tap's mouseover is no hover (and naming the field just tapped would take its focus)
			if (Date.now() - Math.max(touched, rec.appTouched) < 1000 || touch) return;
			hovered = control;
			if (previews.has(control)) {
				viewer.hover(control, previews.get(control) ?? null, text.cannotNameHover);
				return;
			}
			viewer.hover(control, "…", text.cannotNameHover);
			clearTimeout(hoverTimer);
			hoverTimer = setTimeout(() => {
				if (!active || pending || hovered !== control) return;
				rec.queue = rec.queue.then(async () => {
					if (!active || hovered !== control) return;
					const label = await previewOf(control);
					previews.set(control, label);
					if (hovered === control && !rec.busy) viewer.hover(control, label ?? null, text.cannotNameHover);
				});
			}, 150);
		};
		const win = doc.defaultView;
		for (const type of types) doc.addEventListener(type, hold, true);
		// on the window: it sees a touch before the app's own listeners on the document do (UI5's are
		// registered first), so a hidden touch is hidden from all of them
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
			viewer.hideBox();
		};
		doc.addEventListener("mouseout", onLeave, true);
		return () => {
			for (const type of types) doc.removeEventListener(type, hold, true);
			onTouchCancel();
			win.removeEventListener("touchstart", onTouchStart, true);
			win.removeEventListener("touchmove", onTouchMove, true);
			win.removeEventListener("touchend", onTouchEnd, true);
			win.removeEventListener("touchcancel", onTouchCancel, true);
			style.webkitUserSelect = kept.userSelect;
			style.webkitTouchCallout = kept.callout;
			doc.removeEventListener("focusin", onFocus, true);
			doc.removeEventListener("input", onInput, true);
			doc.removeEventListener("change", onChange, true);
			doc.removeEventListener("keydown", onKey, true);
			doc.removeEventListener("contextmenu", onMenu, true);
			doc.removeEventListener("mouseover", onHover, true);
			doc.removeEventListener("mouseout", onLeave, true);
		};
	};

	let off = attach(rec.doc);
	// a new page in the app (a link, a reload): keep recording there
	const onLoad = () => {
		if (active && frame.contentDocument && frame.contentDocument !== rec.doc) {
			off();
			rec.doc = frame.contentDocument;
			off = attach(rec.doc);
		}
	};
	frame.addEventListener("load", onLoad);
	render();

	return {
		/**
		 * Stops recording: what is still being named or typed is added first.
		 * @returns {Promise<{ data: { services: object[] } | null }>}  the data the app read (option `data`)
		 */
		async stop() {
			await rec.queue;
			await flushTyping().catch(() => {}); // a field still being typed into
			active = false;
			off();
			frame.removeEventListener("load", onLoad);
			viewer.hideBox();
			return { data: await watching?.finish() ?? null };
		}
	};
}
