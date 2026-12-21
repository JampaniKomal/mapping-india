// Step 3.4: the site fetches nothing from other hosts, and the basemap and fonts they point at are all
// there (every relief tile in the region, the water files, the font files and their licences).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const walk = (dir) =>
  readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

test("basemap: no source file points a visitor's browser at a tile server, Google Fonts or a CDN", () => {
  const banned = /arcgisonline|googleapis|gstatic|unpkg\.com|jsdelivr|cdnjs/i;
  const files = [
    ...walk(join(root, "web")),
    join(root, "site", "fonts", "fonts.css"),
    join(root, "vite.config.ts"),
  ].filter((f) => /\.(html|js|ts|svelte|css)$/.test(f));
  assert.ok(files.length > 10);
  for (const f of files) assert.doesNotMatch(readFileSync(f, "utf8"), banned, relative(root, f));
});

test("basemap: the page links the self-hosted fonts, which are there with their licences", () => {
  // site/fonts/ sits beside the built page (site/index.html); vite-ignore keeps the link as written
  assert.match(read("web/index.html"), /href="\.\/fonts\/fonts\.css" vite-ignore/);

  const fonts = [...read("site/fonts/fonts.css").matchAll(/url\(([^)]+)\)/g)].map((m) => m[1]);
  assert.equal(fonts.length, 4);
  for (const f of fonts) assert.ok(statSync(join(root, "site/fonts", f)).size > 10_000, f);
  for (const lic of ["OFL-Fraunces.txt", "OFL-Inter.txt"]) assert.match(read(`site/fonts/${lic}`), /SIL Open Font License, Version 1\.1/);
});

test("basemap: the old Leaflet site is gone (step 3.6), and nothing still builds or loads it", () => {
  for (const f of ["site/app.js", "site/style.css", "site/vendor", "site/gl"]) assert.ok(!existsSync(join(root, f)), f);
  assert.doesNotMatch(read("package.json"), /leaflet/i);
  for (const f of ["scripts/build.mjs", "scripts/snapshot.mjs", "vite.config.ts", ".github/workflows/publish.yml"])
    assert.doesNotMatch(read(f), /atlas\.json|land\.json|site\/gl|Leaflet/, f);
});

test("basemap: every relief tile in the region exists, so the map never asks for a missing one", () => {
  // the region and zooms of scripts/basemap/relief_tiles.py, which the map's raster source repeats
  const [W, S, E, N] = [25, -15, 145, 55]; // the land layer's box too (scripts/prepare-land.mjs)
  const tile = (lon, lat, z) => {
    const n = 2 ** z;
    const r = (lat * Math.PI) / 180;
    return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
  };
  let count = 0;
  for (let z = 3; z <= 6; z++) {
    const [x0, y0] = tile(W, N, z);
    const [x1, y1] = tile(E, S, z);
    for (let x = x0; x <= x1; x++)
      for (let y = y0; y <= y1; y++, count++) {
        const f = join(root, "site/basemap/relief", `${z}/${x}/${y}.webp`);
        assert.ok(existsSync(f), `missing ${z}/${x}/${y}`);
        assert.equal(readFileSync(f).subarray(8, 12).toString(), "WEBP");
      }
  }
  assert.equal(count, 454);
  assert.equal(walk(join(root, "site/basemap/relief")).length, count, "no stray files");
  const map = read("web/src/map/index.ts");
  assert.match(map, /const MAP_BOX: \[\[number, number\], \[number, number\]\] = \[\[25, -15\], \[145, 55\]\];/);
  assert.match(map, /minzoom: 3, maxzoom: 6, bounds: \[\.\.\.MAP_BOX\[0\], \.\.\.MAP_BOX\[1\]\] \}/);
  assert.match(map, /maxBounds: MAP_BOX,/);
  assert.match(read("scripts/prepare-land.mjs"), /const BOX = \[25, -15, 145, 55\];/);
});

test("basemap: rivers and lakes are GeoJSON with a scalerank for the zoom filter", () => {
  for (const [file, types] of [
    ["rivers.json", ["LineString", "MultiLineString"]],
    ["lakes.json", ["Polygon", "MultiPolygon"]],
  ]) {
    const fc = JSON.parse(read(`site/basemap/${file}`));
    assert.equal(fc.type, "FeatureCollection");
    assert.ok(fc.features.length > 20, file);
    for (const f of fc.features) {
      assert.ok(types.includes(f.geometry.type), `${file}: ${f.geometry.type}`);
      assert.equal(typeof f.properties.scalerank, "number");
    }
  }
});
