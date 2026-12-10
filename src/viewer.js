// The app under test in a frame, with an address bar, the step that runs and the box where a step
// acts. An OpenUI5 control (`control`) takes the place in a layout; the frame itself is not inside
// it, because OpenUI5 re-renders and moves controls, and a frame moved in the page reloads the app,
// which would end a run. It lies over the place instead, in the column of the FlexibleColumnLayout
// the place is in (else in the stage): in the same layer as its place, so scrolling and zooming move
// both alike. It goes into the page once, when its place is first drawn, and stays there.
//
// The frame fills the place. A step that sets a size ("Given I use a phone": the driver sets the
// frame's width and height) or a viewport given here renders the app at that size, scaled to fit.

import { ANIMATION_MODE, esc } from "./engine.js";
import { adoptStyles } from "./styles.js";
import { use } from "./ui5.js";

/**
 * @param {object} options
 * @param {string} options.appUrl  the app's first page (same origin as this page)
 * @param {HTMLElement} [options.stage]  where the frame lives when its place is in no column (default: document.body)
 * @param {{ width: number, height: number }} [options.viewport]  render the app at this size, scaled to fit
 * @param {{ appUnderTest?: string }} [options.text]
 */
export async function createViewer({ appUrl, stage = document.body, viewport, text = {} }) {
	const [HTML] = await use(["sap/ui/core/HTML"]);
	adoptStyles(stage.getRootNode());
	const label = text.appUnderTest ?? "App under test";

	const el = document.createElement("section");
	el.className = "sbx-viewer";
	el.setAttribute("aria-label", label);
	el.style.visibility = "hidden";
	el.innerHTML = `<div class="sbx-chrome"><span class="sbx-addr"></span><span class="sbx-now" hidden></span></div>
<div class="sbx-note" role="status" hidden></div>
<div class="sbx-viewport"><iframe title="${esc(label)}"></iframe><div class="sbx-box" hidden><span></span></div><span class="sbx-checks-opener"></span></div>`;
	const $ = (selector) => el.querySelector(selector);
	const frame = $("iframe");
	const port = $(".sbx-viewport");
	const box = $(".sbx-box");
	const addr = $(".sbx-addr");
	const now = $(".sbx-now");
	const note = $(".sbx-note");
	const opener = $(".sbx-checks-opener");

	const control = new HTML({ content: '<div class="sbx-viewer-spot"></div>', sanitizeContent: false });

	// over the control's place, every frame: a layout's columns slide and resize
	let last = "";
	let raf = 0;
	const follow = () => {
		raf = requestAnimationFrame(follow);
		const spot = control.getDomRef();
		if (spot?.isConnected) {
			const host = spot.closest(".sapFFCLColumn") ?? stage;
			// in once; again only when its column was drawn anew (the app reloads then, unavoidably)
			if (el.parentNode !== host) {
				if (getComputedStyle(host).position === "static") host.style.position = "relative";
				host.append(el);
				last = "";
			}
		}
		const host = el.parentNode;
		if (!host) return;
		const r = spot?.isConnected ? spot.getBoundingClientRect() : null;
		const s = host.getBoundingClientRect();
		// shown: a place with a size, and not inside something hidden (a tab or column not shown, UI5's preserve area)
		const shown = r && r.width > 0 && r.height > 0 && (spot.checkVisibility?.({ visibilityProperty: true }) ?? true);
		const place = shown
			? `${r.left - s.left - host.clientLeft + host.scrollLeft},${r.top - s.top - host.clientTop + host.scrollTop},${r.width},${r.height}`
			: "hidden";
		if (place === last) return;
		last = place;
		// hidden, not removed: the app keeps its size, so a run in the background still finds what it sees
		el.style.visibility = shown ? "" : "hidden";
		if (!shown) return;
		const [left, top, width, height] = place.split(",");
		Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
	};
	raf = requestAnimationFrame(follow);

	// the frame at a size of its own (a step's phone, the given viewport) is scaled to fit
	let scale = 1;
	const fit = () => {
		const w = frame.style.width.endsWith("px") ? parseFloat(frame.style.width) : 0;
		const h = frame.style.height.endsWith("px") ? parseFloat(frame.style.height) : 0;
		scale = w && h ? Math.min(port.clientWidth / w, port.clientHeight / h, 1) || 1 : 1;
		frame.style.transform = scale < 1 ? `scale(${scale})` : "";
		frame.classList.toggle("sbx-sized", Boolean(w && h));
	};
	if (viewport) Object.assign(frame.style, { width: `${viewport.width}px`, height: `${viewport.height}px` });
	const resized = new ResizeObserver(fit);
	resized.observe(port);
	const styled = new MutationObserver(fit);
	styled.observe(frame, { attributes: true, attributeFilter: ["style"] });
	fit();

	// The box over the app: where the step acts (accent colour), green when a check passed. It fades
	// shortly after the step, so it never stays over the app.
	let fade = 0;
	const hideBox = () => {
		clearTimeout(fade);
		box.classList.remove("sbx-fading");
		box.hidden = true;
	};
	/** The box's label stays inside the app: moved left at the right edge, below it at the top. */
	const placeLabel = () => {
		const span = box.firstChild;
		const width = port.clientWidth;
		span.style.maxWidth = `${width - 8}px`;
		span.style.left = `${Math.max(-box.offsetLeft + 4, Math.min(-2, width - box.offsetLeft - span.offsetWidth - 4))}px`;
		const below = box.offsetTop < span.offsetHeight + 4;
		span.style.bottom = below ? "auto" : "";
		span.style.top = below ? "calc(100% + 2px)" : "";
	};
	const around = (target) => {
		const r = target.getBoundingClientRect();
		Object.assign(box.style, {
			left: `${frame.offsetLeft + r.left * scale - 4}px`, top: `${frame.offsetTop + r.top * scale - 4}px`,
			width: `${r.width * scale + 8}px`, height: `${r.height * scale + 8}px`
		});
	};
	frame.addEventListener("load", () => {
		hideBox();
		frame.contentWindow?.addEventListener("scroll", hideBox, { passive: true });
		try { addr.textContent = new URL(frame.contentWindow.location.href).pathname; } catch { /* another origin */ }
	});
	// the app as a run opens it: without UI5's animations (a recording sees what a run will)
	const start = new URL(appUrl, document.baseURI);
	if (!start.searchParams.has("sap-ui-animation-mode")) {
		start.searchParams.set("sap-ui-animation-mode", ANIMATION_MODE);
	}
	frame.src = start.href;

	return {
		control,
		frame,
		element: el,
		/** Where a step acts (the driver's onAction), for `delay` ms and a moment after. */
		highlight({ element: target, label: text_, passed }, delay) {
			if (!delay || !target.isConnected) return;
			clearTimeout(fade);
			box.classList.remove("sbx-fading");
			fade = setTimeout(() => {
				box.classList.add("sbx-fading");
				fade = setTimeout(hideBox, 400);
			}, Math.max(delay, 300) + 600);
			around(target);
			box.dataset.passed = passed ? "yes" : "no";
			box.firstChild.textContent = text_;
			box.hidden = false;
			placeLabel();
		},
		/** While recording: the box over a control, with the step a click would record (null: none can). */
		hover(target, step, fallback) {
			clearTimeout(fade);
			box.classList.remove("sbx-fading");
			around(target);
			box.dataset.passed = step ? "yes" : "unnamed";
			box.firstChild.textContent = step ?? fallback;
			box.hidden = false;
			placeLabel();
		},
		hideBox,
		address(url) { addr.textContent = new URL(url, location.href).pathname; },
		/** The step that runs now, or null. */
		now(step) { now.hidden = !step; now.textContent = step ?? ""; },
		/** A note over the app (recording), or null. */
		note(message) { note.hidden = !message; note.textContent = message ?? ""; },
		busy(on) { el.dataset.recorder = on ? "busy" : "idle"; },
		/** An element at (x, y) of the app, to open a menu at. */
		opener(x, y) {
			Object.assign(opener.style, { left: `${frame.offsetLeft + x * scale}px`, top: `${frame.offsetTop + y * scale}px` });
			return opener;
		},
		destroy() {
			cancelAnimationFrame(raf);
			resized.disconnect();
			styled.disconnect();
			el.remove();
			control.destroy();
		}
	};
}
