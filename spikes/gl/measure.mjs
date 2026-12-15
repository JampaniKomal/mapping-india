// Spike 1 measurement: frame times while scrubbing the timeline and while zooming,
// on a desktop viewport and on a phone viewport with the CPU slowed 4x (a stand-in for a cheap Android).
// Usage: node spikes/gl/measure.mjs [--swiftshader]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { startServer } from "../../scripts/serve.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const shots = join(here, "shots");
mkdirSync(shots, { recursive: true });
const software = process.argv.includes("--swiftshader");

const server = await startServer(root, 5199);
const browser = await chromium.launch({
  channel: "chrome", // the installed Google Chrome (new headless mode = the real browser)
  headless: true,
  args: software ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"],
});

const profiles = [
  { name: "desktop", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, cpu: 1 },
  { name: "phone-4x-cpu", viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, cpu: 4, isMobile: true, hasTouch: true },
];
const results = { software, runs: [] };

for (const mode of ["swap", "state"]) for (const p of profiles) {
  const ctx = await browser.newContext({ viewport: p.viewport, deviceScaleFactor: p.deviceScaleFactor, isMobile: p.isMobile, hasTouch: p.hasTouch });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  const cdp = await ctx.newCDPSession(page);
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:5199/spikes/gl/?year=400&scripts=1&mode=${mode}`);
  await page.waitForFunction(() => window.spike && document.querySelectorAll(".lbl").length > 0, null, { timeout: 30000 });
  const loadMs = Date.now() - t0;
  await page.waitForTimeout(800);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });

  const run = { mode, profile: p.name, loadMs, renderer: await page.evaluate(() => spike.renderer()) };
  run.idle = await page.evaluate(() => spike.idle(2000));
  await page.evaluate(() => spike.js());
  run.scrub = await page.evaluate(() => spike.scrub(6000, 120));
  run.scrubJs = await page.evaluate(() => spike.js());
  // second scrub at a calmer speed (a person dragging slowly)
  run.scrubSlow = await page.evaluate(() => spike.scrub(6000, 30));
  await page.waitForTimeout(600);
  run.overlapsAfterScrub = await page.evaluate(() => spike.labelOverlaps());
  run.zoom = await page.evaluate(() => spike.zoom(4000));
  await page.waitForTimeout(800);
  run.overlapsAfterZoom = await page.evaluate(() => spike.labelOverlaps());
  run.collideMs = await page.evaluate(() => spike.collideMs());

  // screenshots at fixed years (all-zoomed-out view), throttling off
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await page.evaluate(() => map.jumpTo({ center: [80, 22], zoom: map.getZoom() }));
  for (const y of [1, 150, 400, 600]) {
    await page.evaluate((y) => { map.fitBounds(innerWidth / innerHeight < 0.8 ? [[70, 6], [90, 35]] : [[61, 5], [97, 36.5]], { padding: 20, duration: 0 }); spike.setYear(y, false); }, y);
    await page.waitForTimeout(700);
    run[`overlaps_${y}`] = await page.evaluate(() => spike.labelOverlaps());
    run[`labels_${y}`] = await page.evaluate(() => spike.labelsShown());
    await page.screenshot({ path: join(shots, `${mode}-${p.name}-${y}.png`) });
  }
  run.errors = errors;
  results.runs.push(run);
  console.log(JSON.stringify(run, null, 1));
  await ctx.close();
}

writeFileSync(join(here, `results${software ? "-swiftshader" : ""}.json`), JSON.stringify(results, null, 2));
await browser.close();
server.close();
