// node scripts/snapshot.mjs --data atlas-e3.json --years 1300,1335,1400 [--tag e3] [--size 1600x1000]
//   [--view 68,8,98,37]   optional lon/lat box to zoom to (west,south,east,north)
// Screenshots the map (video layout: year, legend, caption) to out/snapshots/<tag>-<year>.png
// so you can look at borders without a browser. Build the data file first.
import { mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { chromium } from "playwright";
import { startServer } from "./serve.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const dataFile = opt("data", "atlas.json");
const years = opt("years", "").split(",").filter(Boolean).map(Number);
const tag = opt("tag", dataFile.replace(/\.json$/, ""));
const [width, height] = opt("size", "1600x1000").split("x").map(Number);
const view = opt("view", "");
if (!years.length) { console.error("Give --years 700,800,..."); process.exit(1); }
if (!existsSync(join(root, "site", "data", dataFile))) { console.error(`site/data/${dataFile} missing; build it first`); process.exit(1); }

const outDir = join(root, "out", "snapshots");
mkdirSync(outDir, { recursive: true });

async function launch() {
  for (const t of [{}, { channel: "chrome" }, { channel: "msedge" }]) {
    try { return await chromium.launch(t); } catch { /* next */ }
  }
  throw new Error("No browser found");
}

const server = await startServer(join(root, "site"), 0);
const port = server.address().port;
const browser = await launch();
const page = await browser.newPage({ viewport: { width, height } });
const q = new URLSearchParams({ video: "1", data: dataFile, year: String(years[0]) });
if (view) q.set("view", view);
await page.goto(`http://127.0.0.1:${port}/?${q}`, { waitUntil: "networkidle" });
await page.evaluate(() => window.atlasReady);
await page.evaluate(() => document.fonts.ready);
for (const y of years) {
  await page.evaluate((yy) => window.atlasApi.setYear(yy), y);
  await page.waitForTimeout(250);
  const file = join(outDir, `${tag}-${y}.png`);
  await page.screenshot({ path: file });
  console.log(file);
}
await browser.close();
server.close();
