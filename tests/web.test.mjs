// The site's map code that runs without a browser: who holds what in a year, how every district and
// edge looks, label placement, the timeline and the panels' text. Node strips the TypeScript types.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { feature } from "topojson-client";
import { loadData } from "../scripts/lib/validate.mjs";
import { buildAtlas } from "../scripts/build.mjs";
import { ALPHA, boxOf, boxOfBorder, decode, districtUnder, edgesOf, frameAt, historyOf, lookAt, overlordAt, stage } from "../web/src/map/atlas.ts";
import { Fader } from "../web/src/map/fade.ts";
import { dotMesh, edgeMesh, flat, landMesh } from "../web/src/map/mesh.ts";
import { REPO, changeText, editUrl, fmtArea, fmtSpan, formatView, issueUrl, parseView, parseYear, recentEvent, splitNote } from "../web/src/panels.ts";
import { find, nearestYear, pieceNames } from "../web/src/find.ts";
import { changes, draftFrom, missing, paint } from "../web/src/edit.ts";
import { mayAsk } from "../web/src/count.ts";
import { place } from "../web/src/map/collide.ts";
import { ticks, keyYear, advance } from "../web/src/timeline.ts";
import { miniRegions, miniTopology, polity } from "./helpers.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

// On the twelve squares of tests/helpers.mjs: "a" holds the north from 0 and loses n3 n4 at 20; "b"
// holds the middle from 10 to 30, and is a's tributary, then its vassal. a's capital moves at 15.
function atlas() {
  const a = polity({ id: "a", name: "A Empire", color: "#ff0000", capitals: [
    { name: "Old", coordinates: [80.5, 24.5], from: 0, to: 15 },
    { name: "New", coordinates: [81.5, 24.5], from: 15, to: 30 },
  ] }, { from: 0, to: 20, regions: "north", confidence: "high" });
  a.data.territories.push({ ...a.data.territories[0], from: 20, to: 30, regions: "n1 n2" });
  const b = polity({ id: "b", name: "B Kingdom", color: "#0000ff", overlords: [
    { overlord: "a", relation: "tributary", from: 12, to: 16, sources: ["s1"] },
    { overlord: "a", relation: "vassal", from: 18, to: 25, sources: ["s1"] },
    { overlord: "missing", relation: "vassal", from: 26, to: 29, sources: ["s1"] },
  ] }, { from: 10, to: 30, regions: "middle" });
  const { atlas } = buildAtlas({ polities: [a, b], events: [], sources: {}, regions: miniRegions() });
  return decode(miniTopology(), JSON.parse(JSON.stringify(atlas))); // what the browser gets: plain JSON
}
const id = (A, name) => A.regions.index.get(name);
/** The numbers of the edges between two districts (or a district and nothing). */
const between = (A, p, q) => {
  const [x, y] = [p, q].map((n) => (n ? id(A, n) : -1));
  const out = [];
  A.left.forEach((l, k) => ((l === x && A.right[k] === y) || (l === y && A.right[k] === x)) && out.push(k));
  assert.ok(out.length, `no edge between ${p} and ${q}`);
  return out;
};
/** A year's look, row by row (whole numbers). */
const lookIn = (A, y) => {
  const look = lookAt(A, frameAt(A, y), y);
  return (row) => [...look.subarray(row * 4, row * 4 + 4)].map(Math.round);
};

test("web: every district, edge and capital has its own row in a year's look", () => {
  const A = atlas(), E = A.left.length;
  assert.deepEqual([A.shapes.length, A.lines.length, A.dots.length], [12, E, 2]);
  assert.ok(A.lines.every((l) => l.length > 1 && l[0].length === 2));
  assert.deepEqual(A.rows, { outline: 12, left: 12 + E, right: 12 + 2 * E, capital: 12 + 3 * E, mark: 14 + 3 * E, end: 14 + 4 * E });
  assert.equal(lookAt(A, frameAt(A, 5), 5).length, 4 * A.rows.mark);
  assert.deepEqual([A.first, A.last], [0, 29]);
});

