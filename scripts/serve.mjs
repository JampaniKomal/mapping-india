// npm run serve — tiny static server for site/ (no dependencies). PORT env var, default 5173.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, normalize, extname, sep } from "node:path";
import { isMain } from "./lib/main.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".geojson": "application/geo+json", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".mp4": "video/mp4",
};

export function startServer(siteDir, port = 5173) {
  const server = createServer(async (req, res) => {
    let path;
    try {
      path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    } catch {
      res.writeHead(400, { "Content-Type": "text/plain" }).end("Bad request");
      return;
    }
    const file = normalize(join(siteDir, path.endsWith("/") ? path + "index.html" : path));
    if (!file.startsWith(siteDir + sep) && file !== siteDir) { res.writeHead(403).end(); return; }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
      res.end(body);
    } catch {
      // GitHub Pages answers a wrong address with the site's own 404.html
      const page = await readFile(join(siteDir, "404.html")).catch(() => null);
      res.writeHead(404, { "Content-Type": page ? TYPES[".html"] : "text/plain" }).end(page ?? "Not found");
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (isMain(import.meta.url)) {
  const site = join(dirname(fileURLToPath(import.meta.url)), "..", "site");
  const port = Number(process.env.PORT) || 5173;
  await startServer(site, port);
  console.log(`Serving site/ at http://localhost:${port}`);
}
