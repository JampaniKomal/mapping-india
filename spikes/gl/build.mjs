// Spike 1 data build: turns site/data/atlas-<era>.json into one TopoJSON file of "slices".
// A slice is a year range [from, to) in which the set of visible territories does not change.
// Each slice is one GeometryCollection object in the topology; identical borders are stored once
// as shared arcs, so repeating a polygon in many slices costs only a few arc indexes.
//
// Usage: node spikes/gl/build.mjs [e0]
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { gzipSync, brotliCompressSync } from "node:zlib";

const require = createRequire(import.meta.url);
const { topology } = require("topojson-server");

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const era = process.argv[2] || "e0";
const atlas = JSON.parse(readFileSync(join(root, "site", "data", `atlas-${era}.json`), "utf8"));

// Slice boundaries: every year a territory starts or ends.
const cuts = new Set([atlas.range.from, atlas.range.to]);
for (const t of atlas.territories) { cuts.add(t.from); cuts.add(t.to); }
const years = [...cuts].sort((a, b) => a - b);

const slices = [];
for (let i = 0; i < years.length - 1; i++) {
  const from = years[i], to = years[i + 1];
  const active = atlas.territories
    .map((t, idx) => ({ t, idx }))
    .filter(({ t }) => t.from <= from && t.to > from);
  const key = active.map((a) => a.idx).join(",");
  const prev = slices[slices.length - 1];
  if (prev && prev.key === key) { prev.to = to; continue; } // same set: extend
  slices.push({ from, to, key, active });
}

const objects = {};
slices.forEach((s, i) => {
  objects[`s${i}`] = {
    type: "FeatureCollection",
    features: s.active.map(({ t, idx }) => ({
      type: "Feature",
      id: idx,
      properties: { p: t.polity, c: t.confidence, st: t.status, a: t.area_km2, l: t.label },
      geometry: t.geometry,
    })),
  };
});

const topo = topology(objects, 1e5);
const polities = Object.fromEntries(atlas.polities.map((p) => [p.id, { name: p.name, color: p.color, capitals: p.capitals || [] }]));
const out = {
  ...topo,
  era,
  range: atlas.range,
  slices: slices.map((s, i) => ({ from: s.from, to: s.to, object: `s${i}` })),
  polities,
  events: atlas.events,
};

const json = JSON.stringify(out);
writeFileSync(join(here, `${era}.topo.json`), json);
const plain = JSON.stringify(atlas);
const kb = (n) => (n / 1024).toFixed(1) + " KB";
console.log(`${era}: ${slices.length} slices from ${atlas.territories.length} territories, ${topo.arcs.length} arcs`);
console.log(`  topojson  raw ${kb(json.length)}  gzip ${kb(gzipSync(json).length)}  brotli ${kb(brotliCompressSync(json).length)}`);
console.log(`  atlas.json raw ${kb(plain.length)}  gzip ${kb(gzipSync(plain).length)}  (current format, for comparison)`);
