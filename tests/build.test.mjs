// The two files the build writes from the data (scripts/build.mjs), and where names go.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as turf from "@turf/turf";
import { buildAtlas } from "../scripts/build.mjs";
import { yearAsGeoJson } from "../scripts/export.mjs";
import { labelPoint, sparePoints } from "../scripts/lib/label.mjs";
import { contains } from "../scripts/lib/regions.mjs";
import { miniRegions, polity } from "./helpers.mjs";

const regions = miniRegions();
const sources = { s1: { citation: "Some atlas" } };

test("borders.json holds the whole timeline; notes.json holds the text, in the same order", () => {
  const b = polity({ id: "b", name: "B", capitals: [{ name: "B-pur", coordinates: [80.5, 24.5], from: 100, to: 200 }],
    overlords: [{ overlord: "a", relation: "vassal", from: 120, to: 150, note: "why", sources: ["s1"] }] }, { note: "b's land", name: "House of B", short_name: "Old B" });
  const a = polity({ id: "a", name: "A", summary: "First." }, { from: 50, to: 90, note: "a, early" });
  a.data.territories.push({ ...a.data.territories[0], from: 90, to: 300, regions: "middle -m2", note: "a, later" });
  const { atlas, notes } = buildAtlas({ polities: [b, a], events: [{ year: 9, text: "y" }, { year: 3, text: "x" }], sources, regions });
  assert.deepEqual(atlas.states.map((s) => [s.id, s.from, s.to]), [["a", 50, 300], ["b", 100, 200]]);
  assert.deepEqual(atlas.borders.map((t) => [atlas.states[t.state].id, t.from, t.to]), [["a", 50, 90], ["a", 90, 300], ["b", 100, 200]]);
  assert.deepEqual(notes.borders.map((n) => n.note), ["a, early", "a, later", "b's land"], "notes line up with the borders");
  assert.deepEqual(atlas.borders[1].districts.map((i) => regions.districts[i].id), ["m1", "m3", "m4"]);
  assert.equal(atlas.borders[1].km2, [4, 6, 7].reduce((n, i) => n + regions.districts[i].km2, 0));
  assert.equal(atlas.borders[2].name, "House of B");
  assert.equal(atlas.borders[2].short_name, "Old B", "its own map label for these years");
  assert.ok(!("note" in atlas.borders[2]), "the text stays out of the file the map starts with");
  assert.deepEqual(atlas.states[1].overlords, [{ overlord: "a", relation: "vassal", from: 120, to: 150 }]);
  assert.deepEqual(notes.states[1].overlords, [{ note: "why", sources: ["s1"] }]);
  assert.equal(notes.states[0].summary, "First.");
  assert.equal(notes.states[0].file, "data/polities/a.json");
  assert.deepEqual(atlas.events.map((e) => e.text), ["x", "y"], "events in order of years");
});

test("a name hangs inside its land: in the middle if there is room, else at the roomiest spot", () => {
  const poly = (...rings) => turf.polygon(rings.map((r) => [...r, r[0]])).geometry;
  const square = poly([[70, 10], [74, 10], [74, 14], [70, 14]]);
  assert.deepEqual(labelPoint(square), [72, 12]);
  // a thin L: its middle lies outside it
  const ell = poly([[70, 10], [80, 10], [80, 11], [71, 11], [71, 20], [70, 20]]);
  assert.ok(contains(ell, labelPoint(ell)));
  // a dumbbell with a thin neck: not on the neck, where the middle is
  const bell = poly([[70, 10], [74, 10], [74, 11.9], [78, 11.9], [78, 10], [82, 10], [82, 14], [78, 14], [78, 12.1], [74, 12.1], [74, 14], [70, 14]]);
  const [x] = labelPoint(bell);
  assert.ok(x < 74 || x > 78, `the name sits on the neck at ${x}`);
  // the state's name before: it stays while there is room, and moves when it would sit on the edge
  assert.deepEqual(labelPoint(square, [72.5, 12.2]), [72.5, 12.2]);
  assert.deepEqual(labelPoint(square, [73.9, 12]), [72, 12]);
  // several pieces: on the biggest
  const [bx] = labelPoint({ type: "MultiPolygon", coordinates: [poly([[60, 10], [61, 10], [61, 11], [60, 11]]).coordinates, square.coordinates] });
  assert.equal(bx, 72);
});

test("a big state's name has spare spots, each on its land and some way from the others", () => {
  const box = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];
  const spare = sparePoints({ type: "Polygon", coordinates: box(70, 10, 80, 11) }, [71, 10.5]);
  assert.ok(spare.length >= 2 && spare.length <= 7);
  for (const [x, y] of spare) assert.ok(x > 71.5 && x < 80 && y > 10 && y < 11, `${x}, ${y}`);
  // east-west counts less, because a name is wider than tall
  for (const a of spare) for (const b of [[71, 10.5], ...spare]) assert.ok(a === b || Math.hypot((a[0] - b[0]) * 0.41, a[1] - b[1]) > 0.2, `${a} and ${b}`);
  const parts = { type: "MultiPolygon", coordinates: [box(70, 10, 76, 14), box(85, 20, 90, 24), box(95, 5, 95.2, 5.2)] };
  assert.ok(sparePoints(parts, [73, 12]).some(([x]) => x > 85 && x < 90), "a second big part gets one too");
  assert.ok(!sparePoints(parts, [73, 12]).some(([x]) => x > 94), "a tiny island does not");
});

test("one year as GeoJSON holds the states of that year, with the overlord of that year", () => {
  const under = polity({ overlords: [{ overlord: "lord", relation: "vassal", from: 100, to: 150, sources: ["s1"] }] });
  const at = (year) => yearAsGeoJson({ polities: [under], regions: miniRegions() }, year).features;
  assert.deepEqual([at(99).length, at(100).length, at(199).length, at(200).length], [0, 1, 1, 0]);
  assert.deepEqual([at(100)[0].properties.overlord, at(150)[0].properties.overlord], ["lord", null]);
  assert.match(at(100)[0].geometry.type, /Polygon$/);
});