test("web: a year's frame says who holds each district, and what each looks like", () => {
  const A = atlas();
  const names = (y) => frameAt(A, y).holder.map((b) => (b ? A.states[b.state].id : "-")).join("");
  assert.equal(names(5), "aaaa--------");
  assert.equal(names(10), "aaaabbbb----");
  assert.equal(names(20), "aa--bbbb----");
  const row = lookIn(A, 20);
  assert.deepEqual(row(id(A, "n1")), [255, 0, 0, Math.round(255 * ALPHA.high)]);
  assert.deepEqual(row(id(A, "m3")), [0, 0, 255, Math.round(255 * ALPHA.low)]);
  assert.deepEqual(row(id(A, "n3")), [0, 0, 0, 0], "land no state holds");
});

test("web: an edge is a border between two states, an outer edge, or hidden inside one", () => {
  const A = atlas();
  const kind = (y, p, q) => {
    const row = lookIn(A, y);
    return [...new Set(between(A, p, q).map((k) => (([outer, inner]) => (inner ? "inner" : outer ? "outer" : "hidden"))(row(A.rows.outline + k))))].join();
  };
  assert.equal(kind(10, "n1", "m1"), "inner");
  assert.equal(kind(10, "n1", "n2"), "hidden");
  assert.equal(kind(10, "n1", null), "outer", "the coast");
  assert.equal(kind(5, "n1", "m1"), "outer", "nobody holds the middle yet");
  assert.equal(kind(10, "s1", "s2"), "hidden", "between two empty districts");
  assert.equal(kind(20, "n2", "n3"), "outer");
  // the selected state's outline: exactly the edges around its land
  const want = [...between(A, "n1", null), ...between(A, "n1", "m1"), ...between(A, "n2", null), ...between(A, "n2", "m2"), ...between(A, "n2", "n3")];
  assert.deepEqual(edgesOf(A, frameAt(A, 20), 0), want.sort((x, y) => x - y));
});

test("web: a vassal or tributary gets its overlord's colour just inside its own border", () => {
  const A = atlas(), b = A.states[1];
  // b's own side of an edge: "whole #ff0000", "dashed #ff0000" or "none"
  const strip = (y, p, q) => {
    const row = lookIn(A, y), k = between(A, p, q)[0], own = frameAt(A, y).holder[A.left[k]]?.state === 1 ? 0 : 1;
    const [left, right] = [row(A.rows.left + k), row(A.rows.right + k)], whole = row(A.rows.outline + k).slice(2);
    assert.deepEqual([[left, right][1 - own][3], whole[1 - own]], [0, 0], "no strip on the other side");
    const [r, g, bl, a] = [left, right][own];
    return a ? `${whole[own] ? "whole" : "dashed"} ${r},${g},${bl}` : "none";
  };
  assert.deepEqual([11, 12, 16, 18, 27].map((y) => overlordAt(b, y)?.relation ?? null), [null, "tributary", null, "vassal", "vassal"]);
  assert.equal(strip(11, "n1", "m1"), "none");
  assert.equal(strip(12, "n1", "m1"), "dashed 255,0,0");
  assert.equal(strip(20, "m1", "s1"), "whole 255,0,0", "along its outer edge too");
  assert.equal(strip(27, "n1", "m1"), "none", "an overlord the map does not know draws no strip");
  const row = lookIn(A, 20), [k] = between(A, "m1", "m2");
  assert.deepEqual([row(A.rows.left + k)[3], row(A.rows.right + k)[3]], [0, 0], "and none inside its land");
});

test("web: capitals show in their own years, and only while the state is on the map", () => {
  const A = atlas();
  const on = (y) => A.dots.filter((_, i) => lookIn(A, y)(A.rows.capital + i)[3]).map((c) => c.name);
  assert.deepEqual(on(14), ["Old"]);
  assert.deepEqual(on(15), ["New"]);
  assert.deepEqual(on(30), []);
});

test("web: the district under a finger, or none at sea", () => {
  const A = atlas();
  assert.equal(districtUnder(A, 80.5, 24.5), id(A, "n1"));
  assert.equal(districtUnder(A, 81.5, 24.5), id(A, "n2"));
  assert.equal(districtUnder(A, 60, 10), null);
});

