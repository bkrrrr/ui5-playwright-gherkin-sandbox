// A static file server: `node scripts/serve.js [dir] [port] [prefix]`. With a prefix (as GitHub
// Pages serves a project: /<repo>/), only URLs under it exist, so an absolute URL in the demo fails.

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const dir = resolve(process.argv[2] ?? "dist");
const port = Number(process.argv[3] ?? process.env.PORT ?? 4174);
const prefix = `/${(process.argv[4] ?? "").replace(/^\/|\/$/g, "")}/`.replace("//", "/");

const TYPES = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json",
	".svg": "image/svg+xml",
	".woff2": "font/woff2",
	".woff": "font/woff",
	".xml": "application/xml",
	".properties": "text/plain; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
	".feature": "text/plain; charset=utf-8"
};

createServer(async (request, response) => {
	const pathname = decodeURIComponent(new URL(request.url, "http://x").pathname);
	if (pathname === prefix.slice(0, -1)) {
		response.writeHead(301, { location: prefix }).end();
		return;
	}
	if (!pathname.startsWith(prefix)) {
		response.writeHead(404, { "content-type": "text/plain" }).end("Not found");
		return;
	}
	let file = join(dir, normalize(pathname.slice(prefix.length - 1)));
	if (!file.startsWith(dir)) {
		response.writeHead(403).end();
		return;
	}
	try {
		if ((await stat(file)).isDirectory()) file = join(file, "index.html");
		const body = await readFile(file);
		response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }).end(body);
	} catch {
		response.writeHead(404, { "content-type": "text/plain" }).end("Not found");
	}
}).listen(port, () => console.log(`Serving ${dir} at http://localhost:${port}${prefix}`));
