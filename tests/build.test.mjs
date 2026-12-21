// Tests for the new build (PLAN 2.2): slice cutting, arc kinds and the border cleanup.
// The cleanup tests draw made-up states in km around 80° E, 22° N on a made-up coastline.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as turf from "@turf/turf";
import { topology } from "topojson-server";
import { feature } from "topojson-client";
import { cleanSlice, clipToLand, fromPlane } from "../scripts/lib/cleanup.mjs";
import { cutSlices, arcKinds, eraTopology, buildEras, capitalProblems } from "../scripts/lib/eras.mjs";

// --- helpers ---------------------------------------------------------------------------------------
// A polygon given in km on the plane centred on 80° E, 22° N.
const km = (pts) => {
  const ring = [...pts, pts[0]].map(fromPlane);
  return { type: "Polygon", coordinates: [ring] };
};
const box = (x0, y0, x1, y1) => km([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const at = (x, y) => turf.point(fromPlane([x, y]));
// Land everywhere near the test shapes: a rectangle about 2,000 km across.
const land = turf.featureCollection([turf.polygon([[[70, 12], [90, 12], [90, 32], [70, 32], [70, 12]]])]);
const state = (polity, geometry, confidence = "low", status = "draft") => turf.feature(geometry, { polity, confidence, status });
const holder = (states, pt) => states.filter((f) => turf.booleanPointInPolygon(pt, f)).map((f) => f.properties.polity);
const clean = async (features) => cleanSlice(await clipToLand(features, land), land);

// --- slices ----------------------------------------------------------------------------------------
test("slices: cut at every start and end, cover the whole window, list who is in force", () => {
  const spans = [{ from: 1, to: 100 }, { from: 50, to: 200 }];
  assert.deepEqual(cutSlices(spans, 1, 150), [
    { from: 1, to: 50, active: [0] },
    { from: 50, to: 100, active: [0, 1] },
    { from: 100, to: 150, active: [1] },
  ]);
  // years with no border at all still get a slice, so every year of the era finds one
  assert.deepEqual(cutSlices([{ from: 20, to: 30 }], 10, 40), [
    { from: 10, to: 20, active: [] },
    { from: 20, to: 30, active: [0] },
    { from: 30, to: 40, active: [] },
  ]);
  // a span that starts before the window and ends after it is one slice
  assert.deepEqual(cutSlices([{ from: 0, to: 1000 }], 650, 1000), [{ from: 650, to: 1000, active: [0] }]);
});

// --- arc kinds -------------------------------------------------------------------------------------
test("arc kinds: a border two states share is inner, a lone edge is outer, one state on both sides is hidden", () => {
  const sq = (x0, y0, x1, y1, p) => turf.polygon([[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]], { p });
  const topo = topology({
    s: turf.featureCollection([sq(70, 10, 71, 11, "a"), sq(71, 10, 72, 11, "b"), sq(70, 11, 71, 12, "a"), sq(75, 10, 76, 11, "c")]),
  });
  const { inner, outer } = arcKinds(topo, "s", (g) => g.properties.p);
  const lines = (ks) => ks.map((k) => feature(topo, { type: "LineString", arcs: [k] }).geometry.coordinates);
  const onLine = (cs, test) => cs.every(([x, y]) => test(x, y));
  // inner: only the a|b border, x = 71 from y 10 to 11
  assert.equal(inner.length, 1);
  assert.ok(onLine(lines(inner)[0], (x, y) => x === 71 && y >= 10 && y <= 11));
  // hidden: the edge between a's two pieces (y = 11, x 70..71) is in neither list
  const all = new Set([...inner, ...outer]);
  const hidden = topo.arcs.map((_, k) => k).filter((k) => !all.has(k));
  assert.ok(hidden.length >= 1);
  for (const cs of lines(hidden)) assert.ok(onLine(cs, (x, y) => y === 11 && x >= 70 && x <= 71));
  // outer: the rest, which includes all of c (lengths in degrees, on the flat lon/lat grid)
  const flat = (cs) => cs.slice(1).reduce((n, c, i) => n + Math.hypot(c[0] - cs[i][0], c[1] - cs[i][1]), 0);
  const outerLen = lines(outer).reduce((n, cs) => n + flat(cs), 0);
  assert.ok(Math.abs(outerLen - (8 + 4)) < 1e-9, `outer edges are ${outerLen}° long`);
});

test("era file: the same snapshot with the same shape keeps its id from slice to slice", () => {
  const a = turf.feature(box(-50, -50, 0, 50), { t: 0 });
  const b = turf.feature(box(0, -50, 50, 50), { t: 1 });
  const a2 = turf.feature(box(-50, -50, -10, 50), { t: 0 }); // same snapshot, cut back by the cleanup
  const territories = [{ polity: "a", from: 0, to: 30 }, { polity: "b", from: 10, to: 30 }];
  const file = eraTopology({ id: "x", from: 0, to: 30 }, [
    { from: 0, to: 10, states: [a] },
    { from: 10, to: 20, states: [a, b] },
    { from: 20, to: 30, states: [a2, b] },
  ], territories);
  const ids = file.slices.map((s) => file.objects[s.object].geometries.map((g) => [g.properties.t, g.id]));
  assert.equal(ids[0][0][1], ids[1][0][1], "a's id changed although its shape did not");
  assert.notEqual(ids[1][0][1], ids[2][0][1], "a's new shape kept the old id");
  assert.equal(ids[1][1][1], ids[2][1][1], "b's id changed although its shape did not");
  assert.deepEqual(file.slices.map((s) => [s.from, s.to]), [[0, 10], [10, 20], [20, 30]]);
  assert.equal(file.slices[0].inner.length, 0, "a alone has no inner border");
  assert.ok(file.slices[1].inner.length > 0, "a and b share a border");
  assert.ok(file.slices[2].inner.length === 0, "after a was cut back they no longer touch");
  for (const g of file.objects.s1.geometries) {
    assert.ok(g.properties.a > 0);
    assert.ok(turf.booleanPointInPolygon(g.properties.l, feature(file, g)), "the label point lies inside its shape");
  }
});

// --- capitals --------------------------------------------------------------------------------------
test("era file: capitals are one more object, with their own years and ids after the shapes", () => {
  const a = turf.feature(box(-50, -50, 0, 50), { t: 0 });
  const caps = [
    { polity: "a", name: "Old", from: 0, to: 15, coordinates: fromPlane([-25, 0]) },
    { polity: "a", name: "New", from: 15, to: 30, coordinates: fromPlane([-10, 10]) },
  ];
  const file = eraTopology({ id: "x", from: 0, to: 30 }, [{ from: 0, to: 10, states: [a] }, { from: 10, to: 30, states: [a] }], [{ polity: "a", from: 0, to: 30 }], caps);
  const pts = feature(file, file.objects.capitals).features;
  assert.deepEqual(pts.map((f) => f.properties), caps.map(({ coordinates, ...rest }) => rest));
  pts.forEach((f, i) => assert.ok(turf.distance(f, turf.point(caps[i].coordinates)) < 0.1, "a capital moved more than 100 m"));
  const shapeIds = file.slices.flatMap((s) => file.objects[s.object].geometries.map((g) => g.id));
  assert.deepEqual([...new Set(shapeIds)], [0]);
  assert.deepEqual(pts.map((f) => f.id), [1, 2], "capital ids follow on after the shape ids");
  assert.equal(eraTopology({ id: "x", from: 0, to: 10 }, [{ from: 0, to: 10, states: [a] }], [{ polity: "a" }]).objects.capitals, undefined);
});

test("capitals: one outside its own land, or with no border in force, is reported for the years it is wrong", () => {
  const slices = [
    { from: 0, to: 10, states: [state("a", box(-50, -50, 0, 50)), state("b", box(0, -50, 50, 50))] },
    { from: 10, to: 20, states: [state("b", box(0, -50, 50, 50))] },
  ];
  const cap = (name, xy, from = 0, to = 20) => ({ polity: "a", name, from, to, coordinates: fromPlane(xy) });
  const rows = capitalProblems([
    cap("Inside", [-25, 0], 0, 10),
    cap("Coast", [-25, 53], 0, 10), // 3 km off a's edge: the coastline is simplified, so this counts as in
    cap("Across", [25, 0], 5, 15), // in b's land, and a ends at 10
    cap("Away", [-25, 80], 0, 10), // 30 km out, on nobody's land
  ], slices);
  assert.deepEqual(rows.map((r) => [r.name, r.from, r.to]), [["Across", 5, 10], ["Across", 10, 15], ["Away", 0, 10]]);
  assert.match(rows[0].problem, /^25 km outside a's land, in b's$/);
  assert.equal(rows[1].problem, "a has no border in force");
  assert.match(rows[2].problem, /^30 km outside a's land, on no state's land$/);
});

// --- the cleanup -----------------------------------------------------------------------------------
test("clip to land: two overlapping borders each keep their own land", async () => {
  // mapshaper's -clip drops most of a shape when shapes in one call overlap: here the island's
  // state vanished entirely. clipToLand clips each border on its own.
  const island = turf.featureCollection([turf.polygon([[[80, 6], [82, 6], [82, 10], [80, 10], [80, 6]]])]);
  const sq = (x0, y0, x1, y1, polity) => turf.polygon([[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]], { polity });
  const out = await clipToLand([sq(79, 5, 83, 11, "isle"), sq(75, 9.5, 81, 20, "main")], island);
  const km2Of = (id) => out.find((f) => f.properties.polity === id)?.properties.area_km2 ?? 0;
  const whole = turf.area(island) / 1e6;
  assert.ok(Math.abs(km2Of("isle") - whole) < 0.001 * whole, `the island's state kept ${Math.round(km2Of("isle"))} of ${Math.round(whole)} km²`);
  assert.ok(km2Of("main") > 5000 && km2Of("main") < 6500, `the mainland state kept ${Math.round(km2Of("main"))} km² of the island`);
});

test("cleanup, two squares: the rule picks the overlap winner, whichever comes first", async () => {
  const big = box(-100, -100, 20, 20), small = box(0, 0, 60, 60); // they overlap on 0..20 x 0..20
  const cases = [
    { a: ["medium", "draft"], b: ["low", "draft"], want: "a", why: "medium confidence beats low" },
    { a: ["low", "draft"], b: ["low", "draft"], want: "b", why: "same confidence; the smaller state wins" },
    { a: ["high", "draft"], b: ["low", "reviewed"], want: "b", why: "reviewed beats draft" },
  ];
  for (const c of cases) {
    const A = state("a", big, ...c.a), B = state("b", small, ...c.b);
    for (const input of [[A, B], [B, A]]) {
      const r = await clean(input);
      assert.deepEqual(holder(r.states, at(10, 10)), [c.want], `${c.why}: wrong winner`);
      assert.equal(r.overlaps.length, 1);
      assert.equal(r.overlaps[0].want, c.want);
      assert.equal(r.overlaps[0].why, c.why);
      assert.deepEqual(r.misplaced, []);
      assert.ok(r.overlapLeftKm2 < 0.5);
      assert.deepEqual(r.unexplained, []);
      assert.deepEqual(r.lost, []);
    }
  }
});

test("cleanup: a small state wholly inside a higher-ranked one is reported hidden", async () => {
  const r = await clean([state("big", box(-100, -100, 100, 100), "high"), state("tiny", box(-10, -10, 10, 10), "low")]);
  assert.deepEqual(r.hidden, ["tiny"]);
  assert.deepEqual(r.unexplained, []);
});

// Five states round a wide unclaimed hole (100 km across). From its top, a thin wedge runs 100 km up
// between a and b: 8 km wide at the mouth, closing to a point. mapshaper's gap fill measures the
// hole as a whole and leaves the wedge; our crack fill must close it and split it down the middle.
// The hole's square corners are corners, not cracks, and must stay open.
// Neighbours share the points along their common borders, as drawn borders do: a straight line
// drawn in km bends a little in degrees, so a long edge without them would not lie on its neighbour's.
const ring = async () => clean([
  state("a", km([[-150, 50], [-50, 50], [-4, 50], [0, 150], [0, 200], [-150, 200]])),
  state("b", km([[4, 50], [50, 50], [150, 50], [150, 200], [0, 200], [0, 150]])),
  state("c", km([[-150, -150], [150, -150], [150, -50], [50, -50], [-50, -50], [-150, -50]])),
  state("d", box(-150, -50, -50, 50)),
  state("e", box(50, -50, 150, 50)),
]);

test("cleanup: a wedge-shaped crack is split down the middle", async () => {
  const r = await ring();
  assert.equal(r.fills.length, 1, "one crack filled");
  const [fill] = r.fills;
  assert.ok(fill.km2 > 300 && fill.km2 < 450, `the wedge is about 400 km², filled ${fill.km2}`);
  assert.deepEqual(fill.owners.map((o) => o.id).sort(), ["a", "b"]);
  for (const o of fill.owners) assert.ok(Math.abs(o.km2 / fill.km2 - 0.5) < 0.05, `${o.id} got ${Math.round((o.km2 / fill.km2) * 100)}%`);
  assert.deepEqual(holder(r.states, at(-1, 100)), ["a"], "left of the middle goes to a");
  assert.deepEqual(holder(r.states, at(1, 100)), ["b"], "right of the middle goes to b");
  assert.deepEqual(r.cracks, [], "no crack left open");
  assert.deepEqual(r.open, []);
  assert.deepEqual(r.unexplained, []);
  assert.deepEqual(r.lost, []);
  assert.ok(r.overlapLeftKm2 < 0.5);
});

test("cleanup: simplifying Voronoi crack dividers keeps sloping hairline cracks compact", async () => {
  const wideLand = turf.featureCollection([km([[-200, -200], [200, -200], [200, 200], [-200, 200]])]);
  const clip = async (s) => cleanSlice(await clipToLand(s, wideLand), wideLand);
  const s1 = [
    state("a", km([[-150, 50], [-50, 50], [-0.25, 50], [11.95, 110], [12, 160], [-150, 160]])),
    state("b", km([[0.25, 50], [50, 50], [150, 50], [150, 160], [12, 160], [12.05, 110]])),
    state("c", km([[-150, -150], [150, -150], [150, -50], [-150, -50]])),
    state("d", box(-150, -50, -50, 50)),
    state("e", box(50, -50, 150, 50)),
  ];
  const s2 = [
    state("a", km([[-150, 50], [-50, 50], [-0.20, 50], [11.97, 110], [12, 160], [-150, 160]])),
    ...s1.slice(1),
  ];
  const r1 = await clip(s1), r2 = await clip(s2);
  for (const r of [r1, r2]) {
    assert.equal(r.fills.length, 3);
    assert.deepEqual(r.unexplained, []);
    assert.deepEqual(r.lost, []);
    assert.ok(r.overlapLeftKm2 < 0.5);
  }
  const topo = eraTopology({ id: "t", from: 0, to: 20 }, [
    { from: 0, to: 10, states: r1.states.map((f, i) => ({ ...f, properties: { ...f.properties, t: i } })) },
    { from: 10, to: 20, states: r2.states.map((f, i) => ({ ...f, properties: { ...f.properties, t: i } })) },
  ], "abcde".split("").map((polity) => ({ polity })));
  const verts = topo.arcs.reduce((s, a) => s + a.length, 0);
  // Before cleaning + simplifying the Voronoi seam, this case produced 591 arcs and 8,898 vertices.
  assert.ok(topo.arcs.length < 150, `too many arcs: ${topo.arcs.length}`);
  assert.ok(verts < 2000, `too many vertices: ${verts}`);
});

test("cleanup: the corners of a wide hole are left alone", async () => {
  const r = await ring();
  assert.deepEqual(holder(r.states, at(0, 0)), [], "the hole stays unclaimed");
  for (const [x, y] of [[-49.5, -49.5], [49.5, -49.5], [-49.5, 49.5], [49.5, 49.5]]) {
    assert.deepEqual(holder(r.states, at(x, y)), [], `the corner at ${x}, ${y} km was filled`);
  }
  assert.ok(r.corners.length >= 4, `${r.corners.length} corners reported`);
  for (const c of r.corners) assert.ok(c.longKm < 20);
});

// --- the whole era build, with worker threads ------------------------------------------------------
test("era build: two states over three slices, cleaned in worker threads", async () => {
  const polities = [
    { id: "a", capitals: [{ name: "A town", coordinates: fromPlane([-50, 0]), from: 0, to: 60 }], territories: [{ from: 0, to: 60, confidence: "medium", status: "draft", note: "n", sources: ["s"], geometry: box(-100, -50, 10, 50) }] },
    { id: "b", territories: [{ from: 30, to: 100, confidence: "low", status: "draft", sources: ["s"], geometry: box(0, -50, 100, 50) }] },
  ];
  const { built, atSea, outside } = await buildEras(polities, { x: [0, 100], y: [100, 200] }, land, { workers: 2 });
  assert.equal(atSea, 0);
  assert.equal(outside, 0);
  assert.equal(built.length, 1, "era y has no borders, so no file");
  const [{ era, file, slices, capitals }] = built;
  assert.deepEqual(feature(file, file.objects.capitals).features.map((f) => f.properties.name), ["A town"]);
  assert.deepEqual(capitals, [], "the capital lies inside its own state");
  assert.equal(era.id, "x");
  assert.deepEqual(file.slices.map((s) => [s.from, s.to]), [[0, 30], [30, 60], [60, 100]]);
  assert.deepEqual(file.territories.map((t) => t.polity), ["a", "b"]);
  assert.equal(file.territories[0].note, "n");
  assert.equal(file.territories[0].geometry, undefined);
  // 30–60: they overlap on 0..10 km; a (medium) beats b (low), and they now share a border
  assert.equal(slices[1].overlaps.length, 1);
  assert.equal(slices[1].overlaps[0].got, "a");
  assert.ok(file.slices[1].inner.length > 0);
  assert.equal(file.slices[0].inner.length, 0);
  const s1 = feature(file, file.objects[file.slices[1].object]).features;
  assert.deepEqual(s1.filter((f) => turf.booleanPointInPolygon(at(5, 0), f)).map((f) => file.territories[f.properties.t].polity), ["a"]);
});