test("web: years with nothing new between them share a stage, so a step costs nothing", () => {
  const A = atlas();
  assert.equal(stage(A, 0), stage(A, 9));
  assert.notEqual(stage(A, 9), stage(A, 10));
  assert.notEqual(stage(A, 11), stage(A, 12), "an overlord period starts");
  assert.notEqual(stage(A, 14), stage(A, 15), "a capital moves");
  assert.equal(stage(A, -50), 0);
  assert.equal(stage(A, 5000), A.cuts.length);
});

test("web: a place's history lists its holders in order and joins one state's spans", () => {
  const A = atlas();
  const spans = (name) => historyOf(A, id(A, name)).map((s) => `${A.states[s.state].id} ${s.from}-${s.to}`);
  assert.deepEqual(spans("n1"), ["a 0-30"], "a's two borders are one span here");
  assert.deepEqual(spans("n3"), ["a 0-20"]);
  assert.deepEqual(spans("s1"), []);
});

test("web: a place's history starts a new span when its state takes a new name", () => {
  const A = atlas();
  A.borders.find((b) => b.state === A.byId.get("a") && b.from === 20).name = "House of A";
  assert.deepEqual(
    historyOf(A, id(A, "n1")).map((s) => `${s.name} ${s.from}-${s.to}`),
    [`${A.states[A.byId.get("a")].name} 0-20`, "House of A 20-30"],
  );
});

test("web: a border's box, to fly to", () => {
  const A = atlas();
  assert.deepEqual(boxOfBorder(A, A.borders.find((b) => b.from === 20)), [80, 24, 82, 25]);
  assert.deepEqual(boxOf({ type: "MultiPolygon", coordinates: [[[[1, 2], [3, 0], [2, 5], [1, 2]]], [[[-1, 1], [0, 1], [0, 2], [-1, 1]]]] }), [-1, 0, 3, 5]);
});

test("web: a colour appears as itself and leaves as itself, never through black", () => {
  const look = (...rows) => new Float32Array(rows.flat()), none = [0, 0, 0, 0];
  let drawn = 0;
  // two rows: a colour, and four plain numbers
  const f = new Fader(look(none, none), [1, 2], () => drawn++);
  f.to(look([200, 100, 50, 128], [255, 0, 0, 0]), false);
  assert.deepEqual([...f.now], [200, 100, 50, 128, 255, 0, 0, 0]);
  f.to(look([200, 100, 50, 128], [255, 0, 0, 0]), false);
  assert.equal(drawn, 1, "nothing to draw when the look stays the same");
  f.to(look(none, [0, 255, 0, 0]), false);
  assert.deepEqual([...f.now], [200, 100, 50, 0, 0, 255, 0, 0], "the colour stays while it fades out");
  // halfway through fading in a new colour from nothing, the colour is already the new one
  let now = 0;
  const frames = [];
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  const real = performance.now.bind(performance);
  performance.now = () => now;
  try {
    f.to(look([10, 20, 30, 200], [0, 255, 0, 255]));
    frames.shift()((now = 150));
    assert.deepEqual([...f.now], [10, 20, 30, 100, 0, 255, 0, 127.5]);
    // a newer look takes over from there, and the older one stops
    f.to(look([30, 40, 50, 100], none));
    const [older, newer] = frames.splice(0);
    older((now = 200));
    assert.equal(frames.length, 0);
    newer((now = 300));
    assert.deepEqual([...f.now], [20, 30, 40, 100, 0, 127.5, 0, 63.75]);
  } finally {
    delete globalThis.requestAnimationFrame;
    performance.now = real;
  }
});

