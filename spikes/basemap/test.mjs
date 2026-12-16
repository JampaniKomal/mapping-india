// Spike 3 test: loads the basemap page in installed Chrome, measures what each view downloads,
// and takes screenshots of our Natural Earth relief next to today's Esri tiles.
//   node spikes/basemap/test.mjs
// Pass if: total tiles <= 100 MB, a phone view downloads <= 500 KB of basemap, no errors,
// and the screenshots look at least as good as Esri (judged by eye from shots/).
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { startServer } from "../../scripts/serve.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const results = {};
const ok = (name, pass, info = "") => { results[name] = { pass, info }; console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${info}`); };
mkdirSync(join(here, "shots"), { recursive: true });

// 1. total size of the tile set
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : files.push(p); } };
walk(join(here, "tiles", "relief"));
const totalMB = files.reduce((s, f) => s + statSync(f).size, 0) / 1024 / 1024;
ok("tile set ≤ 100 MB", totalMB <= 100, `${files.length} tiles, ${totalMB.toFixed(2)} MB`);

// what GitHub Pages would send for the vector files (it gzips JSON)
const gz = (p) => gzipSync(readFileSync(join(root, p))).length;
const vectorKB = (gz("spikes/basemap/data/rivers.geojson") + gz("spikes/basemap/data/lakes.geojson") + gz("data/basemap/land.geojson")) / 1024;

const server = await startServer(root, 5197);
const browser = await chromium.launch({ channel: "chrome" });
const views = {
  india: null, // the page's own start view
  himalaya: { center: [84.5, 27.5], zoom: 6 },
  deccan: { center: [77.5, 16.5], zoom: 7 },
  kashmir: { center: [74.8, 34.1], zoom: 8 },
};

async function run(label, ctxOpts) {
  const ctx = await browser.newContext(ctxOpts);
  for (const base of ["ne", "esri"]) {
    for (const [name, view] of Object.entries(views)) {
      if (base === "esri" && label === "phone") continue; // the look comparison is on desktop
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
      const tiles = [];
      page.on("response", async (r) => {
        if (/\/tiles\/relief\//.test(r.url())) { try { tiles.push((await r.body()).length); } catch {} }
      });
      // start the page directly at the view, so only that view's tiles are fetched
      await page.goto(`http://127.0.0.1:5197/spikes/basemap/?base=${base}`);
      await page.waitForFunction(() => window.spike);
      if (view) {
        tiles.length = 0;
        await page.evaluate((v) => spike.map.jumpTo(v), view);
      }
      await page.evaluate(() => new Promise((r) => (spike.map.loaded() && spike.map.areTilesLoaded() ? r() : spike.map.once("idle", r))));
      await page.waitForTimeout(400);
      const zoom = await page.evaluate(() => spike.map.getZoom());
      await page.screenshot({ path: join(here, "shots", `${label}-${name}-${base}.png`) });
      if (base === "ne") {
        const kb = tiles.reduce((s, b) => s + b, 0) / 1024;
        const pass = errors.length === 0 && (label !== "phone" || kb + vectorKB <= 500);
        ok(`${label} ${name} (z${zoom.toFixed(1)})`, pass,
          `${tiles.length} relief tiles = ${kb.toFixed(0)} KB${name === "india" ? ` + ${vectorKB.toFixed(0)} KB rivers/lakes/coast (gzip, once)` : ""}; errors: ${errors.join(" | ") || "none"}`);
      }
      await page.close();
    }
  }
  await ctx.close();
}

await run("desk", { viewport: { width: 1280, height: 800 } });
await run("phone", { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true });

writeFileSync(join(here, "results.json"), JSON.stringify(results, null, 2));
console.log("screenshots:", relative(root, join(here, "shots")));
await browser.close();
server.close();
