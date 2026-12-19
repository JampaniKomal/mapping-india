// The new MapLibre site (PLAN phase 3). Source in web/, built into site/gl/, which the old site
// opens with ?engine=gl until step 3.6 makes it the default.
//   npm run dev:gl     dev server at http://localhost:5175 (run `npm run build -- --staging` first)
//   npm run build:web  writes site/gl/
// The app reads its data from ../data/ next to its own folder, so the same build works at
// /gl/ locally and on GitHub Pages. The dev server serves site/data/ at /data/ to match.
import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, normalize, sep } from "node:path";

const siteData = fileURLToPath(new URL("./site/data/", import.meta.url));

function serveSiteData(): Plugin {
  return {
    name: "serve-site-data",
    configureServer(server) {
      server.middlewares.use("/data", async (req, res, next) => {
        const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
        const file = normalize(join(siteData, path));
        if (!file.startsWith(siteData.replace(/[\\/]$/, "") + sep)) return next();
        try {
          const body = await readFile(file);
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-cache");
          res.end(body);
        } catch {
          next();
        }
      });
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL("./web/", import.meta.url)), // so it runs from any folder
  base: "./",
  plugins: [svelte(), serveSiteData()],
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
