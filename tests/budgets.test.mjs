// Step 3.5: the size budgets count the right files. Runs on a small fake site, so it needs no build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { randomBytes } from "node:crypto";
import { checkBudgets, startFiles, wireSize } from "../scripts/budgets.mjs";

function fakeSite({ dataKB = 10, notesKB = 10, appKB = 10 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "budgets-"));
  for (const d of ["assets", "fonts", "data/atlas"]) mkdirSync(join(dir, d), { recursive: true });
  // random bytes do not compress, so a file's wire size is about its length
  const blob = (kb) => randomBytes(kb * 1024).toString("latin1");
  writeFileSync(
    join(dir, "index.html"),
    `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E">
<link rel="stylesheet" href="./fonts/fonts.css" >
<script type="module" crossorigin src="./assets/index-a.js"></script>
<link rel="modulepreload" crossorigin href="./assets/maplibre-b.js">
<link rel="stylesheet" crossorigin href="./assets/maplibre-c.css">
<link rel="stylesheet" crossorigin href="./assets/index-d.css">`,
  );
  writeFileSync(join(dir, "assets/index-a.js"), blob(appKB));
  writeFileSync(join(dir, "assets/index-d.css"), "a{}");
  for (const f of ["maplibre-b.js", "maplibre-c.css", "maplibre-gl-worker-e.mjs"]) writeFileSync(join(dir, "assets", f), blob(300));
  writeFileSync(
    join(dir, "fonts/fonts.css"),
    `@font-face { src: url(a-latin.woff2) format("woff2"); unicode-range: U+0000-00FF; }
@font-face { src: url(a-latin-ext.woff2) format("woff2"); unicode-range: U+0100-02BA; }`,
  );
  writeFileSync(join(dir, "fonts/a-latin.woff2"), randomBytes(40 * 1024));
  writeFileSync(join(dir, "fonts/a-latin-ext.woff2"), randomBytes(40 * 1024));
  writeFileSync(join(dir, "data/atlas/regions.topo.json"), blob(dataKB));
  writeFileSync(join(dir, "data/atlas/borders.json"), "{}");
  writeFileSync(join(dir, "data/atlas/notes.json"), blob(notesKB));
  return dir;
}

test("budgets: the app budget counts our files and the Latin fonts, not MapLibre or the extended fonts", () => {
  const dir = fakeSite();
  try {
    const { app, engine } = startFiles(dir);
    assert.deepEqual(app.map((f) => basename(f)).sort(), ["a-latin.woff2", "fonts.css", "index-a.js", "index-d.css", "index.html"]);
    assert.deepEqual(engine.map((f) => basename(f)).sort(), ["maplibre-b.js", "maplibre-c.css", "maplibre-gl-worker-e.mjs"]);
    // fonts count as they are; text is gzipped
    assert.equal(wireSize(join(dir, "fonts/a-latin.woff2")), 40 * 1024);
    assert.ok(wireSize(join(dir, "index.html")) < 300);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("budgets: the biggest poster counts, once, since a page shows one", () => {
  const dir = fakeSite();
  try {
    mkdirSync(join(dir, "share"));
    writeFileSync(join(dir, "share/m0-wide.webp"), randomBytes(30 * 1024));
    writeFileSync(join(dir, "share/m0-tall.webp"), randomBytes(20 * 1024));
    writeFileSync(join(dir, "share/m5-wide.webp"), randomBytes(50 * 1024));
    writeFileSync(join(dir, "share/400.jpg"), randomBytes(90 * 1024)); // the preview image: not loaded by the page
    const { app } = startFiles(dir);
    assert.deepEqual(app.map((f) => basename(f)).filter((f) => /webp|jpg/.test(f)), ["m5-wide.webp"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("budgets: too much map data, too many notes or too big an app each break their own budget", () => {
  for (const [opts, broken] of [
    [{}, []],
    [{ dataKB: 310 }, ["map data at the start"]],
    [{ notesKB: 310 }, ["notes and sources"]],
    [{ appKB: 220 }, ["app before the map engine"]],
  ]) {
    const dir = fakeSite(opts);
    try {
      const results = checkBudgets(dir);
      assert.deepEqual(results.map((r) => r.name), ["app before the map engine", "map data at the start", "notes and sources"]);
      assert.deepEqual(results.filter((r) => !r.ok).map((r) => r.name), broken, JSON.stringify(opts));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});
