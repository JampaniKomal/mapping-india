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
const BOX = [25, -15, 145, 55];
// The subcontinent and its neighbours keep full detail; land beyond (China, Southeast Asia, Arabia,
// Africa) only fills wide screens, so islands there must be bigger and their outlines are simpler.
const CORE = [50, -2, 105, 45];
const MIN_FAR = 1000e6; // islands under 1,000 km² dropped out there
const TOL_FAR = 0.05; // about 5 km: a pixel or less at the zooms that show it (land 54 KB gzipped, was 53; 21 Dec 2026)
const inCore = (bb) => !(bb[0] > CORE[2] || bb[2] < CORE[0] || bb[1] > CORE[3] || bb[3] < CORE[1]);

/** A ring that reaches past CORE (the Asian mainland): simplify only its stretches outside CORE, each
 * as a line between two fixed ends, so the coast keeps its detail inside with no seam where it changes. */
function simplifyFarRuns(ring) {
  const inside = ([x, y]) => x >= CORE[0] && x <= CORE[2] && y >= CORE[1] && y <= CORE[3];
  const open = ring.slice(0, -1);
  const start = open.findIndex(inside);
  if (start < 0 || open.every(inside)) return ring;
  const r = [...open.slice(start), ...open.slice(0, start), open[start]]; // starts and ends inside
  const out = [];
  let run = [];
  for (const p of r) {
    if (inside(p)) {
      if (run.length) {
        // run = the outside stretch, with the inside points before and after it as fixed ends
        const line = turf.simplify(turf.lineString([out[out.length - 1], ...run, p]), { tolerance: TOL_FAR, highQuality: true });
        out.push(...line.geometry.coordinates.slice(1, -1));
        run = [];
      }
      out.push(p);
    } else run.push(p);
  }
  return out;
}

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
      const core = inCore(turf.bbox(piece));
      if (turf.area(piece) < (core ? 30e6 : MIN_FAR)) continue; // drop islands under 30 km² (farther out: bigger)
      piece = turf.simplify(piece, { tolerance: core ? 0.004 : TOL_FAR, highQuality: true });
      if (core) piece = turf.polygon(piece.geometry.coordinates.map(simplifyFarRuns));
      if (piece.geometry.coordinates[0].length < 4) continue;
      piece = turf.truncate(piece, { precision: 4 });
      piece.properties = {};
      out.push(piece);
    }
  }
}
const fc = turf.featureCollection(out);
writeFileSync(join(root, "data", "basemap", "land.geojson"), JSON.stringify(fc));
console.log(`land.geojson: ${out.length} polygons, ${(JSON.stringify(fc).length / 1e6).toFixed(2)} MB`);
