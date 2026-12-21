// Rivers and lakes for the basemap, from Natural Earth 1:10m (public domain).
//   node scripts/basemap/water.mjs raw/ne site/basemap
// Writes rivers.json and lakes.json (GeoJSON; site/basemap/README.md says why .json), clipped to the map region,
// keeping only name + scalerank (0 = biggest), coordinates rounded to ~100 m, no empty shapes.
// Modern courses: several rivers moved since (e.g. the Brahmaputra/Jamuna c. 1787); the
// About dialog says so.
import mapshaper from "mapshaper";
import { join } from "node:path";
import { mkdirSync } from "node:fs";

const [raw = "raw/ne", out = "site/basemap"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const bbox = "bbox=50,-2,105,45";
await mapshaper.runCommands(
  `-i "${join(raw, "rivers/ne_10m_rivers_lake_centerlines.shp")}" -clip ${bbox} ` +
  `-filter 'featurecla == "River" || featurecla == "Lake Centerline"' ` +
  `-each 'name = name_en || name' -filter-fields name,scalerank -simplify dp interval=400 keep-shapes ` +
  // round first, then drop any shape that rounding emptied (the output would write it as null)
  `-snap precision=0.001 -filter remove-empty ` +
  `-o "${join(out, "rivers.json")}" precision=0.001 format=geojson`,
);
await mapshaper.runCommands(
  `-i "${join(raw, "lakes/ne_10m_lakes.shp")}" -clip ${bbox} ` +
  `-filter 'featurecla != "Reservoir"' -filter-fields name,scalerank -simplify dp interval=400 keep-shapes ` +
  // round first, then drop any shape that rounding emptied (the output would write it as null)
  `-snap precision=0.001 -filter remove-empty ` +
  `-o "${join(out, "lakes.json")}" precision=0.001 format=geojson`,
);