test("web: a district's triangles cover its land, holes left out, on the test map and the real one", () => {
  const ring = (points) => Math.abs(points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % points.length][1] - y * points[(i + 1) % points.length][0], 0)) / 2;
  const area = (shape) => (shape.type === "Polygon" ? [shape.coordinates] : shape.coordinates).reduce((sum, [outer, ...holes]) => sum + ring(outer.map(flat)) - holes.reduce((s, h) => s + ring(h.map(flat)), 0), 0);
  const check = (shapes) => {
    const { corners, triangles } = landMesh(shapes), covered = shapes.map(() => 0);
    const at = (n) => [corners[3 * n], corners[3 * n + 1]];
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = triangles.subarray(i, i + 3), d = corners[3 * a + 2];
      assert.ok(corners[3 * b + 2] === d && corners[3 * c + 2] === d, "a triangle lies in one district");
      covered[d] += ring([at(a), at(b), at(c)]);
    }
    shapes.forEach((s, d) => assert.ok(Math.abs(covered[d] / area(s) - 1) < 0.01, `district ${d}: ${covered[d]} of ${area(s)}`));
  };
  const box = (w, s, e, n) => [[w, s], [e, s], [e, n], [w, n], [w, s]];
  check([...atlas().shapes, { type: "Polygon", coordinates: [box(70, 10, 80, 20), box(72, 12, 74, 14).reverse()] }]);
  const { topo } = loadData(root).regions;
  check(topo.objects.regions.geometries.map((g) => feature(topo, g).geometry));
});

test("web: an edge is a ribbon that keeps its width round a bend and closes up on itself", () => {
  const corners = (line) => {
    const { corners: c, triangles } = edgeMesh([line]);
    assert.equal(triangles.length, 6 * (line.length - 1), "two triangles between two points");
    return Array.from({ length: c.length / 9 }, (_, i) => { const [x, y, ox, oy, ex, ey, side, along, edge] = c.subarray(9 * i, 9 * i + 9); return { x, y, ox, oy, ex, ey, side, along, edge }; });
  };
  const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-5, `${why ?? "expected"}: ${a}, not ${b}`);
  // eastward along the equator, then north: the left is north (up, where y shrinks), then west
  const bend = corners([[70, 0], [80, 0], [80, 10]]);
  assert.deepEqual(bend.map((c) => c.side), [1, -1, 1, -1, 1, -1]);
  near(bend[0].ox, 0); near(bend[0].oy, -1); near(bend[4].ox, -1); near(bend[4].oy, 0);
  near(Math.hypot(bend[2].ox, bend[2].oy), Math.SQRT2, "the corner of a right angle lies further out");
  near(bend[2].ox, -1); near(bend[2].oy, -1);
  // it reaches a little past its two ends, and nowhere else
  near(bend[0].ex, -1); near(bend[4].ey, -1); near(Math.abs(bend[2].ex) + Math.abs(bend[2].ey), 0);
  near(bend[2].along, 10 / 360, "how far along");
  // nearly straight back: the corner does not shoot out
  assert.ok(corners([[70, 0], [80, 0], [70, 0.1]]).every((c) => Math.hypot(c.ox, c.oy) < 2.001));
  // a loop has no ends, and its last corner is its first
  const loop = corners([[70, 0], [80, 0], [80, 10], [70, 0]]);
  assert.ok(loop.every((c) => Math.abs(c.ex) + Math.abs(c.ey) === 0));
  near(loop[0].ox, loop[6].ox); near(loop[0].oy, loop[6].oy);
  // a capital is one point: its place, the zoom it shows from, its number
  assert.deepEqual([...dotMesh([{ coordinates: [0, 0], zoom: 0 }, { coordinates: [-180, 0], zoom: 4.5 }]).corners], [0.5, 0.5, 0, 0, 0, 0.5, 4.5, 1]);
});

