// Spike 4 (PLAN step 1.3): clean the borders of every time slice with mapshaper, on the e0 drafts.
//   node spikes/cleanup/run.mjs [--gap 10] [--only 615] [--densify 5]
//   --gap: gap width in km (default 10); --only: run just the slice holding that year, as a trial;
//   --densify: add a point every N km along the drawn borders first (default half the gap width; 0 = off)
//
// Reads data/staging/e0 and never changes it. Writes into spikes/cleanup/:
//   results.json  pass or fail for each check
//   REPORT.md     every overlap, gap and crack, and what the cleanup did with it
//   out/          the cleaned slices as GeoJSON and a before/after SVG per slice (git-ignored)
//
// A slice is a span of years in which the same borders are in force. For each one:
//   1. every border is clipped to land (done once for all slices);
//   2. mapshaper -mosaic cuts the slice into pieces, and lists every piece two or more states claim;
//   3. mapshaper -sort puts the states in priority order, then -clean overlap-rule=max-id gives each
//      overlap to the state that comes last, fills gaps narrower than the gap width, and
//      (close-outer-gaps) first shuts thin cracks that open onto the sea or onto unclaimed land;
//   4. our own crack fill closes the thin cracks mapshaper leaves: the thin arms of wide unclaimed
//      areas, which mapshaper's gap fill measures as a whole and so never fills. Each crack is split
//      between the states along it, so that they meet halfway across;
//   5. the checks: no overlaps left (turf), no cracks left (an exact closing, below), no state lost,
//      and every change to every state explained by a line in the report.
//
// The priority rule: a reviewed border beats a draft; then higher confidence wins; then the smaller
// state wins, so that a big state's loose outline does not swallow a small neighbour.
import mapshaper from "mapshaper";
import * as turf from "@turf/turf";
// JSTS comes with @turf/turf (through @turf/buffer); it is not a direct dependency of this repo yet.
import jsts from "@turf/jsts";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { loadData, validate } from "../../scripts/lib/validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const args = process.argv.slice(2);
const GAP_KM = args.includes("--gap") ? Number(args[args.indexOf("--gap") + 1]) : 10;
const CRACK_KM = 2 * GAP_KM; // a thin gap at least this long is a crack; a shorter one is a corner
const LARGE_KM2 = 1500; // AUTHORING_BRIEF.md: no overlap above this; bigger ones need a border redrawn
const DUST_KM2 = 1; // smaller pieces are rounding noise, not fixes
// close-outer-gaps only starts where two borders have points within the gap width of each other.
// Drafts have a point every 100+ km inland, so add points along the straight lines the map draws
// (rhumb lines are straight on the web map), which changes no shape.
const DENSIFY_KM = args.includes("--densify") ? Number(args[args.indexOf("--densify") + 1]) : GAP_KM / 2;
mkdirSync(join(here, "out"), { recursive: true });

