// node scripts/snapshot.mjs --years 1300,1335,1400 [--data e3-draft] [--tag e3] [--size 1600x1000]
//   [--view 68,8,98,37]   optional lon/lat box to zoom to (west,south,east,north)
//   [--map-only]          hide the title, panel and timeline
// Photographs the site at each year to out/snapshots/<tag>-<year>.png, so you can look at borders
// without opening a browser. `--data` names the folder in site/data/ (default `atlas`); build it
// first with `node scripts/build.mjs --era e3 --out e3-draft`, and the site with `npm run build:web`.
import { mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { startServer } from "./serve.mjs";
import { launchChrome, settle } from "./lib/browser.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const folder = opt("data", "atlas");
const years = opt("years", "").split(",").filter(Boolean).map(Number);
const tag = opt("tag", folder);
const [width, height] = opt("size", "1600x1000").split("x").map(Number);
const view = opt("view", "");
if (!years.length || years.some((y) => !Number.isInteger(y))) {
  console.error("Give --years 700,800,...");
  process.exit(1);
}
if (!/^[\w-]+$/.test(folder) || !existsSync(join(root, "site", "data", folder, "borders.json"))) {
  console.error(`site/data/${folder}/ missing: build it first (node scripts/build.mjs --era <era> --out ${folder})`);
  process.exit(1);
}
if (!existsSync(join(root, "site", "index.html"))) {
  console.error("site/index.html missing: run `npm run build:web` first");
  process.exit(1);
}

const outDir = join(root, "out", "snapshots");
mkdirSync(outDir, { recursive: true });

const server = await startServer(join(root, "site"), 0);
const browser = await launchChrome();
try {
  const page = await browser.newPage({ viewport: { width, height } });
  for (const y of years) {
    // a fresh page per year, so the timeline, the panel and the map all show that year
    const q = new URLSearchParams({ year: String(y) });
    if (folder !== "atlas") q.set("data", folder);
    if (view) q.set("view", view);
    await page.goto(`http://127.0.0.1:${server.address().port}/?${q}`);
    if (args.includes("--map-only")) await page.addStyleTag({ content: "#app > :not(.map) { display: none !important; }" });
    await settle(page);
    const file = join(outDir, `${tag}-${y}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
} finally {
  await browser.close();
  server.close();
}