test("web: labels place largest first, step off capital dots, and hide when they do not fit", () => {
  const L = (x, y, areaPx, w = 60, h = 14) => ({ spots: [{ x, y }], w, h, areaPx });
  const dys = (...args) => place(...args).map((p) => p && p.dy);
  // a big state's label sits on a dot: it moves above it (negative offset)
  assert.ok(dys([L(100, 100, 1e6)], [{ x: 100, y: 100 }])[0] < 0);
  // no dot: it stays centred
  assert.deepEqual(dys([L(100, 100, 1e6)], []), [0]);
  // the space above the dot is taken by a bigger state's label: it goes below instead
  const [, below] = dys([L(100, 80, 1e7), L(100, 100, 1e6)], [{ x: 100, y: 100 }]);
  assert.ok(below > 0, `offset ${below}`);
  // two labels on the same spot: the bigger state keeps it and a small one hides, whatever the order
  assert.deepEqual(dys([L(100, 100, 1e6), L(100, 100, 3000)], []), [0, null]);
  assert.deepEqual(dys([L(100, 100, 3000), L(100, 100, 1e6)], []), [null, 0]);
  // between two dots there is no room one step up or down: a state with enough land steps twice as far
  const dots = [{ x: 90, y: 92 }, { x: 110, y: 108 }];
  assert.ok(Math.abs(dys([L(100, 100, 1e5)], dots)[0]) > 20);
  assert.deepEqual(dys([L(100, 100, 3000)], dots), [null]);
  // a state smaller on screen than half its label hides
  assert.deepEqual(dys([L(100, 100, 60 * 14 * 0.4)], []), [null]);
  // boxed in on all three spots: hides
  const crowd = [L(100, 70, 1e7, 200, 40), L(100, 100, 1e7, 200, 40), L(100, 130, 1e7, 200, 40)];
  assert.equal(dys([...crowd, L(100, 100, 1e5)], []).at(-1), null);
});

test("web: a big state's label takes its first spot that is on screen and not under a panel", () => {
  const screen = [0, 0, 800, 600], title = [0, 0, 300, 100];
  const spots = (...at) => place([{ spots: at.map(([x, y]) => ({ x, y })), w: 60, h: 14, areaPx: 1e6 }], [], screen, [title])[0];
  assert.deepEqual(spots([400, 300], [500, 300]), { spot: 0, dx: 0, dy: 0 }, "the first is fine");
  assert.deepEqual(spots([280, 50], [500, 300]), { spot: 1, dx: 0, dy: 0 }, "the first is under the title");
  assert.deepEqual(spots([-200, 300], [790, 300], [500, 300]), { spot: 2, dx: 0, dy: 0 }, "the first is off screen, the second cut by its edge");
  assert.deepEqual(spots([-200, 300], [-500, 300]), { spot: 0, dx: 0, dy: 0 }, "none on screen: the first, for when the map is dragged");
  assert.equal(spots([280, 50]), null, "half a name under a panel is worse than none");
});

test("web: a big state's label moves a little when none of its spots is free", () => {
  const screen = [0, 0, 800, 600], title = [0, 0, 300, 100];
  const one = (at, dots = [], areaPx = 1e6) => place([{ spots: at.map(([x, y]) => ({ x, y })), w: 60, h: 14, areaPx }], dots, screen, [title])[0];
  // its land lies behind the title and shows only below it: the name hangs just under the title
  const under = one([[200, 40], [200, 85]]);
  assert.deepEqual([under.spot, under.dx], [1, 0]);
  assert.ok(85 + under.dy - 8 >= 100 && under.dy <= 28, `moved ${under.dy}`);
  // cut by the edge of the screen: it moves in from the edge, no further than it must
  const edge = one([[775, 300]]);
  assert.ok(edge.dx <= -7 && edge.dx >= -8 && edge.dy === 0, `moved ${edge.dx}, ${edge.dy}`);
  // a middle-sized state's name may move too, up to a quarter of the state's width; a small one's stays put
  assert.deepEqual([one([[775, 300]], [], 3000).dx, one([[775, 300]], [], 1500).dx], [-8, 0]);
  // no name wanders far
  assert.equal(one([[200, 85]], [], 3000), null);
  assert.equal(one([[200, 40]]), null);
});

