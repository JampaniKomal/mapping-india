// Rivers and lakes for the basemap, from Natural Earth 1:10m (public domain).
//   node scripts/basemap/water.mjs raw/ne OUT_DIR
// Writes OUT_DIR/rivers.geojson and OUT_DIR/lakes.geojson, clipped to the map region,
// keeping only name + scalerank (0 = biggest), coordinates rounded to ~100 m.
// Modern courses: several rivers moved since (e.g. the Brahmaputra/Jamuna c. 1787); the
// About page says so.
import mapshaper from "mapshaper";
import { join } from "node:path";
import { mkdirSync } from "node:fs";

const [raw = "raw/ne", out = "spikes/basemap/data"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const bbox = "bbox=50,-2,105,45";
await mapshaper.runCommands(
  `-i "${join(raw, "rivers/ne_10m_rivers_lake_centerlines.shp")}" -clip ${bbox} ` +
  `-filter 'featurecla == "River" || featurecla == "Lake Centerline"' ` +
  `-each 'name = name_en || name' -filter-fields name,scalerank -simplify dp interval=400 keep-shapes ` +
  `-o "${join(out, "rivers.geojson")}" precision=0.001 format=geojson`,
);
await mapshaper.runCommands(
  `-i "${join(raw, "lakes/ne_10m_lakes.shp")}" -clip ${bbox} ` +
  `-filter 'featurecla != "Reservoir"' -filter-fields name,scalerank -simplify dp interval=400 keep-shapes ` +
  `-o "${join(out, "lakes.geojson")}" precision=0.001 format=geojson`,
);
