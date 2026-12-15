// One-off: makes data/basemap/land.geojson from Natural Earth 10m land (public domain).
//   curl -L -o ne_10m_land.geojson https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson
//   node scripts/prepare-land.mjs path/to/ne_10m_land.geojson
// Crops to the South Asia window, splits into single polygons, drops specks, simplifies lightly.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import * as turf from "@turf/turf";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = JSON.parse(readFileSync(process.argv[2], "utf8"));
const BOX = [40, -5, 110, 50];

const out = [];
for (const f of src.features) {
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  for (const c of polys) {
    const p = turf.polygon(c);
    const bb = turf.bbox(p);
    if (bb[0] > BOX[2] || bb[2] < BOX[0] || bb[1] > BOX[3] || bb[3] < BOX[1]) continue;
    let clipped = turf.bboxClip(p, BOX);
    const pieces = clipped.geometry.type === "Polygon" ? [clipped.geometry.coordinates] : clipped.geometry.coordinates;
    for (const pc of pieces) {
      if (!pc.length || pc[0].length < 4) continue;
      let piece = turf.polygon(pc);
      if (turf.area(piece) < 30e6) continue; // drop islands under 30 km²
      piece = turf.simplify(piece, { tolerance: 0.004, highQuality: true });
      piece = turf.truncate(piece, { precision: 4 });
      piece.properties = {};
      out.push(piece);
    }
  }
}
const fc = turf.featureCollection(out);
writeFileSync(join(root, "data", "basemap", "land.geojson"), JSON.stringify(fc));
console.log(`land.geojson: ${out.length} polygons, ${(JSON.stringify(fc).length / 1e6).toFixed(2)} MB`);
