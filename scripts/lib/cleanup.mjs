// Border cleanup for one time slice (PLAN 2.2; tried and measured in spike 4, spikes/cleanup/NOTES.md).
//
// A slice is a span of years in which the same border snapshots are in force. Cleaning it:
//   1. mapshaper -mosaic lists every piece of land two or more states claim;
//   2. mapshaper -sort puts the states in priority order, then -clean overlap-rule=max-id gives each
//      overlap to the state that comes last, fills gaps narrower than the gap width, and
//      (close-outer-gaps) shuts thin cracks that open onto the sea or onto unclaimed land;
//   3. our own crack fill closes the thin cracks mapshaper leaves: the thin arms of wide unclaimed
//      areas, which mapshaper's gap fill measures as a whole and so never fills. Each crack is split
//      between the states along it, so that they meet halfway across;
//   4. checks: no overlap left, no state's area changed by more than the listed fixes explain.
//
// The priority rule: a reviewed border beats a draft; then higher confidence wins; then the smaller
// state wins, so that a big state's loose outline does not swallow a small neighbour.
//
// Everything here takes the land as an argument, so the tests can use a made-up coastline.
import mapshaper from "mapshaper";
import * as turf from "@turf/turf";
import jsts from "@turf/jsts";

export const GAP_KM = 10; // gaps narrower than this between states are closed
export const LARGE_KM2 = 1500; // AUTHORING_BRIEF.md: no overlap above this; bigger ones need a border redrawn
export const DUST_KM2 = 1; // smaller pieces are rounding noise, not fixes

export const km2 = (f) => turf.area(f) / 1e6;
export const where = (f) => turf.centroid(f).geometry.coordinates.map((n) => n.toFixed(1)).join(", ");
const overlapsBox = (a, b) => !(a[0] > b[2] || a[2] < b[0] || a[1] > b[3] || a[3] < b[1]);
const fc = (fs) => turf.featureCollection(fs);

// Run mapshaper in memory: named GeoJSON inputs in, parsed outputs back.
export async function ms(cmd, files) {
  const out = await mapshaper.applyCommands(`${cmd} -quiet`, files);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, k.endsWith(".json") ? JSON.parse(v) : String(v)]));
}

// --- The priority rule ---------------------------------------------------------------------------
const CONF = { low: 1, medium: 2, high: 3 };
export const rank = (p) => (p.status === "reviewed" ? 10 : 0) + (CONF[p.confidence] ?? 0);
const sortKey = (p) => rank(p) * 1e8 - p.area_km2; // ascending sort: the last feature wins
export const ruleWinner = (cands) => cands.reduce((a, b) => (sortKey(b) > sortKey(a) ? b : a));
export function why(w, cands) {
  const others = cands.filter((c) => c !== w);
  if (others.every((o) => w.status === "reviewed" && o.status !== "reviewed")) return "reviewed beats draft";
  if (others.every((o) => rank(w) > rank(o))) return `${w.confidence} confidence beats ${others.map((o) => o.confidence).join(", ")}`;
  return "same confidence; the smaller state wins";
}

// --- Clip to land ----------------------------------------------------------------------------------
// Borders may be drawn loosely past the coast; this trims them. It first adds a point every
// `densifyKm` along each border: close-outer-gaps only starts where two borders have points within
// the gap width of each other, and drafts have a point every 100+ km inland. The new points lie on
// the rhumb lines the web map draws as straight, so no shape changes.
// Each border is clipped on its own: mapshaper's -clip goes wrong when shapes in one layer overlap
// (found in 2.3: clipped together with Kalabhra, which overlaps it by 39 km², Anuradhapura kept
// 225 of its 66,566 km²). That costs about 25 ms per border.
// Returns the features that keep some land, with `area_km2` (of the land part) added.
export async function clipToLand(features, land, { densifyKm = GAP_KM / 2 } = {}) {
  const kept = [];
  for (const f of features) {
    const { "out.json": out } = await ms(`-i drawn.json ${densifyKm > 0 ? `-densify interval=${densifyKm}km rhumb` : ""} -clip land.json -o out.json geojson-type=FeatureCollection`,
      { "drawn.json": fc([f]), "land.json": land });
    kept.push(...out.features.filter((g) => g.geometry));
  }
  for (const f of kept) f.properties.area_km2 = km2(f);
  return kept;
}