// --- timeline (3.2) ---------------------------------------------------------------------------------
test("web: the timeline shows only the events inside its years", () => {
  const t = ticks([{ year: 0, text: "too early" }, { year: 325, text: "middle" }, { year: 650, text: "too late" }], 1, 649);
  assert.deepEqual(t.map((e) => e.text), ["middle"]);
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


test("web: panels format dates, changes, areas and the caption's event", () => {
  assert.equal(fmtSpan({ from: 335, to: 500 }), "335 – 499 CE");
  assert.equal(fmtSpan({ from: 335, to: 500 }, "circa"), "c. 335 – c. 499 CE");
  assert.equal(fmtSpan({ from: 335, to: 500 }, { from: "exact", to: "century" }), "335 – c. 499 CE");
  assert.equal(fmtSpan({ from: 647, to: 648 }), "647 CE", "a single year");
  assert.equal(changeText({ begin_change: "conquest", end_change: "unknown" }), "Begins with conquest.");
  assert.equal(changeText({ begin_change: "unknown", end_change: "collapse" }), "Ends with the state's collapse.");
  assert.equal(changeText({ begin_change: "founding", end_change: "treaty" }), "Begins with the state's founding; ends with a treaty.");
  assert.equal(changeText({}), null);
  assert.deepEqual(splitNote("Berar is annexed. (for Daulatabad: Imperial Gazetteer vol. 11 p.201) Then peace."), { said: "Berar is annexed. Then peace.", read: "Read for Daulatabad only: Imperial Gazetteer vol. 11 p.201." });
  assert.deepEqual(splitNote("Won in 1574. (Smith 1914 p.5; for Nasik: Ray 1931 p.6)"), { said: "Won in 1574. (Smith 1914 p.5; for Nasik: Ray 1931 p.6)", read: null }, "a page for the sentence stays with it");
  assert.equal(fmtArea(2_345_678), "2.3 million km²");
  assert.equal(fmtArea(331_400), "331,000 km²");
  assert.equal(fmtArea(4_260), "4300 km²");
  const events = [{ year: 10, text: "a" }, { year: 30, text: "b" }, { year: 30, text: "c" }];
  assert.equal(recentEvent(events, 9), null);
  assert.equal(recentEvent(events, 29).text, "a");
  assert.equal(recentEvent(events, 30).text, "c", "the later of two in one year");
  assert.equal(recentEvent(events, 49).text, "c");
  assert.equal(recentEvent(events, 50), null, "20 years on, the caption goes");
});

test("web: a year or a view that was cut or mistyped in the address is left out", () => {
  assert.deepEqual(["1526", "1526.4", "", "0", "abc", "1e999", null].map((s) => parseYear(s)), [1526, 1526, null, null, null, null, null]);
  assert.deepEqual(["72.1,8", "72.1,8,x,20", "", null].map((s) => parseView(s)), [null, null, null, null]);
});

test("web: an area just under a million is written as a million, never as 1000,000", () => {
  assert.match(fmtArea(999_700), /million/);
  assert.match(fmtArea(999_400), /^999,000/);
});

test("web: the search finds states, places and old capitals, and goes to a year they are on the map", () => {
  const A = atlas(), a = A.byId.get("a"), b = A.byId.get("b");
  assert.deepEqual(find(A, "k"), []); // one letter is too few
  assert.deepEqual(find(A, "kingD").map((f) => [f.kind, f.id]), [["state", b]]); // any word of the name, in any case
  assert.deepEqual(find(A, "m1").map((f) => [f.kind, f.id]), [["place", id(A, "m1")]]);
  A.regions.districts[id(A, "m1")].today = ["New Town"];
  assert.deepEqual(find(A, "new t").map((f) => [f.kind, f.id, f.name]), [["place", id(A, "m1"), "New Town"]]); // by today's name
  const [old] = find(A, "Old");
  assert.deepEqual([old.kind, old.id, old.year], ["state", a, 0]); // a capital leads to its state, in its own time
  assert.deepEqual([3, 12, 99].map((y) => nearestYear(A, b, y)), [10, 12, 29]);
});

test("web: the editor's list knows the names of today, and names two places of one name apart", () => {
  const data = loadData(root), A = decode(data.regions.topo, JSON.parse(JSON.stringify(buildAtlas(data).atlas)));
  for (const [id, today] of Object.entries(data.names)) A.regions.districts[A.regions.index.get(id)].today = today;
  const names = pieceNames(A), at = (name) => A.regions.districts[names.get(name)]?.id;
  assert.equal(at("Patna"), undefined, "which of the two?");
  assert.equal(at("Patna (Bihar)"), "pataliputra");
  assert.equal(at("Mumbai"), at("Bombay"));
  assert.equal(new Set(names.values()).size, A.regions.districts.length, "every piece of land can be found by a name");
  const all = A.regions.districts.reduce((n, d) => n + new Set([d.name, ...(d.today ?? [])]).size, 0);
  assert.equal(names.size, all, "no two names are the same");
});

test("web: the editor names the state's own other borders a draft would replace, and refuses a link GitHub would lose", () => {
  const A = atlas(), before = frameAt(A, 5).borders.find((b) => b.state === A.byId.get("a"));
  const draft = { ...draftFrom(A, before, 5), from: 1, last: 24 }; // a's next border begins in 20
  assert.deepEqual(changes(A, draft, before).own, [{ from: 20, to: 24, lost: [] }]);
  draft.set = paint(draft.set, id(A, "n1"), A.regions, false);
  assert.deepEqual(changes(A, draft, before).own, [{ from: 20, to: 24, lost: [id(A, "n1")] }]);
  draft.source = "Smith, A History (1914), p. 12";
  assert.equal(missing(draft, changes(A, draft, before), A), null);
  draft.why = "x".repeat(6000);
  assert.match(missing(draft, changes(A, draft, before), A), /too long/);
});

test("web: ?view= round-trips and refuses nonsense", () => {
  assert.deepEqual(parseView(formatView([66.123, 8, 92, 30.456])), [66.12, 8, 92, 30.46]);
  for (const bad of [null, "", "1,2,3", "a,b,c,d", "92,8,66,30", "66,30,92,8", "66,8,92,90"]) assert.equal(parseView(bad), null, bad);
});

test("web: 'Data file' and 'Report a mistake' open the right page on GitHub", () => {
  assert.equal(editUrl("data/polities/gupta.json"), `https://github.com/${REPO}/edit/main/data/polities/gupta.json`);
  const issue = new URL(issueUrl({ id: "gupta", name: "Gupta Empire" }, { from: 335, to: 500 }, 400, "https://x.test/?year=400"));
  assert.equal(issue.pathname, `/${REPO}/issues/new`);
  assert.equal(issue.searchParams.get("template"), "1-report-a-mistake.yml");
  assert.equal(issue.searchParams.get("title"), "Mistake: Gupta Empire (335-499)");
  assert.equal(issue.searchParams.get("state_id"), "gupta");
  assert.equal(issue.searchParams.get("state_name"), "Gupta Empire");
  assert.equal(issue.searchParams.get("years"), "335-499");
  assert.equal(issue.searchParams.get("link"), "https://x.test/?year=400");
  // GitHub forgets what a reader types into a large box that a link has filled in
  const form = readFileSync(new URL("../.github/ISSUE_TEMPLATE/1-report-a-mistake.yml", import.meta.url), "utf8").replace(/\r/g, "");
  const lines = [...form.matchAll(/type: input\n {4}id: (\w+)/g)].map((m) => m[1]);
  for (const k of issue.searchParams.keys()) assert.ok(["template", "title", ...lines].includes(k), `${k} is a one-line field of the form`);
  // the build passes each state's file on; every one must exist, with / separators
  for (const { file } of buildAtlas(loadData(root)).notes.states) {
    assert.ok(existsSync(join(root, file)), file);
    assert.match(file, /^data\/polities\/[a-z0-9-]+\.json$/);
  }
});

test("visits: only the published map asks, and not a browser that already says no", () => {
  assert.equal(mayAsk("jampanikomal.github.io", {}), true);
  assert.equal(mayAsk("localhost", {}), false);
  assert.equal(mayAsk("someone.github.io", {}), false);
  assert.equal(mayAsk("jampanikomal.github.io", { globalPrivacyControl: true }), false);
  assert.equal(mayAsk("jampanikomal.github.io", { doNotTrack: "1" }), false);
});
