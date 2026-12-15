// npm run build — validates the data, clips every border to the coastline and writes site/data/atlas.json.
// Contributors can draw borders loosely past the coast; the build trims them to land.
//
// Flags:
//   --staging        also include every data/staging/<era>/ draft folder
//   --era e1[,e2]    include only these staging folders
//   --out <file>     write somewhere else (relative to site/data/), e.g. --out atlas-e3.json
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as turf from "@turf/turf";
import { loadData, validate } from "./lib/validate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const staging = args.includes("--era") ? args[args.indexOf("--era") + 1].split(",") : args.includes("--staging");
const outName = args.includes("--out") ? args[args.indexOf("--out") + 1] : "atlas.json";

const data = loadData(root, { staging });
const { errors } = validate(data);
if (errors.length) {
  for (const e of errors) console.error(`ERROR: ${e}`);
  console.error(`Build stopped: run \`node scripts/validate.mjs${staging ? " --staging" : ""}\` for details.`);
  process.exit(1);
}

const land = JSON.parse(readFileSync(join(root, "data", "basemap", "land.geojson"), "utf8"));
const landFeatures = land.features;

const round = (g) => {
  const r = (c) => (typeof c[0] === "number" ? [Math.round(c[0] * 1000) / 1000, Math.round(c[1] * 1000) / 1000] : c.map(r));
  return { type: g.type, coordinates: r(g.coordinates) };
};

// Clip to land: intersect with each land piece whose bbox touches the shape, then union the pieces.
function clipToLand(geometry) {
  const f = turf.feature(geometry);
  const bb = turf.bbox(f);
  const parts = [];
  for (const lf of landFeatures) {
    const lb = lf.bbox || (lf.bbox = turf.bbox(lf));
    if (lb[0] > bb[2] || lb[2] < bb[0] || lb[1] > bb[3] || lb[3] < bb[1]) continue;
    const hit = turf.intersect(turf.featureCollection([f, lf]));
    if (hit) parts.push(hit);
  }
  if (!parts.length) return null;
  if (parts.length === 1) return parts[0];
  return turf.union(turf.featureCollection(parts));
}

// Best point to hang a label on: centre of mass if it falls inside, else a point guaranteed inside.
function labelPoint(feature) {
  let target = feature;
  if (feature.geometry.type === "MultiPolygon") {
    // label the biggest piece
    const pieces = feature.geometry.coordinates.map((c) => turf.polygon(c));
    target = pieces.reduce((a, b) => (turf.area(b) > turf.area(a) ? b : a));
  }
  const c = turf.centerOfMass(target);
  if (turf.booleanPointInPolygon(c, target)) return c.geometry.coordinates;
  return turf.pointOnFeature(target).geometry.coordinates;
}

const polities = [];
const territories = [];
let minYear = Infinity, maxYear = -Infinity;

for (const { data: p } of data.polities) {
  const { territories: ts, ...meta } = p;
  polities.push(meta);
  for (const t of ts) {
    const clipped = clipToLand(t.geometry);
    if (!clipped) {
      console.warn(`warning: ${p.id} ${t.from}..${t.to} lies entirely at sea; skipped`);
      continue;
    }
    const { geometry, ...rest } = t;
    territories.push({
      polity: p.id,
      ...rest,
      area_km2: Math.round(turf.area(clipped) / 1e6),
      label: labelPoint(clipped).map((n) => Math.round(n * 1000) / 1000),
      geometry: round(clipped.geometry),
    });
    minYear = Math.min(minYear, t.from);
    maxYear = Math.max(maxYear, t.to);
  }
}

const atlas = {
  generated: new Date().toISOString(),
  range: { from: minYear, to: maxYear },
  polities,
  territories,
  events: [...data.events].sort((a, b) => a.year - b.year),
  sources: data.sources,
};

mkdirSync(join(root, "site", "data"), { recursive: true });
writeFileSync(join(root, "site", "data", outName), JSON.stringify(atlas));
console.log(`Built site/data/${outName}: ${polities.length} polities, ${territories.length} territories, years ${minYear}..${maxYear}`);
