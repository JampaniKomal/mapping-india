// node scripts/overlaps.mjs [--staging | --era e3] [--from 650 --to 1000] [--min 2000]
// Lists pairs of states whose land territories overlap in the same years, biggest first.
// Overlaps are sometimes real (contested or shared zones) but usually mean a border needs fixing.
// --min: ignore overlaps smaller than this many km² (default 1500).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as turf from "@turf/turf";
import { loadData } from "./lib/validate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(`--${n}`) ? Number(args[args.indexOf(`--${n}`) + 1]) : d);
const from = opt("from", -3000), to = opt("to", 2100), minKm2 = opt("min", 1500);

const land = JSON.parse(readFileSync(join(root, "data", "basemap", "land.geojson"), "utf8")).features;
const clip = (g) => {
  const f = turf.feature(g);
  const parts = land.map((l) => turf.intersect(turf.featureCollection([f, l]))).filter(Boolean);
  return parts.length ? (parts.length === 1 ? parts[0] : turf.union(turf.featureCollection(parts))) : null;
};

const { polities } = loadData(root, { staging: args.includes("--era") ? args[args.indexOf("--era") + 1].split(",") : args.includes("--staging") });
const ts = [];
for (const { data: p } of polities) {
  if (!p) continue;
  for (const t of p.territories || []) {
    if (t.to <= from || t.from >= to) continue;
    const g = clip(t.geometry);
    if (g) ts.push({ id: p.id, from: t.from, to: t.to, g, bbox: turf.bbox(g) });
  }
}

const out = [];
for (let i = 0; i < ts.length; i++) {
  for (let j = i + 1; j < ts.length; j++) {
    const a = ts[i], b = ts[j];
    if (a.id === b.id) continue;
    const y0 = Math.max(a.from, b.from), y1 = Math.min(a.to, b.to);
    if (y0 >= y1) continue;
    if (a.bbox[0] > b.bbox[2] || a.bbox[2] < b.bbox[0] || a.bbox[1] > b.bbox[3] || a.bbox[3] < b.bbox[1]) continue;
    let x;
    try { x = turf.intersect(turf.featureCollection([a.g, b.g])); } catch { continue; }
    if (!x) continue;
    const km2 = turf.area(x) / 1e6;
    if (km2 < minKm2) continue;
    const c = turf.centroid(x).geometry.coordinates;
    out.push({ km2, text: `${a.id} (${a.from}..${a.to}) x ${b.id} (${b.from}..${b.to}) during ${y0}..${y1}: ${Math.round(km2).toLocaleString()} km² around [${c[0].toFixed(1)}, ${c[1].toFixed(1)}]` });
  }
}
out.sort((a, b) => b.km2 - a.km2);
for (const o of out) console.log(o.text);
console.log(`\n${out.length} overlapping pair(s) of at least ${minKm2} km² in ${from}..${to}.`);
