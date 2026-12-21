// Rivers and lakes for the basemap, from Natural Earth 1:10m (public domain).
//   node scripts/basemap/water.mjs raw/ne site/basemap
// Writes rivers.json and lakes.json (GeoJSON; site/basemap/README.md says why .json), clipped to the map region,
// keeping only name + scalerank (0 = biggest), coordinates rounded to ~100 m, no empty shapes.
// Modern courses: several rivers moved since (e.g. the Brahmaputra/Jamuna c. 1787); the
// About dialog says so.
import mapshaper from "mapshaper";
import { join } from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const [raw = "raw/ne", out = "site/basemap"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
// Inside the subcontinent and its neighbours (the land layer's CORE) every river and lake; beyond it,
// out to the land layer's box, only the big ones (scalerank <= FAR_RANK), since they just fill wide
// screens and each one is loaded on a first visit. The two parts are cut at CORE's edge and joined.
const CORE = "50,-2,105,45";
const BOX = "25,-15,145,55"; // scripts/prepare-land.mjs
const FAR_RANK = 4; // with simpler lines out there: +21 KB gzipped for both files (21 Dec 2026)

async function part(shp, filter, file, far) {
  const clip = far ? `-clip bbox=${BOX} -filter 'scalerank <= ${FAR_RANK}' -erase bbox=${CORE}` : `-clip bbox=${CORE}`;
  await mapshaper.runCommands(
    `-i "${join(raw, shp)}" ${clip} -filter '${filter}' ` +
      `-each 'name = name_en || name' -filter-fields name,scalerank -simplify dp interval=${far ? 3000 : 400} keep-shapes ` +
      // round first, then drop any shape that rounding emptied (the output would write it as null)
      `-snap precision=0.001 -filter remove-empty ` +
      `-o "${file}" precision=0.001 format=geojson`,
  );
}

for (const [name, shp, filter] of [
  ["rivers", "rivers/ne_10m_rivers_lake_centerlines.shp", 'featurecla == "River" || featurecla == "Lake Centerline"'],
  ["lakes", "lakes/ne_10m_lakes.shp", 'featurecla != "Reservoir"'],
]) {
  const near = join(out, `${name}.near.json`);
  const far = join(out, `${name}.far.json`);
  await part(shp, filter, near, false);
  await part(shp, filter, far, true);
  const [a, b] = [near, far].map((f) => JSON.parse(readFileSync(f, "utf8")));
  a.features.push(...b.features);
  writeFileSync(join(out, `${name}.json`), JSON.stringify(a));
  rmSync(near);
  rmSync(far);
  console.log(`${name}.json: ${a.features.length} shapes`);
}
