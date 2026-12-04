// Where the feature files are. The Features part reads and writes through a store:
//
//   { list(): Promise<string[]>, read(path): Promise<string>, write(path, text): Promise<void>,
//     remove(path): Promise<void> }        paths such as "features/products.feature"
//   optional: changes(): Promise<{ path, status }[]>, discard(path?): Promise<void>  (what differs from the start)
//
// browserStore keeps them in this browser (localStorage): the files it starts with, plus what was
// changed, added or removed here. A host (Abnamo) gives a store of its own: a Git host's files.

/**
 * @param {object} options
 * @param {Record<string, string>} options.files  path -> text: what there is at first
 * @param {string} [options.key]  the localStorage key for the changes (default "ui5-sandbox.files"); null: none kept
 * @param {Pick<Storage, "getItem" | "setItem">} [options.storage]
 */
export function browserStore({ files, key = "ui5-sandbox.files", storage = globalThis.localStorage }) {
	let changes = {};
	try { changes = key ? JSON.parse(storage?.getItem(key) ?? "{}") : {}; } catch { /* blocked or broken: start fresh */ }
	const keep = () => { try { if (key) storage?.setItem(key, JSON.stringify(changes)); } catch { /* full or blocked: changes live until reload */ } };
	const text = (path) => (path in changes ? changes[path] : files[path]);
	return {
		async list() {
			return [...new Set([...Object.keys(files), ...Object.keys(changes)])].filter((p) => text(p) != null).sort();
		},
		async read(path) {
			const found = text(path);
			if (found == null) throw new Error(`No file ${path}`);
			return found;
		},
		async write(path, value) {
			if (files[path] === value) delete changes[path];
			else changes[path] = value;
			keep();
		},
		async remove(path) {
			if (path in files) changes[path] = null;
			else delete changes[path];
			keep();
		},
		/** What differs from the files it started with: new, changed, deleted. */
		async changes() {
			return Object.keys(changes).sort().map((path) => ({ path, status: changes[path] == null ? "deleted" : path in files ? "changed" : "new" }));
		},
		/** Drops the changes to one file, or all. */
		async discard(path) {
			if (path) delete changes[path];
			else changes = {};
			keep();
		},
		/** Back to the files it started with. */
		async reset() {
			changes = {};
			keep();
		}
	};
}