const results = {};
const ok = (name, pass, info = "") => {
  results[name] = { pass, info };
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${info}`);
};
const km2 = (f) => turf.area(f) / 1e6;
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const sum = (rows, k = "km2") => rows.reduce((n, r) => n + r[k], 0);
const where = (f) => turf.centroid(f).geometry.coordinates.map((n) => n.toFixed(1)).join(", ");
const overlapsBox = (a, b) => !(a[0] > b[2] || a[2] < b[0] || a[1] > b[3] || a[3] < b[1]);
const inter = (a, b) => (overlapsBox(turf.bbox(a), turf.bbox(b)) ? turf.intersect(turf.featureCollection([a, b])) : null);
const union = (fs) => (fs.length > 1 ? turf.union(turf.featureCollection(fs)) : fs[0]);

// Run mapshaper in memory: named GeoJSON inputs in, parsed outputs back.
async function ms(cmd, files) {
  const out = await mapshaper.applyCommands(`${cmd} -quiet`, files);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, k.endsWith(".json") ? JSON.parse(v) : String(v)]));
}

// --- The priority rule -------------------------------------------------------------------------
const CONF = { low: 1, medium: 2, high: 3 };
const rank = (p) => (p.status === "reviewed" ? 10 : 0) + CONF[p.confidence];
const sortKey = (p) => rank(p) * 1e8 - p.area_km2; // ascending sort: the last feature wins
const ruleWinner = (cands) => cands.reduce((a, b) => (sortKey(b) > sortKey(a) ? b : a));
function why(w, cands) {
  const others = cands.filter((c) => c !== w);
  if (others.every((o) => w.status === "reviewed" && o.status !== "reviewed")) return "reviewed beats draft";
  if (others.every((o) => rank(w) > rank(o))) return `${w.confidence} confidence beats ${others.map((o) => o.confidence).join(", ")}`;
  return "same confidence; the smaller state wins";
}

// --- Check 1: does overlap-rule=max-id follow the sorted order? ---------------------------------
// Two overlapping squares, fed in both orders, with each square ranked higher in turn.
{
  const sq = (x0, y0, x1, y1, polity, key) => turf.polygon([[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]], { polity, key });
  const winner = async (feats) => {
    const { "out.json": out } = await ms("-i in.json -sort key ascending -clean overlap-rule=max-id -o out.json", { "in.json": turf.featureCollection(feats) });
    return out.features.filter((f) => turf.booleanPointInPolygon([72.5, 12.5], f)).map((f) => f.properties.polity).join("+");
  };
  const rows = [];
  for (const [ka, kb] of [[2, 1], [1, 2]]) {
    const a = sq(70, 10, 73, 13, "a", ka), b = sq(72, 12, 74, 14, "b", kb); // a is the bigger square
    rows.push({ want: ka > kb ? "a" : "b", got: [await winner([a, b]), await winner([b, a])] });
  }
  ok("overlap-rule=max-id follows the sorted order", rows.every((r) => r.got.every((g) => g === r.want)),
    rows.map((r) => `${r.want} ranked higher: ${r.got.join(" and ")} won (both input orders)`).join("; "));
}

// --- Load e0 and clip every border to land ----------------------------------------------------
const data = loadData(root, { staging: ["e0"] });
const { errors } = validate(data);
if (errors.length) {
  for (const e of errors) console.error(`ERROR: ${e}`);
  process.exit(1);
}
const land = JSON.parse(readFileSync(join(root, "data", "basemap", "land.geojson"), "utf8"));
for (const l of land.features) l.bbox = turf.bbox(l);
const polity = new Map(data.polities.map(({ data: p }) => [p.id, p]));
const drawn = [];
for (const p of polity.values()) {
  for (const t of p.territories) {
    drawn.push(turf.feature(t.geometry, { polity: p.id, from: t.from, to: t.to, confidence: t.confidence, status: t.status, color: p.color }));
  }
}
const { "out.json": clippedFC } = await ms(`-i drawn.json ${DENSIFY_KM > 0 ? `-densify interval=${DENSIFY_KM}km rhumb` : ""} -clip land.json -o out.json`, { "drawn.json": turf.featureCollection(drawn), "land.json": land });
const clipped = clippedFC.features.filter((f) => f.geometry);
if (clipped.length !== drawn.length) console.warn(`warning: ${drawn.length - clipped.length} border(s) lie entirely at sea`);
for (const f of clipped) {
  f.properties.area_km2 = km2(f);
  f.properties.key = sortKey(f.properties);
}

const years = [...new Set(clipped.flatMap((f) => [f.properties.from, f.properties.to]))].sort((a, b) => a - b);
const only = args.includes("--only") ? Number(args[args.indexOf("--only") + 1]) : null; // one slice, for a quick trial
const slices = years.slice(0, -1).map((from, i) => ({ from, to: years[i + 1] })).filter((s) => only == null || (s.from <= only && only < s.to));

// The nearest capital to a point, among the states claiming it (a second opinion on each overlap).
function nearestCapital(ids, pt, year) {
  let best = null;
  for (const id of ids) {
    for (const c of polity.get(id).capitals || []) {
      if (!(c.from <= year && year < c.to)) continue;
      const d = turf.distance(pt, c.coordinates);
      if (!best || d < best.km) best = { id, km: d };
    }
  }
  return best;
}

// --- Thin gaps, found exactly -------------------------------------------------------------------
// All buffers are done in one fixed plane: azimuthal equidistant centred on 80° E, 22° N, in km.
// Distances from the centre are true; elsewhere they are at most about 2% off (the map's far corners).
const EARTH_KM = 6371.0088, RAD = Math.PI / 180, LON0 = 80 * RAD, LAT0 = 22 * RAD;
const SIN0 = Math.sin(LAT0), COS0 = Math.cos(LAT0);
function toPlane([lon, lat]) {
  const l = lon * RAD - LON0, p = lat * RAD, cp = Math.cos(p);
  const c = 2 * Math.asin(Math.sqrt(Math.sin((p - LAT0) / 2) ** 2 + COS0 * cp * Math.sin(l / 2) ** 2)); // angle from the centre
  const k = c < 1e-12 ? 1 : c / Math.sin(c);
  return [EARTH_KM * k * cp * Math.sin(l), EARTH_KM * k * (COS0 * Math.sin(p) - SIN0 * cp * Math.cos(l))];
}
function fromPlane([x, y]) {
  const rho = Math.hypot(x, y);
  if (rho < 1e-12) return [LON0 / RAD, LAT0 / RAD];
  const c = rho / EARTH_KM, sc = Math.sin(c), cc = Math.cos(c);
  return [(LON0 + Math.atan2(x * sc, rho * COS0 * cc - y * SIN0 * sc)) / RAD, Math.asin(cc * SIN0 + (y * sc * COS0) / rho) / RAD];
}
function mapGeom(g, fn) {
  if (g.type === "Polygon") return { type: g.type, coordinates: g.coordinates.map((r) => r.map(fn)) };
  if (g.type === "MultiPolygon") return { type: g.type, coordinates: g.coordinates.map((p) => p.map((r) => r.map(fn))) };
  throw new Error(`unexpected geometry type ${g.type}`);
}
// Grow (km > 0) or shrink (km < 0) a lon/lat geometry by each distance in turn, in the plane, with
// JSTS's own input simplification turned off. turf.buffer leaves it on (it simplifies by 1% of the
// distance) and picks a new centre for every call, so a grow-then-shrink with it wanders up to
// ~100 m from the true outline and finds false slivers 20–200 m wide.
const reader = new jsts.GeoJSONReader(), writer = new jsts.GeoJSONWriter();
function buffered(geom, ...kms) {
  let g = mapGeom(geom, toPlane);
  for (const km of kms) {
    const op = new jsts.BufferOp(reader.read(g));
    if (typeof op._bufParams?.setSimplifyFactor !== "function") throw new Error("@turf/jsts changed: cannot turn off buffer simplification");
    op._bufParams.setSimplifyFactor(0); // an internal, checked on @turf/jsts 2.7.2
    g = writer.write(op.getResultGeometry(km));
    if (!g.coordinates?.length) return null;
  }
  return turf.feature(mapGeom(g, fromPlane));
}
// JSTS merges offset points closer than about 5 m, so even an exact grow-then-shrink comes back
// metres off along long borders, as hair-thin slivers. Taking away the covered land grown by this
// margin removes them; it also means gaps narrower than 10 m are not seen.
const MARGIN_KM = 0.005;
// How long a piece is: the distance between its two farthest points (on its convex hull).
function longestKm(f) {
  const h = turf.convex(f).geometry.coordinates[0];
  let d = 0;
  for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) d = Math.max(d, turf.distance(h[i], h[j]));
  return d;
}
// Land that no state covers but that lies in a gap narrower than the gap width: grow the covered
// land by half the width, shrink it back, and keep what was added on land (a "closing").
//   - a crack: a piece at least CRACK_KM long. Two borders that should meet run side by side, or
//     spread apart slowly, so the strip stays thin for a long way.
//   - a corner: a shorter piece. Where two borders meet at an angle θ, the closing fills the tip of
//     the unclaimed land up to 5 km × cot(θ/2) from the point, so 20 km means θ of about 28° or less.
//     Corners are the shape of the unclaimed land, not drawing noise, so they are left alone.
// `within`: when checking the land after our fill, pass the closing from before it. Exact closings
// would never reach past it (the filled land lies inside it, and closing twice changes nothing), but
// JSTS draws the 5 km rounding as straight segments up to ~24 m inside the circle, and at the tip of
// a narrow wedge (half-angle α) a second closing reaches ~24 m ÷ sin α further: 110–180 m in e0.
// Cutting to `within` removes that overshoot, which would otherwise show as thin false corners.
async function findThinGaps(U, within = null) {
  const closed = buffered(U.geometry, GAP_KM / 2, -GAP_KM / 2);
  if (!closed) return { cracks: [], corners: [], closed };
  const { "out.json": fc } = await ms(`-i closed.json ${within ? "-clip within.json " : ""}-erase pad.json -clip land.json -explode -o out.json geojson-type=FeatureCollection`,
    { "closed.json": turf.featureCollection([closed]), "pad.json": turf.featureCollection([buffered(U.geometry, MARGIN_KM)]), "land.json": land,
      ...(within ? { "within.json": turf.featureCollection([within]) } : {}) });
  const cracks = [], corners = [];
  for (const f of fc.features) {
    if (!f.geometry || km2(f) < DUST_KM2) continue;
    f.properties = { km2: km2(f), longKm: longestKm(f) };
    (f.properties.longKm >= CRACK_KM ? cracks : corners).push(f);
  }
  return { cracks, corners, closed };
}

// --- Our own crack fill, after mapshaper ----------------------------------------------------------
// A crack is split between the states along it: each point goes to the nearest one, so two states
// meet halfway across, as a person would draw it, and no border moves by more than half the crack's
// width. (mapshaper's own gap fill gives a whole gap to the state with the longest shared edge; on
// these wedges both edges are the same length, so that would be a coin toss.) A crack along one
// state only goes to it whole.
// The crack is first grown by twice the margin, so that it reaches the true borders, then cut back
// to the closed outline (so it does not also grow into the unclaimed land at its mouth, which would
// leave a thin sliver round the new tip) and to the land no state covers.
const EDGE_KM = 0.2; // the states along a crack: those inside a band this wide around it
const SAMPLE_KM = 0.1; // the split is drawn from points this far apart along each state's edge
async function fillCracks(states, { cracks, closed }, U) {
  const fills = [];
  if (!cracks.length) return { states, fills };
  const grown = cracks.map((c, i) => turf.feature(buffered(c.geometry, 2 * MARGIN_KM).geometry, { i }));
  const { "out.json": fc } = await ms(`-i grown.json -clip closed.json -erase covered.json -clip land.json -o out.json geojson-type=FeatureCollection`,
    { "grown.json": turf.featureCollection(grown), "closed.json": turf.featureCollection([closed]), "covered.json": turf.featureCollection([U]), "land.json": land });
  const byId = new Map(states.map((f) => [f.properties.polity, f]));
  let done = null; // the land filled so far, so that two fills never overlap
  for (const f of fc.features) {
    if (!f.geometry) continue;
    const region = done ? turf.difference(turf.featureCollection([f, done])) : f;
    if (!region || km2(region) < DUST_KM2) continue;
    const band = buffered(region.geometry, EDGE_KM);
    const banks = [];
    for (const st of byId.values()) {
      const strip = inter(band, st); // the state's own land along the crack
      if (strip && km2(strip) / EDGE_KM > 0.1) banks.push({ id: st.properties.polity, km: km2(strip) / EDGE_KM, strip });
    }
    banks.sort((a, b) => b.km - a.km);
    if (!banks.length) {
      console.warn(`warning: a crack at ${where(region)} touches no state; left open`);
      continue;
    }
    const parts = banks.length === 1 ? [turf.feature(region.geometry, { id: banks[0].id })] : await splitByNearest(region, banks);
    for (const part of parts) {
      const st = byId.get(part.properties.id);
      byId.set(part.properties.id, { ...st, geometry: turf.union(turf.featureCollection([st, part])).geometry });
    }
    done = done ? turf.union(turf.featureCollection([done, region])) : region;
    fills.push({
      km2: km2(region), at: where(region), longKm: cracks[f.properties.i].properties.longKm,
      owners: parts.map((q) => ({ id: q.properties.id, km2: km2(q) })).sort((a, b) => b.km2 - a.km2),
      contact: banks.map(({ id, km }) => ({ id, km })), parts,
    });
  }
  return { states: [...byId.values()], fills };
}
// Each point of the crack goes to the state with the nearest edge: Voronoi cells of points every
// SAMPLE_KM along each state's strip, merged per state (mapshaper -dissolve) and cut to the crack.
// Done in the plane, in metres, so that mapshaper does not take the numbers for degrees.
async function splitByNearest(region, banks) {
  const pts = [], seen = new Set();
  for (const { id, strip } of banks) {
    const g = mapGeom(strip.geometry, toPlane);
    for (const poly of g.type === "Polygon" ? [g.coordinates] : g.coordinates) {
      for (const ring of poly) {
        for (let i = 0; i < ring.length - 1; i++) {
          const [x0, y0] = ring[i], [x1, y1] = ring[i + 1];
          const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / SAMPLE_KM));
          for (let k = 0; k < n; k++) {
            const pt = [(x0 + ((x1 - x0) * k) / n) * 1000, (y0 + ((y1 - y0) * k) / n) * 1000];
            const key = pt.map((v) => Math.round(v * 1000)).join(); // to the millimetre: d3-voronoi fails on repeated points
            if (!seen.has(key)) seen.add(key), pts.push(turf.point(pt, { id }));
          }
        }
      }
    }
  }
  const toM = (c) => toPlane(c).map((v) => v * 1000), fromM = ([x, y]) => fromPlane([x / 1000, y / 1000]);
  const R = turf.feature(mapGeom(region.geometry, toM));
  const [x0, y0, x1, y1] = turf.bbox(R);
  const cells = turf.voronoi(turf.featureCollection(pts), { bbox: [x0 - 1000, y0 - 1000, x1 + 1000, y1 + 1000] });
  const { "out.json": out } = await ms(`-i cells.json -dissolve id -clip crack.json -o out.json geojson-type=FeatureCollection`,
    { "cells.json": cells, "crack.json": turf.featureCollection([R]) });
  return out.features.filter((q) => q.geometry).map((q) => turf.feature(mapGeom(q.geometry, fromM), { id: q.properties.id }));
}

// --- Clean each slice -------------------------------------------------------------------------
const report = [];
let msTotal = 0, fillTotal = 0;
for (const s of slices) {
  const act = clipped.filter((f) => f.properties.from <= s.from && s.from < f.properties.to);
  const byId = new Map(act.map((f) => [f.properties.polity, f.properties]));
  const t0 = performance.now();
  const out = await ms(
    `-i slice.json -mosaic calc='n=count(), ids=collect(polity)' + name=pieces -o pieces.json target=pieces ` +
      `-sort key ascending target=slice ` +
      `-clean overlap-rule=max-id gap-width=${GAP_KM}km close-outer-gaps target=slice -o clean.json target=slice`,
    { "slice.json": turf.featureCollection(act) },
  );
  const tookMs = performance.now() - t0;
  msTotal += tookMs;
  const msClean = out["clean.json"].features.filter((f) => f.geometry);
  const msById = new Map(msClean.map((f) => [f.properties.polity, f]));
  const share = (piece, id) => {
    const f = msById.get(id);
    const x = f && inter(piece, f);
    return x ? km2(x) : 0;
  };
  const rec = {
    ...s, states: act.length, ms: Math.round(tookMs), fillMs: 0, overlaps: [], gaps: [], fills: [], lost: [],
    cracksBefore: 0, cracksMid: 0, cracks: [], corners: [], vanished: [], unexplained: [], overlapLeft: 0,
  };
  const lostKm2 = new Map(), gainedKm2 = new Map();

  // Overlaps: who did the rule pick, and who got the piece?
  for (const piece of out["pieces.json"].features.filter((f) => f.properties.n > 1)) {
    const area = km2(piece);
    const cands = piece.properties.ids.map((id) => byId.get(id));
    const want = ruleWinner(cands);
    const got = cands.map((c) => ({ id: c.polity, km2: share(piece, c.polity) })).sort((a, b) => b.km2 - a.km2);
    for (const c of cands) lostKm2.set(c.polity, (lostKm2.get(c.polity) || 0) + area - (got.find((g) => g.id === c.polity)?.km2 || 0));
    if (area < DUST_KM2) continue;
    const cap = nearestCapital(piece.properties.ids, turf.centroid(piece), s.from);
    rec.overlaps.push({
      ids: piece.properties.ids.slice().sort(), km2: area, at: where(piece), want: want.polity, why: why(want, cands),
      got: got[0].id, gotShare: got[0].km2 / area, capital: cap?.id ?? null,
    });
  }

  // Gaps mapshaper filled: land covered after its cleanup that no state covered before.
  const Ub = union(act);
  const Ums = union(msClean);
  const gained = turf.difference(turf.featureCollection([Ums, Ub]));
  for (const g of gained ? turf.flatten(gained).features : []) {
    const owners = msClean.map((f) => ({ id: f.properties.polity, km2: share(g, f.properties.polity) })).filter((o) => o.km2 > 0).sort((a, b) => b.km2 - a.km2);
    for (const o of owners) gainedKm2.set(o.id, (gainedKm2.get(o.id) || 0) + o.km2);
    const area = km2(g);
    if (area >= DUST_KM2) rec.gaps.push({ km2: area, at: where(g), owners });
  }

  // Our crack fill (timed, since a build would run it too).
  const t1 = performance.now();
  const mid = await findThinGaps(Ums);
  const { states: final, fills } = await fillCracks(msClean, mid, Ums);
  rec.fillMs = Math.round(performance.now() - t1);
  fillTotal += rec.fillMs;
  rec.cracksMid = sum(mid.cracks.map((c) => c.properties));
  for (const f of fills) for (const o of f.owners) gainedKm2.set(o.id, (gainedKm2.get(o.id) || 0) + o.km2);
  rec.fills = fills.map(({ parts, ...f }) => f);
  const finalById = new Map(final.map((f) => [f.properties.polity, f]));
  const Ua = union(final);

  // Land covered before but not after (should only happen if a state vanished).
  const lost = turf.difference(turf.featureCollection([Ub, Ua]));
  for (const l of lost ? turf.flatten(lost).features : []) if (km2(l) >= DUST_KM2) rec.lost.push({ km2: km2(l), at: where(l) });

  // Independent checks.
  rec.vanished = act.map((f) => f.properties.polity).filter((id) => !finalById.has(id));
  for (let i = 0; i < final.length; i++) {
    for (let j = i + 1; j < final.length; j++) {
      const x = inter(final[i], final[j]);
      if (x) rec.overlapLeft += km2(x);
    }
  }
  rec.cracksBefore = sum((await findThinGaps(Ub)).cracks.map((c) => c.properties));
  const left = await findThinGaps(Ua, mid.closed); // cut to the closing before our fill: see findThinGaps
  rec.cracks = left.cracks.map((c) => ({
    km2: c.properties.km2, at: where(c), longKm: c.properties.longKm,
    next: final.filter((f) => inter(buffered(c.geometry, 1), f)).map((f) => f.properties.polity),
  }));
  rec.corners = left.corners.map((c) => ({ km2: c.properties.km2, at: where(c), longKm: c.properties.longKm }));
  // Every state's change in area must be explained by the overlaps it lost and the gaps it gained.
  for (const f of act) {
    const id = f.properties.polity;
    const after = finalById.has(id) ? km2(finalById.get(id)) : 0;
    const expected = f.properties.area_km2 - (lostKm2.get(id) || 0) + (gainedKm2.get(id) || 0);
    const diff = after - expected;
    if (Math.abs(diff) > Math.max(DUST_KM2, f.properties.area_km2 * 1e-4)) rec.unexplained.push({ id, km2: diff });
  }
  const fc = (fs) => turf.featureCollection(fs);
  const fillsFC = fc(fills.flatMap((f) => f.parts));
  writeFileSync(join(here, "out", `${s.from}-${s.to}.json`), JSON.stringify(fc(final)));
  writeFileSync(join(here, "out", `${s.from}-${s.to}.before.json`), JSON.stringify(fc(act)));
  writeFileSync(join(here, "out", `${s.from}-${s.to}.fills.json`), JSON.stringify(fillsFC));
  writeFileSync(join(here, "out", `${s.from}-${s.to}.cracks.json`), JSON.stringify(fc(left.cracks)));
  writeFileSync(join(here, "out", `${s.from}-${s.to}.corners.json`), JSON.stringify(fc(left.corners)));

  // Before/after picture: drawn borders with overlaps in red and mapshaper's gap fills in black, our
  // crack fills in blue, then the result, with corners left open in orange and any crack still open
  // in magenta.
  const pieces = fc(out["pieces.json"].features.filter((f) => f.properties.n > 1));
  const filled = fc(gained ? turf.flatten(gained).features : []);
  const box = turf.bbox(turf.buffer(Ub, 50, { units: "kilometers" }));
  const svg = await ms(
    `-i land.json before.json pieces.json filled.json fills.json after.json corners.json cracks.json combine-files ` +
      `-clip bbox=${box.join(",")} target=land -proj merc target=* ` +
      `-style fill='#e8e4dc' stroke='#b8b2a6' target=land ` +
      `-style fill=color fill-opacity=0.45 stroke=color stroke-width=0.6 target=before ` +
      `-style fill='#d22' fill-opacity=0.8 stroke='#d22' stroke-width=0.4 target=pieces ` +
      `-style fill='#111' stroke='#111' stroke-width=0.4 target=filled ` +
      `-style fill='#06c' stroke='#06c' stroke-width=0.8 target=fills ` +
      `-style fill='none' stroke='#222' stroke-width=0.5 target=after ` +
      `-style fill='#f90' stroke='#f90' stroke-width=0.8 target=corners ` +
      `-style fill='#e0f' stroke='#e0f' stroke-width=0.8 target=cracks ` +
      `-o out.svg target=land,before,pieces,filled,fills,after,corners,cracks width=900`,
    {
      "land.json": land, "before.json": fc(act), "pieces.json": pieces, "filled.json": filled, "fills.json": fillsFC,
      "after.json": fc(final), "corners.json": fc(left.corners), "cracks.json": fc(left.cracks),
    },
  );
  writeFileSync(join(here, "out", `${s.from}-${s.to}.svg`), svg["out.svg"]);

  report.push(rec);
  console.log(`${s.from}..${s.to}: ${act.length} states, ${rec.overlaps.length} overlaps, ${rec.gaps.length} gaps and ${rec.fills.length} cracks filled, ` +
    `cracks ${fmt(rec.cracksBefore)} -> ${fmt(rec.cracksMid)} -> ${fmt(sum(rec.cracks))} km2, corners ${fmt(sum(rec.corners))} km2, ${rec.ms} + ${rec.fillMs} ms`);
}

// --- Checks -----------------------------------------------------------------------------------
const all = (k) => report.flatMap((r) => r[k].map((x) => ({ ...x, from: r.from, to: r.to })));
const overlaps = all("overlaps"), gaps = all("gaps"), fills = all("fills"), cracks = all("cracks"), corners = all("corners");
const unexplained = all("unexplained"), lostLand = all("lost");
const wrong = overlaps.filter((o) => o.got !== o.want || o.gotShare < 0.99);
ok("every overlap goes to the state the rule picks", wrong.length === 0,
  `${overlaps.length} overlap pieces in ${report.length} slices; ${wrong.length} went elsewhere`);
const cv = overlaps.filter((o) => o.ids.join() === "chalukya,vishnukundina");
ok("chalukya × vishnukundina goes to chalukya (medium confidence beats low)", cv.length > 0 && cv.every((o) => o.got === "chalukya" && o.gotShare >= 0.99),
  cv.map((o) => `${o.from}..${o.to}: ${fmt(o.km2)} km² to ${o.got} (${(o.gotShare * 100).toFixed(1)}%)`).join("; ") || "pair not found");
const maxLeft = Math.max(...report.map((r) => r.overlapLeft));
ok("no overlaps left (checked with turf)", maxLeft < 0.5, `largest total overlap left in a slice: ${maxLeft.toFixed(3)} km²`);
ok(`no cracks left: unclaimed strips under ${GAP_KM} km wide and ${CRACK_KM}+ km long`, cracks.length === 0,
  `summed over slices: ${fmt(sum(report, "cracksBefore"))} km² before cleanup, ${fmt(sum(report, "cracksMid"))} km² after mapshaper, ` +
  `${fmt(sum(fills))} km² filled by our crack fill (${fills.length} pieces); left: ${cracks.length} pieces, ${fmt(sum(cracks))} km². ` +
  `Corners left open as they are (shorter than ${CRACK_KM} km): ${corners.length} pieces, ${fmt(sum(corners))} km²`);
const vanished = report.filter((r) => r.vanished.length);
ok("every state is still on the map", vanished.length === 0,
  vanished.map((r) => `${r.from}..${r.to}: ${r.vanished.join(", ")}`).join("; ") || "none vanished");
ok("the report explains every change", unexplained.length === 0 && lostLand.length === 0,
  `${unexplained.length} state-slices changed by more than the report explains; ${lostLand.length} pieces of land lost`);
ok("fast enough for every build", (msTotal + fillTotal) / report.length < 1000,
  `mapshaper ${fmt(msTotal)} ms + crack fill ${fmt(fillTotal)} ms for ${report.length} slices (${fmt((msTotal + fillTotal) / report.length)} ms each)`);
writeFileSync(join(here, "results.json"), JSON.stringify(results, null, 2) + "\n");

// --- REPORT.md --------------------------------------------------------------------------------
// The same fix often repeats over many slices; show it once, with the years it covers.
function group(rows, key) {
  const out = [];
  for (const r of rows) {
    const last = out.findLast((o) => o.k === key(r));
    if (last && last.to === r.from) last.to = r.to;
    else out.push({ ...r, k: key(r) });
  }
  return out;
}
const years_ = (r) => `${r.from}–${r.to}`;
const ov = group(overlaps, (o) => `${o.ids}|${o.got}|${o.at}|${Math.round(o.km2)}`);
const gp = group(gaps, (g) => `${g.owners.map((o) => o.id)}|${g.at}|${Math.round(g.km2)}`);
const fl = group(fills, (f) => `${f.owners.map((o) => o.id)}|${f.at}|${Math.round(f.km2)}`);
const owners = (g) => g.owners.map((o) => (g.owners.length > 1 ? `${o.id} ${Math.round((o.km2 / g.km2) * 100)}%` : o.id)).join(", ");
const capAgrees = ov.filter((o) => o.capital === o.got).length;
const lines = [
  `# Spike 4: border cleanup report (e0 drafts, gap width ${GAP_KM} km)`,
  "",
  `Made by \`node spikes/cleanup/run.mjs\` on ${new Date().toISOString().slice(0, 10)}. It reads \`data/staging/e0\` and changes nothing there.`,
  "",
  `**The rule.** Where two states claim the same land, a reviewed border beats a draft, then higher confidence wins, then the smaller state wins. ` +
    `Gaps narrower than ${GAP_KM} km between states are filled; the neighbour with the longest shared edge gets the gap. ` +
    `Cracks are filled too: unclaimed strips under ${GAP_KM} km wide and at least ${CRACK_KM} km long. Each is split between the states along it, so that they meet halfway across. ` +
    `Shorter ones are corners, where borders meet at an angle wider than about 28°; they are the shape of the unclaimed land and are left as they are.`,
  "",
  "## Checks",
  "",
  "| Check | Result | Detail |",
  "|---|---|---|",
  ...Object.entries(results).map(([k, v]) => `| ${k} | ${v.pass ? "PASS" : "**FAIL**"} | ${v.info} |`),
  "",
  `## For a person to fix in the data`,
  "",
  `The cleanup decides these for now, but they are too big to be drawing noise. Each needs a border redrawn (the authoring brief allows no overlap above ${fmt(LARGE_KM2)} km²).`,
  "",
  "| Years | States | Size (km²) | Around (lon, lat) | Given to | Why |",
  "|---|---|---|---|---|---|",
  ...ov.filter((o) => o.km2 >= LARGE_KM2).map((o) => `| ${years_(o)} | ${o.ids.join(" × ")} | ${fmt(o.km2)} | ${o.at} | ${o.got} | ${o.why} |`),
  "",
  ...(cracks.length ? ["Thin cracks the cleanup could not close:", "", "| Years | Size (km²) | Long (km) | Around (lon, lat) | Between |", "|---|---|---|---|---|",
    ...group(cracks, (c) => `${c.at}|${Math.round(c.km2)}`).map((c) => `| ${years_(c)} | ${fmt(c.km2)} | ${fmt(c.longKm)} | ${c.at} | ${c.next.join(", ")} |`), ""] : []),
  `## Every overlap (${ov.length}, repeats over consecutive slices shown once)`,
  "",
  `"Nearer capital" is a second opinion: the claimant whose capital is closest to the overlap. It agrees with the rule in ${capAgrees} of ${ov.filter((o) => o.capital).length} cases.`,
  "",
  "| Years | States | Size (km²) | Around (lon, lat) | Given to | Why | Nearer capital |",
  "|---|---|---|---|---|---|---|",
  ...ov.map((o) => `| ${years_(o)} | ${o.ids.join(" × ")} | ${fmt(o.km2)} | ${o.at} | ${o.got} | ${o.why} | ${o.capital ?? "–"} |`),
  "",
  `## Every gap filled by mapshaper (${gp.length}, repeats shown once)`,
  "",
  "| Years | Size (km²) | Around (lon, lat) | Given to |",
  "|---|---|---|---|",
  ...gp.map((g) => `| ${years_(g)} | ${fmt(g.km2)} | ${g.at} | ${owners(g)} |`),
  "",
  `## Every crack filled by our own crack fill (${fl.length}, repeats shown once)`,
  "",
  `mapshaper's gap fill measures a whole unclaimed area, so it never fills a thin arm of a wide one. Our fill splits each such crack between the states along it: every point goes to the nearest one, so they meet halfway across.`,
  "",
  "| Years | Size (km²) | Long (km) | Around (lon, lat) | Given to | Shared edge (km) |",
  "|---|---|---|---|---|---|",
  ...fl.map((f) => `| ${years_(f)} | ${fmt(f.km2)} | ${fmt(f.longKm)} | ${f.at} | ${owners(f)} | ${f.contact.map((c) => `${c.id} ${fmt(c.km)}`).join(", ")} |`),
  "",
  "## Slice by slice",
  "",
  `Cracks are counted three times: on the drawn borders, after mapshaper, and after our crack fill. Corners are counted at the end.`,
  "",
  `| Years | States | Overlaps (km²) | Gaps filled by mapshaper (km²) | Cracks: drawn → after mapshaper → after our fill (km²) | Corners left (km²) | mapshaper (ms) | crack fill (ms) |`,
  "|---|---|---|---|---|---|---|---|",
  ...report.map((r) => `| ${r.from}–${r.to} | ${r.states} | ${fmt(sum(r.overlaps))} | ${fmt(sum(r.gaps))} | ${fmt(r.cracksBefore)} → ${fmt(r.cracksMid)} → ${fmt(sum(r.cracks))} | ${fmt(sum(r.corners))} | ${r.ms} | ${r.fillMs} |`),
  "",
];
writeFileSync(join(here, "REPORT.md"), lines.join("\n"));
console.log(`\nWrote spikes/cleanup/REPORT.md and results.json; pictures in spikes/cleanup/out/`);
