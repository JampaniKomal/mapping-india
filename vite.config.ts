// The new MapLibre site (PLAN phase 3). Source in web/, built into site/gl/, which the old site
// opens with ?engine=gl until step 3.6 makes it the default.
//   npm run dev:gl     dev server at http://localhost:5175 (run `npm run build -- --staging` first)
//   npm run build:web  writes site/gl/
// The app reads its data from ../data/, the relief tiles and water from ../basemap/ and the fonts
// from ../fonts/, all next to its own folder, so the same build works at /gl/ locally and on GitHub
// Pages, and the old site shares the same files. The dev server serves those three site/ folders
// at /data/, /basemap/ and /fonts/ to match.
import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { extname, join, normalize, sep } from "node:path";

const site = fileURLToPath(new URL("./site/", import.meta.url));
const TYPES: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".css": "text/css; charset=utf-8",
};

function serveSiteFolders(): Plugin {
  return {
    name: "serve-site-folders",
    configureServer(server) {
      for (const folder of ["data", "basemap", "fonts"]) {
        const base = join(site, folder);
        server.middlewares.use(`/${folder}`, async (req, res, next) => {
          const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
          const file = normalize(join(base, path));
          const type = TYPES[extname(file)];
          if (!file.startsWith(base + sep) || !type) return next();
          try {
            const body = await readFile(file);
            res.setHeader("Content-Type", type);
            res.setHeader("Cache-Control", "no-cache");
            res.end(body);
          } catch {
            next();
          }
        });
      }
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL("./web/", import.meta.url)), // so it runs from any folder
  base: "./",
  plugins: [svelte(), serveSiteFolders()],
  server: { port: 5175, strictPort: true },
  build: {
    outDir: "../site/gl",
    emptyOutDir: true,
    target: "es2022",
    // MapLibre (about 280 KB gzip) gets its own file: it changes rarely, so browsers keep it cached
    // while our code changes, and the size budget (PLAN 3.5) counts the rest on its own.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: "maplibre", test: /node_modules[\\/]maplibre-gl/ }] } } },
  },
});
