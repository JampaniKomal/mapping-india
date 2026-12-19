// The new site's map code that runs without a browser: decoding an era file into one source, the
// state values for a year, and label placement. Node strips the TypeScript types on import.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as turf from "@turf/turf";
import { fromPlane } from "../scripts/lib/cleanup.mjs";
import { eraTopology } from "../scripts/lib/eras.mjs";
import { decodeEra, sliceAt, targets, eraFor, hexA } from "../web/src/map/era.ts";
import { place } from "../web/src/map/collide.ts";
import { segments, pct, labelShift, ticks, keyYear, advance } from "../web/src/timeline.ts";
import { ribbon } from "../scripts/lib/eras.mjs";

const km = (pts) => turf.polygon([[...pts, pts[0]].map(fromPlane)]).geometry;
const box = (x0, y0, x1, y1) => km([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
const polities = new Map([
  ["a", { id: "a", name: "A Empire", short_name: "A", color: "#ff0000" }],
  ["b", { id: "b", name: "B Kingdom", short_name: "B", color: "#0000ff" }],
]);

// a alone, then a beside b, then a cut back so they no longer touch; a's capital moves at 15
function era() {
  const a = turf.feature(box(-50, -50, 0, 50), { t: 0 });
  const b = turf.feature(box(0, -50, 50, 50), { t: 1 });
  const a2 = turf.feature(box(-50, -50, -10, 50), { t: 0 });
  const territories = [
    { polity: "a", from: 0, to: 30, confidence: "high", status: "draft" },
    { polity: "b", from: 10, to: 30, confidence: "low", status: "draft" },
  ];
  const caps = [
    { polity: "a", name: "Old", from: 0, to: 15, coordinates: fromPlane([-25, 0]) },
    { polity: "a", name: "New", from: 15, to: 30, coordinates: fromPlane([-30, 10]) },
  ];
  const file = eraTopology({ id: "x", from: 0, to: 30 }, [
    { from: 0, to: 10, states: [a] },
    { from: 10, to: 20, states: [a, b] },
    { from: 20, to: 30, states: [a2, b] },
  ], territories, caps);
  // what the browser gets: plain JSON
  return { file: JSON.parse(JSON.stringify(file)), territories };
}

test("web: an era file decodes into one source with a unique id per feature", () => {
  const { file } = era();
  const e = decodeEra(file, polities);
  const ids = e.source.features.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length, "two features share an id");
  const kinds = (k) => e.source.features.filter((f) => f.properties.kind === k);
  // a's first shape (slices 0 and 1), b's shape (slices 1 and 2), a's cut-back shape (slice 2)
  assert.equal(kinds("area").length, 3);
  assert.equal(kinds("capital").length, 2);
  assert.equal(kinds("arc").length, e.arcKinds.size);
  assert.deepEqual(e.shapes.map((s) => s.map((x) => x.polity)), [["a"], ["a", "b"], ["a", "b"]]);
  assert.equal(e.shapes[0][0].id, e.shapes[1][0].id, "a keeps its feature while its shape is unchanged");
  assert.notEqual(e.shapes[1][0].id, e.shapes[2][0].id);
  assert.deepEqual(e.capitals.map((c) => [c.name, c.from, c.to]), [["Old", 0, 15], ["New", 15, 30]]);
  // fill colour carries the confidence
  const fill = (id) => e.source.features.find((f) => f.id === id).properties.fill;
  assert.equal(fill(e.shapes[1][0].id), hexA("#ff0000", 0.62));
  assert.equal(fill(e.shapes[1][1].id), hexA("#0000ff", 0.34));
  // every arc id lies above every shape and capital id
  const maxOther = Math.max(...kinds("area").concat(kinds("capital")).map((f) => f.id));
  assert.ok(kinds("arc").every((f) => f.id > maxOther));
  assert.ok(kinds("arc").every((f) => f.geometry.type === "LineString" && f.geometry.coordinates.length >= 2));
});

test("web: arc kinds per slice match the era file", () => {
  const { file } = era();
  const e = decodeEra(file, polities);
  const base = Math.min(...e.arcKinds.keys()) - Math.min(...file.slices.flatMap((s) => [...s.inner, ...s.outer]));
  file.slices.forEach((s, i) => {
    for (const k of s.inner) assert.equal(e.arcKinds.get(base + k)[i], 2);
    for (const k of s.outer) assert.equal(e.arcKinds.get(base + k)[i], 1);
    const drawn = [...e.arcKinds.values()].filter((v) => v[i] > 0).length;
    assert.equal(drawn, s.inner.length + s.outer.length, `slice ${i} draws arcs it should not`);
  });
});

test("web: a year's targets show exactly that slice and its capitals", () => {
  const e = decodeEra(era().file, polities);
  assert.deepEqual([0, 9, 10, 19, 20, 29].map((y) => sliceAt(e, y)), [0, 0, 1, 1, 2, 2]);
  for (const year of [5, 12, 17, 25]) {
    const t = targets(e, year);
    const i = sliceAt(e, year);
    const on = new Set(e.shapes[i].map((s) => s.id));
    for (const f of e.source.features) {
      const v = t.get(f.id);
      assert.ok(v, `feature ${f.id} has no target`);
      if (f.properties.kind === "area") assert.equal(v.o, on.has(f.id) ? 1 : 0);
      if (f.properties.kind === "arc") {
        const k = e.arcKinds.get(f.id)[i];
        assert.deepEqual(v, { outer: k === 1 ? 1 : 0, inner: k === 2 ? 1 : 0 });
      }
    }
    const caps = e.capitals.filter((c) => t.get(c.id).o === 1).map((c) => c.name);
    assert.deepEqual(caps, [year < 15 ? "Old" : "New"]);
  }
  assert.equal(eraFor([{ from: 1, to: 650 }, { from: 650, to: 1000 }], 650).from, 650);
  assert.equal(eraFor([{ from: 1, to: 650 }], 650), undefined);
});

test("web: labels place largest first, step off capital dots, and hide when they do not fit", () => {
  const L = (x, y, areaPx, w = 60, h = 14) => ({ x, y, w, h, areaPx });
  // a big state's label sits on a dot: it moves above it (negative offset)
  assert.ok(place([L(100, 100, 1e6)], [{ x: 100, y: 100 }])[0] < 0);
  // no dot: it stays centred
  assert.deepEqual(place([L(100, 100, 1e6)], []), [0]);
  // the space above the dot is taken by a bigger state's label: it goes below instead
  const [, below] = place([L(100, 80, 1e7), L(100, 100, 1e6)], [{ x: 100, y: 100 }]);
  assert.ok(below > 0, `offset ${below}`);
  // two labels on the same spot: the bigger state keeps it and the other hides, whatever the order
  assert.deepEqual(place([L(100, 100, 1e6), L(100, 100, 1e5)], []), [0, null]);
  assert.deepEqual(place([L(100, 100, 1e5), L(100, 100, 1e6)], []), [null, 0]);
  // a state smaller on screen than half its label hides
  assert.deepEqual(place([L(100, 100, 60 * 14 * 0.4)], []), [null]);
  // boxed in on all three spots: hides
  const crowd = [L(100, 70, 1e7, 200, 40), L(100, 100, 1e7, 200, 40), L(100, 130, 1e7, 200, 40)];
  assert.equal(place([...crowd, L(100, 100, 1e5)], []).at(-1), null);
});

// --- timeline (3.2) ---------------------------------------------------------------------------------
test("web: the ribbon names the biggest state of each span and merges repeats", () => {
  const { file } = era();
  // slice 0: a alone; slice 1: a (5,000 km wide) beside b (same size, so the first found stays);
  // slice 2: a cut back, so b is bigger
  const r = ribbon(file);
  assert.deepEqual(r.map((s) => [s.from, s.to, s.polity]), [[0, 20, "a"], [20, 30, "b"]]);
  const empty = { slices: [{ from: 0, to: 5, object: "s0" }], objects: { s0: { type: "GeometryCollection", geometries: [] } }, territories: [] };
  assert.deepEqual(ribbon(empty), [{ from: 0, to: 5, polity: null }]);
});

test("web: the timeline joins eras, fills years with no era, and places events", () => {
  const index = {
    generated: "", gap_km: 10,
    eras: [
      { id: "e0", from: 1, to: 650, file: "", slices: 2, ribbon: [{ from: 1, to: 300, polity: "a" }, { from: 300, to: 650, polity: "b" }] },
      { id: "e1", from: 650, to: 1000, file: "", slices: 1, ribbon: [{ from: 650, to: 1000, polity: "b" }] },
      { id: "e3", from: 1300, to: 1526, file: "", slices: 1 },
    ],
  };
  assert.deepEqual(segments(index).map((s) => [s.from, s.to, s.polity]), [[1, 300, "a"], [300, 1000, "b"], [1000, 1526, null]], "the gap and an era without a ribbon are one empty stretch");
  assert.equal(pct(1, 1, 649), 0);
  assert.equal(pct(649, 1, 649), 100);
  assert.equal(pct(325, 1, 649), 50);
  assert.deepEqual([2, 50, 97].map(labelShift), [-15, -50, -85]);
  const t = ticks([{ year: 0, text: "too early" }, { year: 325, text: "middle" }, { year: 650, text: "too late" }], 1, 649);
  assert.deepEqual(t.map((e) => [e.text, e.at]), [["middle", 50]]);
});

test("web: keys move the year and stop at the ends; Play runs at its speed and stops at the end", () => {
  assert.equal(keyYear("ArrowRight", false, 100, 1, 649), 101);
  assert.equal(keyYear("ArrowRight", true, 100, 1, 649), 110);
  assert.equal(keyYear("ArrowLeft", true, 5, 1, 649), 1);
  assert.equal(keyYear("ArrowRight", true, 645, 1, 649), 649);
  assert.equal(keyYear("Home", false, 300, 1, 649), 1);
  assert.equal(keyYear("End", false, 300, 1, 649), 649);
  assert.equal(keyYear("a", false, 300, 1, 649), null);
  assert.deepEqual(advance(100, 1000, 649, 25), { pos: 125, done: false });
  assert.deepEqual(advance(640, 1000, 649, 25), { pos: 649, done: true });
});

