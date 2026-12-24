// npm run budgets — checks the new site's download sizes against the limits in docs/SITE.md:
//   1. the app before the map engine: everything the page loads except MapLibre (HTML, our JS and
//      CSS, fonts.css, the two Latin font files, and the biggest poster any page shows; before
//      `npm run build:share` made them, the most a poster may have) ≤ 250 KB;
//   2. the map data it starts with (districts, land, and the whole timeline) ≤ 300 KB;
//   3. the notes and sources, which load after the map has drawn, ≤ 300 KB.
// Sizes are what a browser downloads: text files gzipped (as GitHub Pages sends them), fonts and
// images as they are (already compressed). Other first-load files are listed for information.
// Run it after `npm run build` and `npm run build:web`. Exits 1 if a budget is broken.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { isMain } from "./lib/main.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "site");
const KB = 1024;
/** The most a poster may have; `npm run build:share` makes them no bigger. */
export const POSTER_MAX = 80 * KB;

/** What a browser downloads for this file, in bytes. */
export function wireSize(file) {
  const body = readFileSync(file);
  return /\.(woff2|webp|png|jpg)$/.test(file) ? body.length : gzipSync(body).length;
}

/** The files the built page loads before the map engine, and the engine's own files. */
export function startFiles(siteDir) {
  const html = readFileSync(join(siteDir, "index.html"), "utf8");
  // The tab icon is written into the page itself (data:), so it is no file of its own.
  const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="(?!data:)([^"]+)"/g)].map((m) => join(siteDir, m[1]));
  const engine = refs.filter((f) => /maplibre/.test(f));
  // MapLibre starts its worker from its own chunk, so it counts as the engine too.
  for (const f of readdirSync(join(siteDir, "assets"))) if (/^maplibre-gl-worker/.test(f)) engine.push(join(siteDir, "assets", f));
  const app = [join(siteDir, "index.html"), ...refs.filter((f) => !/maplibre/.test(f))];
  const fontsCss = app.find((f) => f.endsWith("fonts.css"));
  if (fontsCss) {
    // The Latin files always load; the Latin Extended ones only for letters such as ā (unicode-range).
    for (const m of readFileSync(fontsCss, "utf8").matchAll(/url\(([^)]+)\)[^}]*unicode-range: U\+0000-/g))
      app.push(join(dirname(fontsCss), m[1]));
  }
  // A page shows one poster (wide or tall); count the biggest of all, the worst page.
  const share = join(siteDir, "share");
  const posters = existsSync(share) ? readdirSync(share).filter((f) => /-(wide|tall)\.webp$/.test(f)) : [];
  if (posters.length) app.push(posters.map((f) => join(share, f)).reduce((a, b) => (wireSize(b) > wireSize(a) ? b : a)));
  return { app, engine };
}

/** Each budget's result: { name, kb, limit, ok, files }. */
export function checkBudgets(siteDir) {
  const { app } = startFiles(siteDir);
  const sum = (files) => files.reduce((s, f) => s + wireSize(f), 0) / KB;
  const poster = app.some((f) => /-(wide|tall)\.webp$/.test(f)) ? 0 : POSTER_MAX / KB; // so a pull request is judged like the published site
  const results = [{ name: "app before the map engine", kb: sum(app) + poster, limit: 250, files: app }];
  const data = (names) => names.map((f) => join(siteDir, "data", "atlas", f)).filter(existsSync);
  const start = data(["regions.topo.json", "land.topo.json", "borders.json"]), notes = data(["notes.json"]);
  if (start.length) results.push({ name: "map data at the start", kb: sum(start), limit: 300, files: start });
  if (notes.length) results.push({ name: "notes and sources", kb: sum(notes), limit: 300, files: notes });
  return results.map((r) => ({ ...r, ok: r.kb <= r.limit }));
}

if (isMain(import.meta.url)) {
  if (!existsSync(join(site, "index.html"))) {
    console.error("site/index.html is missing: run `npm run build` and `npm run build:web` first.");
    process.exit(1);
  }
  const results = checkBudgets(site);
  if (results.length < 2) {
    console.error("No data in site/data/atlas/: run `npm run build` first.");
    process.exit(1);
  }
  const fmt = (kb) => `${kb.toFixed(1)} KB`;
  console.log("Budget                          Size        Limit     ");
  for (const r of results)
    console.log(`${r.ok ? "ok  " : "OVER"} ${r.name.padEnd(28)} ${fmt(r.kb).padStart(9)}   ${String(r.limit).padStart(4)} KB`);

  // For information: the rest of a first visit.
  const { app, engine } = startFiles(site);
  console.log("\nIn the app budget:");
  for (const f of app) console.log(`  ${relative(site, f).split("\\").join("/").padEnd(48)} ${fmt(wireSize(f) / KB).padStart(9)}`);
  const info = (label, files) =>
    console.log(`${label.padEnd(36)} ${fmt(files.reduce((s, f) => s + wireSize(f), 0) / KB).padStart(9)}`);
  console.log("\nAlso loaded on a first visit (no budget here):");
  info("  the map engine (MapLibre JS + CSS)", engine.filter((f) => !/worker/.test(f)));
  info("  its worker", engine.filter((f) => /worker/.test(f)));
  info("  rivers and lakes", ["rivers.json", "lakes.json"].map((f) => join(site, "basemap", f)));
  console.log("  relief tiles: about 250 KB on a phone, 360 KB on a desktop");

  const over = results.filter((r) => !r.ok);
  if (over.length) {
    console.error(`\n${over.length} budget(s) broken: ${over.map((r) => r.name).join(", ")}.`);
    process.exit(1);
  }
  console.log("\nAll budgets met.");
}