// --- Thin gaps, found exactly ----------------------------------------------------------------------
// All buffers are done in one fixed plane: azimuthal equidistant centred on 80° E, 22° N, in km.
// Distances from the centre are true; elsewhere they are at most about 2% off (the map's far corners).
const EARTH_KM = 6371.0088, RAD = Math.PI / 180, LON0 = 80 * RAD, LAT0 = 22 * RAD;
const SIN0 = Math.sin(LAT0), COS0 = Math.cos(LAT0);
export function toPlane([lon, lat]) {
  const l = lon * RAD - LON0, p = lat * RAD, cp = Math.cos(p);
  const c = 2 * Math.asin(Math.sqrt(Math.sin((p - LAT0) / 2) ** 2 + COS0 * cp * Math.sin(l / 2) ** 2)); // angle from the centre
  const k = c < 1e-12 ? 1 : c / Math.sin(c);
  return [EARTH_KM * k * cp * Math.sin(l), EARTH_KM * k * (COS0 * Math.sin(p) - SIN0 * cp * Math.cos(l))];
}
export function fromPlane([x, y]) {
  const rho = Math.hypot(x, y);
  if (rho < 1e-12) return [LON0 / RAD, LAT0 / RAD];
  const c = rho / EARTH_KM, sc = Math.sin(c), cc = Math.cos(c);
  return [(LON0 + Math.atan2(x * sc, rho * COS0 * cc - y * SIN0 * sc)) / RAD, Math.asin(cc * SIN0 + (y * sc * COS0) / rho) / RAD];
}
export function mapGeom(g, fn) {
  if (g.type === "Polygon") return { type: g.type, coordinates: g.coordinates.map((r) => r.map(fn)) };
  if (g.type === "MultiPolygon") return { type: g.type, coordinates: g.coordinates.map((p) => p.map((r) => r.map(fn))) };
  throw new Error(`unexpected geometry type ${g.type}`);
}
// Grow (km > 0) or shrink (km < 0) a lon/lat geometry by each distance in turn, in the plane, with
// JSTS's own input simplification turned off. turf.buffer leaves it on (it simplifies by 1% of the
// distance) and picks a new centre for every call, so a grow-then-shrink with it wanders up to
// ~100 m from the true outline and finds false slivers 20–200 m wide.
const reader = new jsts.GeoJSONReader(), writer = new jsts.GeoJSONWriter();
export function buffered(geom, ...kms) {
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
// land U by half the width, shrink it back, and keep what was added on land (a "closing").
//   - a crack: a piece at least twice the gap width long. Two borders that should meet run side by
//     side, or spread apart slowly, so the strip stays thin for a long way.
//   - a corner: a shorter piece. Where two borders meet at an angle θ, the closing fills the tip of
//     the unclaimed land up to (gap/2) × cot(θ/2) from the point, so 20 km means θ of about 28° or
//     less. Corners are the shape of the unclaimed land, not drawing noise, so they are left alone.
// `within`: when checking the land after our fill, pass the closing from before it. Exact closings
// would never reach past it (the filled land lies inside it, and closing twice changes nothing), but
// JSTS draws the rounding as straight segments up to ~24 m inside the circle, and at the tip of a
// narrow wedge (half-angle α) a second closing reaches ~24 m ÷ sin α further: 110–180 m in e0.
// Cutting to `within` removes that overshoot, which would otherwise show as thin false corners.
export async function findThinGaps(U, land, { gapKm = GAP_KM, within = null } = {}) {
  const closed = U && buffered(U.geometry, gapKm / 2, -gapKm / 2);
  if (!closed) return { cracks: [], corners: [], closed: null };
  const { "out.json": out } = await ms(`-i closed.json ${within ? "-clip within.json " : ""}-erase pad.json -clip land.json -explode -o out.json geojson-type=FeatureCollection`,
    { "closed.json": fc([closed]), "pad.json": fc([buffered(U.geometry, MARGIN_KM)]), "land.json": land,
      ...(within ? { "within.json": fc([within]) } : {}) });
  const cracks = [], corners = [];
  for (const f of out.features) {
    if (!f.geometry || km2(f) < DUST_KM2) continue;
    f.properties = { km2: km2(f), longKm: longestKm(f) };
    (f.properties.longKm >= 2 * gapKm ? cracks : corners).push(f);
  }
  return { cracks, corners, closed };
}

// --- Fast set operations, through mapshaper ---------------------------------------------------------
// turf (polyclip-ts) takes 0.1–0.5 s for one union or difference of whole state outlines; mapshaper
// does the same in milliseconds (spike 4 NOTES), so everything on big shapes goes through it.
const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
// The union of features, as one feature (or null). -dissolve2 builds a clean topology first; its own
// automatic gap fill is tiny (it keeps 10 m holes).
export async function unionAll(features) {
  if (!features.length) return null;
  const { "out.json": out } = await ms("-i in.json -dissolve2 -o out.json geojson-type=FeatureCollection", { "in.json": fc(features) });
  const f = out.features.find((x) => x.geometry);
  return f ? turf.feature(f.geometry) : null;
}
// a minus b, as separate pieces. Not with -erase: it returns nothing when a's outer ring is the same as
// b's and only b has a hole there, which is the usual case here (the union before and after a fill).
// -mosaic cuts a and b against each other; the tiles only a covers are a minus b.
async function minusPieces(a, b) {
  if (!a) return [];
  const { "out.json": out } = await ms(
    `-i in.json -mosaic calc='ks=collect(k)' -filter 'ks != null && ks.length == 1 && ks[0] == "a"' -dissolve2 -explode -o out.json geojson-type=FeatureCollection`,
    { "in.json": fc([turf.feature(a.geometry, { k: "a" }), ...(b ? [turf.feature(b.geometry, { k: "b" })] : [])]) });
  return out.features.filter((f) => f.geometry);
}
// How much land each state holds inside each piece: one Map(polity → km²) per piece. The pieces must
// not overlap each other, and nor must the states. One mapshaper -mosaic cuts them all against each
// other; each tile then lies in at most one piece and one state.
async function holdings(pieces, states) {
  const res = pieces.map(() => new Map());
  if (!pieces.length || !states.length) return res;
  const tagged = [
    ...pieces.map((p, i) => turf.feature(p.geometry, { k: `#${i}` })), // state ids never start with #
    ...states.map((s) => turf.feature(s.geometry, { k: s.properties.polity })),
  ];
  const { "out.json": out } = await ms("-i in.json -mosaic calc='ks=collect(k)' -o out.json geojson-type=FeatureCollection", { "in.json": fc(tagged) });
  for (const tile of out.features) {
    const ks = tile.properties?.ks; // null on a tile no input covers (a hole between them)
    if (!tile.geometry || !ks) continue;
    const piece = ks.find((k) => k.startsWith("#"));
    const polity = ks.find((k) => !k.startsWith("#"));
    if (piece && polity) add(res[Number(piece.slice(1))], polity, km2(tile));
  }
  return res;
}
// The land two or more states still both claim, in km² (one mapshaper -mosaic).
async function overlapKm2(states) {
  if (states.length < 2) return 0;
  const { "out.json": out } = await ms("-i in.json -mosaic calc='n=count()' -o out.json geojson-type=FeatureCollection", { "in.json": fc(states) });
  return out.features.filter((t) => t.geometry && t.properties.n > 1).reduce((n, t) => n + km2(t), 0);
}

// --- Our own crack fill, after mapshaper -----------------------------------------------------------
// A crack is split between the states along it: each point goes to the nearest one, so two states
// meet halfway across, as a person would draw it, and no border moves by more than half the crack's
// width. (mapshaper's own gap fill gives a whole gap to the state with the longest shared edge; on
// these wedges both edges are the same length, so that would be a coin toss.) A crack along one
// state only goes to it whole.
// The crack is first grown by twice the margin, so that it reaches the true borders, then cut back
// to the closed outline (so it does not also grow into the unclaimed land at its mouth, which would
// leave a thin sliver round the new tip) and to the land no state covers.
// At the end, mapshaper -dissolve2 merges each state with its share of the fills. That also makes the
// border between two states that both gained land run through the same points on both sides.
const EDGE_KM = 0.2; // the states along a crack: those inside a band this wide around it
const SAMPLE_KM = 0.1; // the split is drawn from points this far apart along each state's edge
export async function fillCracks(states, { cracks, closed }, U, land) {
  const fills = [], open = [];
  if (!cracks.length) return { states, fills, open };
  const grown = cracks.map((c, i) => turf.feature(buffered(c.geometry, 2 * MARGIN_KM).geometry, { i }));
  const { "out.json": out } = await ms(`-i grown.json -clip closed.json -erase covered.json -clip land.json -o out.json geojson-type=FeatureCollection`,
    { "grown.json": fc(grown), "closed.json": fc([closed]), "covered.json": fc([U]), "land.json": land });
  const owned = states.map((s) => turf.feature(s.geometry, { polity: s.properties.polity })); // the states, then the fills given out so far
  let done = null; // the land filled so far, so that two fills never overlap
  for (const f of out.features) {
    if (!f.geometry) continue;
    const region = done ? turf.difference(fc([f, done])) : f;
    if (!region || km2(region) < DUST_KM2) continue;
    const band = buffered(region.geometry, EDGE_KM);
    const bb = turf.bbox(band);
    const near = owned.filter((o) => overlapsBox(o.bbox || (o.bbox = turf.bbox(o)), bb));
    const banks = [];
    if (near.length) {
      // each state's own land along the crack
      const { "out.json": strips } = await ms("-i near.json -clip band.json -o out.json geojson-type=FeatureCollection",
        { "near.json": fc(near.map((o) => turf.feature(o.geometry, o.properties))), "band.json": fc([band]) });
      const byId = new Map();
      for (const s of strips.features) if (s.geometry) (byId.get(s.properties.polity) || byId.set(s.properties.polity, []).get(s.properties.polity)).push(s);
      for (const [id, ss] of byId) {
        const km = ss.reduce((n, s) => n + km2(s), 0) / EDGE_KM;
        if (km > 0.1) banks.push({ id, km, strips: ss });
      }
    }
    banks.sort((a, b) => b.km - a.km);
    if (!banks.length) {
      open.push({ km2: km2(region), at: where(region), longKm: cracks[f.properties.i].properties.longKm });
      continue;
    }
    const parts = banks.length === 1 ? [turf.feature(region.geometry, { id: banks[0].id })] : await splitByNearest(region, banks);
    for (const part of parts) owned.push(turf.feature(part.geometry, { polity: part.properties.id }));
    done = done ? turf.union(fc([done, region])) : region;
    fills.push({
      km2: km2(region), at: where(region), longKm: cracks[f.properties.i].properties.longKm,
      owners: parts.map((q) => ({ id: q.properties.id, km2: km2(q) })).sort((a, b) => b.km2 - a.km2),
      contact: banks.map(({ id, km }) => ({ id, km })), parts,
    });
  }
  if (!fills.length) return { states, fills, open };
  const { "out.json": merged } = await ms("-i in.json -dissolve2 polity -o out.json geojson-type=FeatureCollection",
    { "in.json": fc(owned.map((o) => turf.feature(o.geometry, o.properties))) });
  const byId = new Map(states.map((s) => [s.properties.polity, s]));
  return { states: merged.features.filter((m) => m.geometry).map((m) => ({ ...byId.get(m.properties.polity), geometry: m.geometry })), fills, open };
}
// Each point of the crack goes to the state with the nearest edge: Voronoi cells of points every
// SAMPLE_KM along each state's strip, merged per state (mapshaper -dissolve) and cut to the crack.
// Done in the plane, in metres, so that mapshaper does not take the numbers for degrees.
async function splitByNearest(region, banks) {
  const pts = [], seen = new Set();
  for (const { id, strips } of banks) {
    for (const poly of strips.flatMap((s) => { const g = mapGeom(s.geometry, toPlane); return g.type === "Polygon" ? [g.coordinates] : g.coordinates; })) {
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
  const cells = turf.voronoi(fc(pts), { bbox: [x0 - 1000, y0 - 1000, x1 + 1000, y1 + 1000] });
  // -clean merges dead Voronoi cell-junction nodes so -simplify can collapse 100 m sampling steps
  // along the shared midline. Done in metres BEFORE clipping so the outer edges stay exact.
  const { "out.json": out } = await ms(`-i cells.json -dissolve id -clean -simplify planar dp interval=50 keep-shapes -clip crack.json -o out.json geojson-type=FeatureCollection`,
    { "cells.json": cells, "crack.json": fc([R]) });
  return out.features.filter((q) => q.geometry).map((q) => turf.feature(mapGeom(q.geometry, fromM), { id: q.properties.id }));
}

// --- Clean one slice -------------------------------------------------------------------------------
// `act`: the slice's borders, already clipped to land (clipToLand), one per state, with properties
// { polity, confidence, status, area_km2 } and anything else, which is kept.
// Returns the cleaned borders and a record of every fix:
//   overlaps  every piece two or more states claimed: who the rule picked, why, and who got it
//   gaps      gaps mapshaper filled, and who got them
//   fills     cracks our crack fill closed, and how each was split
//   open      cracks it could not close (they touch no state)
//   cracks    thin cracks still open after the fill (should be none)
//   corners   corners left open on purpose
//   hidden    states that lost all their land to higher-ranked neighbours
//   overlapLeftKm2, unexplained, lost, misplaced   the checks (all should be zero or empty)
// `timings`, if given, collects the milliseconds spent in each phase.
export async function cleanSlice(act, land, { gapKm = GAP_KM, timings = null } = {}) {
  let tPrev = performance.now();
  const tick = (k) => {
    const now = performance.now();
    if (timings) timings[k] = (timings[k] || 0) + now - tPrev;
    tPrev = now;
  };
  const props = new Map(act.map((f) => [f.properties.polity, f.properties]));
  if (props.size !== act.length) throw new Error("cleanSlice: a state appears twice in one slice");
  const input = act.map((f) => ({ ...f, properties: { ...f.properties, key: sortKey(f.properties) } }));
  const out = await ms(
    `-i slice.json -mosaic calc='n=count(), ids=collect(polity)' + name=pieces -o pieces.json target=pieces geojson-type=FeatureCollection ` +
      `-sort key ascending target=slice ` +
      `-clean overlap-rule=max-id gap-width=${gapKm}km close-outer-gaps target=slice -o clean.json target=slice geojson-type=FeatureCollection`,
    { "slice.json": fc(input) },
  );
  const msClean = out["clean.json"].features.filter((f) => f.geometry);
  for (const f of msClean) delete f.properties.key;
  tick("mapshaper");
  const rec = { overlaps: [], gaps: [], fills: [], open: [], cracks: [], corners: [], hidden: [], lost: [], unexplained: [], misplaced: [], overlapLeftKm2: 0 };
  const lostKm2 = new Map(), gainedKm2 = new Map();

  // Overlaps: who did the rule pick, and who got the piece?
  const pieces = out["pieces.json"].features.filter((f) => f.geometry && f.properties.n > 1);
  const held = await holdings(pieces, msClean);
  pieces.forEach((piece, i) => {
    const area = km2(piece);
    const cands = piece.properties.ids.map((id) => props.get(id));
    const want = ruleWinner(cands);
    const got = cands.map((c) => ({ id: c.polity, km2: held[i].get(c.polity) || 0 })).sort((a, b) => b.km2 - a.km2);
    for (const c of cands) add(lostKm2, c.polity, area - (held[i].get(c.polity) || 0));
    if (area < DUST_KM2) return;
    const o = { ids: piece.properties.ids.slice().sort(), km2: area, at: where(piece), want: want.polity, why: why(want, cands), got: got[0].id, gotShare: got[0].km2 / area };
    rec.overlaps.push(o);
    if (o.got !== o.want || o.gotShare < 0.99) rec.misplaced.push(o);
  });
  tick("overlaps");

  // Gaps mapshaper filled: land covered after its cleanup that no state covered before.
  const Ub = await unionAll(act);
  const Ums = await unionAll(msClean);
  const gained = await minusPieces(Ums, Ub);
  const gainedBy = await holdings(gained, msClean);
  gained.forEach((g, i) => {
    const owners = [...gainedBy[i]].map(([id, v]) => ({ id, km2: v })).sort((a, b) => b.km2 - a.km2);
    for (const o of owners) add(gainedKm2, o.id, o.km2);
    if (km2(g) >= DUST_KM2) rec.gaps.push({ km2: km2(g), at: where(g), owners });
  });
  tick("gaps");

  // Our crack fill.
  const mid = await findThinGaps(Ums, land, { gapKm });
  tick("findCracks");
  const { states: final, fills, open } = await fillCracks(msClean, mid, Ums, land);
  for (const f of fills) for (const o of f.owners) add(gainedKm2, o.id, o.km2);
  rec.fills = fills.map(({ parts, ...f }) => f);
  rec.open = open;
  tick("fill");

  // The checks.
  const finalById = new Map(final.map((f) => [f.properties.polity, f]));
  const Ua = await unionAll(final);
  for (const l of await minusPieces(Ub, Ua)) if (km2(l) >= DUST_KM2) rec.lost.push({ km2: km2(l), at: where(l) });
  rec.hidden = act.map((f) => f.properties.polity).filter((id) => !finalById.has(id));
  rec.overlapLeftKm2 = await overlapKm2(final);
  tick("checks");
  const left = await findThinGaps(Ua, land, { gapKm, within: mid.closed });
  rec.cracks = left.cracks.map((c) => ({ km2: c.properties.km2, at: where(c), longKm: c.properties.longKm }));
  rec.corners = left.corners.map((c) => ({ km2: c.properties.km2, at: where(c), longKm: c.properties.longKm }));
  tick("checkCracks");
  // Every state's change in area must be explained by the overlaps it lost and the gaps it gained.
  for (const f of act) {
    const id = f.properties.polity;
    const after = finalById.has(id) ? km2(finalById.get(id)) : 0;
    const expected = f.properties.area_km2 - (lostKm2.get(id) || 0) + (gainedKm2.get(id) || 0);
    const diff = after - expected;
    if (Math.abs(diff) > Math.max(DUST_KM2, f.properties.area_km2 * 1e-4)) rec.unexplained.push({ id, km2: diff });
  }
  return { states: final, ...rec, fillParts: fills.flatMap((f) => f.parts), cornerShapes: left.corners, crackShapes: left.cracks };
}
