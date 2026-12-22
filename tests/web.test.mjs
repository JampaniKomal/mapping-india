// The new site's map code that runs without a browser: decoding an era file into one source, the
// state values for a year, and label placement. Node strips the TypeScript types on import.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as turf from "@turf/turf";
import { fromPlane } from "../scripts/lib/cleanup.mjs";
import { eraTopology } from "../scripts/lib/eras.mjs";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadData } from "../scripts/lib/validate.mjs";
import { decodeEra, sliceAt, targets, eraFor, hexA, bboxOf, overlordAt } from "../web/src/map/era.ts";
import { REPO, changeText, editUrl, fileFor, fmtArea, fmtSpan, formatView, issueUrl, parseView, recentEvent } from "../web/src/panels.ts";
import { place } from "../web/src/map/collide.ts";
import { ticks, keyYear, advance } from "../web/src/timeline.ts";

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

test("web: overlords drive D7 vassal and tributary targets inside a single shape's years", () => {
  const withOv = new Map([
    ["a", { id: "a", name: "A Empire", short_name: "A", color: "#ff0000" }],
    ["b", {
      id: "b",
      name: "B Kingdom",
      short_name: "B",
      color: "#0000ff",
      overlords: [
        { overlord: "a", relation: "tributary", from: 12, to: 16 },
        { overlord: "a", relation: "vassal", from: 18, to: 25 },
        { overlord: "missing", relation: "vassal", from: 26, to: 29 },
      ],
    }],
  ]);
  const e = decodeEra(era().file, withOv);
  const bId = e.shapes[1].find((s) => s.polity === "b").id;
  assert.equal(overlordAt(withOv.get("b"), 11), null);
  assert.equal(overlordAt(withOv.get("b"), 12).relation, "tributary");
  assert.equal(overlordAt(withOv.get("b"), 16), null);
  assert.equal(overlordAt(withOv.get("b"), 18).relation, "vassal");
  assert.deepEqual(targets(e, 10).get(bId), { o: 1, ov: 0, ot: 0 });
  assert.deepEqual(targets(e, 12).get(bId), { o: 1, ov: 0, ot: 1 });
  assert.deepEqual(targets(e, 16).get(bId), { o: 1, ov: 0, ot: 0 });
  assert.deepEqual(targets(e, 20).get(bId), { o: 1, ov: 1, ot: 0 });
  assert.deepEqual(targets(e, 27).get(bId), { o: 1, ov: 0, ot: 0 }, "unknown overlord draws no strip");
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


test("web: area features carry their state and a box to fly to", () => {
  const e = decodeEra(era().file, polities);
  const areas = e.source.features.filter((f) => f.properties.kind === "area");
  assert.ok(areas.every((f) => polities.has(f.properties.polity)));
  const [a, b] = e.shapes[1];
  assert.equal(a.polity, "a");
  // a spans x -50..0 km and b 0..50 km around the plane's origin: a's box lies west of b's
  assert.ok(a.bbox[0] < a.bbox[2] && a.bbox[1] < a.bbox[3]);
  assert.ok(Math.abs(a.bbox[2] - b.bbox[0]) < 1e-6, "a's east edge is b's west edge");
  assert.deepEqual(bboxOf({ type: "MultiPolygon", coordinates: [[[[1, 2], [3, 0], [2, 5], [1, 2]]], [[[-1, 1], [0, 1], [0, 2], [-1, 1]]]] }), [-1, 0, 3, 5]);
});

test("web: panels format dates, changes, areas and the caption's event", () => {
  assert.equal(fmtSpan({ from: 335, to: 500 }), "335 – 499 CE");
  assert.equal(fmtSpan({ from: 335, to: 500, date_precision: "circa" }), "c. 335 – c. 499 CE");
  assert.equal(fmtSpan({ from: 335, to: 500, date_precision: { from: "exact", to: "century" } }), "335 – c. 499 CE");
  assert.equal(changeText({ begin_change: "conquest", end_change: "era-edge" }), "Begins with conquest.");
  assert.equal(changeText({ begin_change: "unknown", end_change: "collapse" }), "Ends with the state's collapse.");
  assert.equal(changeText({ begin_change: "founding", end_change: "treaty" }), "Begins with the state's founding; ends with a treaty.");
  assert.equal(changeText({}), null);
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

test("web: ?view= round-trips and refuses nonsense", () => {
  assert.deepEqual(parseView(formatView([66.123, 8, 92, 30.456])), [66.12, 8, 92, 30.46]);
  for (const bad of [null, "", "1,2,3", "a,b,c,d", "92,8,66,30", "66,30,92,8", "66,8,92,90"]) assert.equal(parseView(bad), null, bad);
});

test("web: 'Edit this border' opens the state's real file, in the year's era folder", () => {
  const p = { id: "gupta", name: "Gupta Empire", files: ["data/staging/e0/gupta.json", "data/staging/e1/gupta.json"] };
  assert.equal(fileFor(p, "e1"), "data/staging/e1/gupta.json");
  assert.equal(fileFor(p, "e0"), "data/staging/e0/gupta.json");
  assert.equal(fileFor(p, null), "data/staging/e0/gupta.json");
  assert.equal(fileFor({ id: "maurya" }, "e0"), "data/polities/maurya.json", "an old build without files");
  assert.equal(editUrl(p, "e1"), `https://github.com/${REPO}/edit/main/data/staging/e1/gupta.json`);
  const issue = new URL(issueUrl(p, { from: 335, to: 500 }, 400, "https://x.test/?year=400"));
  assert.equal(issue.pathname, `/${REPO}/issues/new`);
  assert.equal(issue.searchParams.get("template"), "1-report-a-mistake.yml");
  assert.equal(issue.searchParams.get("title"), "Mistake: Gupta Empire (335-499)");
  assert.equal(issue.searchParams.get("state_id"), "gupta");
  assert.equal(issue.searchParams.get("state_name"), "Gupta Empire");
  assert.equal(issue.searchParams.get("years"), "335-499");
  assert.match(issue.searchParams.get("whats_wrong"), /Viewed year 400: https:\/\/x\.test\/\?year=400/);
  // the build passes each state's files on (see scripts/build.mjs); every one must exist, with / separators
  const root = fileURLToPath(new URL("..", import.meta.url));
  for (const { file, mergedFrom = [], data } of loadData(root, { staging: true }).polities) {
    for (const f of [file, ...mergedFrom]) {
      assert.ok(existsSync(join(root, f)), `${data?.id}: ${f}`);
      assert.match(f.split("\\").join("/"), /^data\/(staging\/e\d|polities)\/[a-z0-9-]+\.json$/);
    }
  }
});
