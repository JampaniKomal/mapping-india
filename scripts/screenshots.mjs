// npm run screenshots — photographs the built new site at fixed years and compares each picture with
// its saved baseline in tests/screenshots/, so a change that moves a border, drops a layer or breaks
// the panels shows up as a red X with a picture of what changed.
//   node scripts/screenshots.mjs             compare (exit 1 if any picture changed)
//   node scripts/screenshots.mjs --update    save the current pictures as the new baselines
//   node scripts/screenshots.mjs --only desk-400   one case
// Run it after `npm run build -- --staging` and `npm run build:web`. It uses the installed Chrome
// (Playwright's `channel: "chrome"`) with software WebGL (SwiftShader), so the map draws the same
// whatever the graphics card. Text is drawn by the operating system, so each platform keeps its own
// baselines (`<case>.win32.png`, `<case>.linux.png`). Pictures and difference images go to
// out/screenshots/: a difference image shows changed pixels in red over a faded copy.
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./serve.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "site");
const baselines = join(root, "tests", "screenshots");
const outDir = join(root, "out", "screenshots");

const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true };
/** The fixed views. Years from each part of e0; one selected state for the details panel; a phone. */
export const CASES = [
  { name: "desk-1", query: "year=1", context: DESK },
  { name: "desk-400", query: "year=400", context: DESK },
  { name: "desk-640", query: "year=640", context: DESK },
  { name: "desk-400-gupta", query: "year=400&state=gupta", context: DESK },
  { name: "phone-400", query: "year=400", context: PHONE },
];
// A pixel counts as changed when a colour channel moves by more than PIXEL; a picture fails when
// more than SHARE of its pixels changed (0.01%: about 100 pixels of a desktop picture, 30 of a phone
// one). Two runs on one machine give identical pictures, so the limit can be this tight: shifting
// one state by 40 km changed 0.45-1.1% of the pixels. The slack is for small differences between
// Chrome versions; if a Chrome update moves more than that, look at the pictures and run --update.
const PIXEL = 24;
const SHARE = 0.0001;

/** Compares two PNGs (base64) inside the browser, which decodes them; no image library needed. */
async function compare(page, a, b) {
  return page.evaluate(
    async ({ a, b, PIXEL }) => {
      const load = (s) =>
        new Promise((res, rej) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = rej;
          img.src = `data:image/png;base64,${s}`;
        });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      if (ia.width !== ib.width || ia.height !== ib.height)
        return { sizeA: [ia.width, ia.height], sizeB: [ib.width, ib.height], changed: 1, share: 1, diff: null };
      const pixels = (img) => {
        const c = new OffscreenCanvas(img.width, img.height);
        const g = c.getContext("2d");
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, img.width, img.height);
      };
      const pa = pixels(ia).data;
      const pb = pixels(ib);
      const out = new ImageData(ia.width, ia.height);
      let changed = 0;
      for (let i = 0; i < pa.length; i += 4) {
        const d = Math.max(Math.abs(pa[i] - pb.data[i]), Math.abs(pa[i + 1] - pb.data[i + 1]), Math.abs(pa[i + 2] - pb.data[i + 2]));
        if (d > PIXEL) {
          changed++;
          out.data.set([220, 30, 30, 255], i);
        } else {
          const grey = 255 - (255 - (pb.data[i] + pb.data[i + 1] + pb.data[i + 2]) / 3) * 0.25;
          out.data.set([grey, grey, grey, 255], i);
        }
      }
      const c = new OffscreenCanvas(ia.width, ia.height);
      c.getContext("2d").putImageData(out, 0, 0);
      const blob = await c.convertToBlob({ type: "image/png" });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { changed, share: changed / (ia.width * ia.height), diff: btoa(bin) };
    },
    { a, b, PIXEL },
  );
}

/** Opens one case and waits until the map, its tiles, the fonts and every fade have settled. */
async function shoot(browser, base, c) {
  const ctx = await browser.newContext({ ...c.context, deviceScaleFactor: 1, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  // the browser's own favicon request is not the site's (it has no icon yet)
  page.on("console", (m) => m.type() === "error" && !/status of 404/.test(m.text()) && errors.push(m.text()));
  page.on("response", (r) => r.status() >= 400 && !r.url().endsWith("/favicon.ico") && errors.push(`${r.status()} ${r.url()}`));
  page.on("requestfailed", (r) => errors.push(`failed: ${r.url()}`));
  await page.goto(`${base}/gl/?${c.query}`);
  await page.waitForFunction(() => window.atlas, null, { timeout: 30_000 });
  await page.evaluate(async () => {
    const { map } = window.atlas;
    await document.fonts.ready;
    if (!(map.loaded() && map.areTilesLoaded())) await new Promise((r) => map.once("idle", r));
  });
  await page.waitForTimeout(700); // the 300 ms fades and the panel's transitions
  // one more full frame after the fades, so the picture shows their end state
  await page.evaluate(
    () =>
      new Promise((r) => {
        window.atlas.map.once("idle", r);
        window.atlas.map.triggerRepaint();
      }),
  );
  const png = await page.screenshot();
  await ctx.close();
  return { png, errors };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const update = args.includes("--update");
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
  const cases = CASES.filter((c) => !only || c.name === only);
  if (!cases.length) throw new Error(`No case named ${only}. Cases: ${CASES.map((c) => c.name).join(", ")}`);
  if (!existsSync(join(site, "gl", "index.html")) || !existsSync(join(site, "data", "eras", "index.json"))) {
    console.error("Build first: `npm run build -- --staging` and `npm run build:web`.");
    process.exit(1);
  }
  mkdirSync(outDir, { recursive: true });
  mkdirSync(baselines, { recursive: true });

  const server = await startServer(site, 0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const blank = await browser.newPage();
  const failed = [];
  try {
    for (const c of cases) {
      const { png, errors } = await shoot(browser, base, c);
      const shot = join(outDir, `${c.name}.png`);
      writeFileSync(shot, png);
      const file = join(baselines, `${c.name}.${process.platform}.png`);
      const rel = relative(root, file).split("\\").join("/");
      if (errors.length) {
        failed.push(c.name);
        console.log(`FAIL ${c.name}: errors in the page: ${errors.join(" | ")}`);
      } else if (update) {
        writeFileSync(file, png);
        console.log(`saved ${rel} (${(png.length / 1024).toFixed(0)} KB)`);
      } else if (!existsSync(file)) {
        failed.push(c.name);
        console.log(`FAIL ${c.name}: no baseline ${rel} yet (run with --update, then look at it)`);
      } else {
        const r = await compare(blank, png.toString("base64"), readFileSync(file).toString("base64"));
        const pct = `${(r.share * 100).toFixed(2)}% of pixels changed`;
        if (r.diff) writeFileSync(join(outDir, `${c.name}.diff.png`), Buffer.from(r.diff, "base64"));
        if (r.share > SHARE) {
          failed.push(c.name);
          console.log(
            r.diff
              ? `FAIL ${c.name}: ${pct} (limit ${SHARE * 100}%); see out/screenshots/${c.name}.png and ${c.name}.diff.png`
              : `FAIL ${c.name}: size ${r.sizeA} against the baseline's ${r.sizeB}`,
          );
        } else console.log(`ok   ${c.name}: ${r.changed ? pct : "identical"}`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (failed.length) {
    console.error(`\n${failed.length} of ${cases.length} screenshot(s) failed. If a change is intended, run with --update and commit the new baselines.`);
    process.exit(1);
  }
  console.log(`\n${update ? "Saved" : "All"} ${cases.length} screenshot(s)${update ? "" : " match their baselines"}.`);
}
