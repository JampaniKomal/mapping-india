// The site (PLAN phase 3). Source in web/, built into site/ beside the folders that are not built
// by Vite: data/ (npm run build), basemap/ and fonts/ (committed).
//   npm run dev        dev server at http://localhost:5175 (run `npm run build` first)
//   npm run build:web  writes site/index.html and site/assets/ (and nothing else in site/)
// Every path is relative (base "./"), so the same build works at / locally and at /mapping-india/
// on GitHub Pages. The dev server serves site/data, site/basemap and site/fonts at /data/,
// /basemap/ and /fonts/ to match.
import { defineConfig, type Plugin } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { appendFile, readFile, readdir, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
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

// site/ also holds data/, basemap/ and fonts/, so Vite must not empty it. This clears only what the
// last build and `npm run build:share` wrote, so old hashed files do not pile up in site/assets/ and
// no share page points at a bundle that is gone.
function clearLastBuild(): Plugin {
  return {
    name: "clear-last-build",
    apply: "build",
    async buildStart() {
      for (const f of ["assets", "share", "index.html", "404.html", "count.html", "sw.js", "sitemap.xml"]) await rm(join(site, f), { recursive: true, force: true });
      for (const f of await readdir(site)) if (/^\d+$/.test(f)) await rm(join(site, f), { recursive: true, force: true });
    },
  };
}

/** Every file under a folder, as paths relative to it. */
async function walk(dir: string, sub = ""): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(join(dir, sub), { withFileTypes: true }))
    out.push(...(e.isDirectory() ? await walk(dir, join(sub, e.name)) : [join(sub, e.name)]));
  return out.sort();
}

// The service worker (web/sw.js) with its two cache versions filled in: one from the bundle's file
// names (they carry content hashes), one from the content of site/basemap/ and site/fonts/. And with the
// list of files the map needs without a network.
function serviceWorker(): Plugin {
  return {
    name: "service-worker",
    apply: "build",
    async generateBundle(_, bundle) {
      const hash = (parts: (string | Buffer)[]) => {
        const h = createHash("sha256");
        for (const p of parts) h.update(p);
        return h.digest("hex").slice(0, 12);
      };
      const files: (string | Buffer)[] = [];
      for (const folder of ["basemap", "fonts"])
        for (const f of await walk(join(site, folder))) files.push(`${folder}/${f}`, await readFile(join(site, folder, f)));
      const needed = [
        ...Object.keys(bundle).filter((f) => /\.(m?js|css)$/.test(f)).sort(),
        ...["borders.json", "land.topo.json", "notes.json", "regions.topo.json"].map((f) => `data/atlas/${f}`),
        ...["basemap/lakes.json", "basemap/rivers.json"],
        ...["fonts.css", "fraunces-latin-opsz-normal.woff2", "inter-latin-wght-normal.woff2"].map((f) => `fonts/${f}`), // the two every visit reads
      ];
      const source = (await readFile(fileURLToPath(new URL("./web/sw.js", import.meta.url)), "utf8"))
        .replace("__APP_VERSION__", hash(Object.keys(bundle).sort()))
        .replace("__FILES_VERSION__", hash(files))
        .replace("/* __NEEDED__ */ []", JSON.stringify(needed));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

// MapLibre arrives with smaller libraries already inside it, which Vite's list of licences does not see. Its source
// maps name them, so their licence texts are added from there.
function licencesInsideMapLibre(): Plugin {
  return {
    name: "licences-inside-maplibre",
    apply: "build",
    async writeBundle() {
      const modules = fileURLToPath(new URL("./node_modules/", import.meta.url));
      const maplibre = join(modules, "maplibre-gl");
      const names = new Set<string>();
      for (const file of ["maplibre-gl.mjs.map", "maplibre-gl-worker.mjs.map"]) {
        const { sources } = JSON.parse(await readFile(join(maplibre, "dist", file), "utf8")) as { sources: string[] };
        for (const s of sources) {
          const name = s.split("node_modules/").at(-1)!.match(/^(@[^/]+\/)?[^/]+/)?.[0];
          if (s.includes("node_modules/") && name) names.add(name);
        }
      }
      if (names.size < 10) this.error(`only ${names.size} libraries found inside MapLibre: have its source maps changed?`);
      let text = "";
      for (const name of [...names].sort()) {
        // its own copy, if it needs another version than the rest
        const dir = await readdir(join(maplibre, "node_modules", name)).then(() => join(maplibre, "node_modules", name), () => join(modules, name));
        const { version, license } = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
        const file = (await readdir(dir)).find((f) => /^licen[cs]e/i.test(f));
        const readme = async () => (await readFile(join(dir, "README.md"), "utf8")).match(/^#+ *Licen[cs]e[\s\S]*/im)?.[0].replace(/^#.*\n/, "");
        const words = file ? await readFile(join(dir, file), "utf8") : await readme();
        if (!words) this.error(`no licence text found for ${name}`);
        text += `\n## ${name} - ${version} (${license}), inside maplibre-gl\n\n${words.trim()}\n`;
      }
      await appendFile(join(site, "assets", "licences.txt"), text);
    },
  };
}

// The page for addresses that do not exist (web/404.html), with the site's address filled in.
function notFoundPage(): Plugin {
  return {
    name: "not-found-page",
    apply: "build",
    async generateBundle() {
      const { homepage } = JSON.parse(await readFile(fileURLToPath(new URL("./package.json", import.meta.url)), "utf8"));
      const page = await readFile(fileURLToPath(new URL("./web/404.html", import.meta.url)), "utf8");
      this.emitFile({ type: "asset", fileName: "404.html", source: page.replace("__HOME__", homepage) });
    },
  };
}

// The visit counter's page (web/count.html), as it is.
function countPage(): Plugin {
  return {
    name: "count-page",
    apply: "build",
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: "count.html", source: await readFile(fileURLToPath(new URL("./web/count.html", import.meta.url)), "utf8") });
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL("./web/", import.meta.url)), // so it runs from any folder
  base: "./",
  plugins: [svelte(), serveSiteFolders(), clearLastBuild(), serviceWorker(), notFoundPage(), countPage(), licencesInsideMapLibre()],
  server: { port: 5175, strictPort: true },
  build: {
    outDir: "../site",
    emptyOutDir: false,
    target: "es2022",
    // The licence texts of every library in the bundle, which they ask to go with it (About links here).
    license: { fileName: "assets/licences.txt" },
    // MapLibre (about 280 KB gzip) gets its own file: it changes rarely, so browsers keep it cached
    // while our code changes, and the size budget counts the rest on its own.
    chunkSizeWarningLimit: 1100,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: "maplibre", test: /node_modules[\\/]maplibre-gl/ }] } } },
  },
});
