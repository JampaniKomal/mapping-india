// The two files the build writes from the data (scripts/build.mjs), and where names go.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as turf from "@turf/turf";
import { buildAtlas } from "../scripts/build.mjs";
import { labelPoint } from "../scripts/lib/label.mjs";
import { contains } from "../scripts/lib/regions.mjs";
import { miniRegions, polity } from "./helpers.mjs";

const regions = miniRegions();
const sources = { s1: { citation: "Some atlas" } };

test("borders.json holds the whole timeline; notes.json holds the text, in the same order", () => {
  const b = polity({ id: "b", name: "B", capitals: [{ name: "B-pur", coordinates: [80.5, 24.5], from: 100, to: 200 }],
    overlords: [{ overlord: "a", relation: "vassal", from: 120, to: 150, note: "why", sources: ["s1"] }] }, { note: "b's land", name: "House of B" });
  const a = polity({ id: "a", name: "A", summary: "First." }, { from: 50, to: 90, note: "a, early" });
  a.data.territories.push({ ...a.data.territories[0], from: 90, to: 300, regions: "middle -m2", note: "a, later" });
  const { atlas, notes } = buildAtlas({ polities: [b, a], events: [{ year: 9, text: "y" }, { year: 3, text: "x" }], sources, regions });
  assert.deepEqual(atlas.states.map((s) => [s.id, s.from, s.to]), [["a", 50, 300], ["b", 100, 200]]);
  assert.deepEqual(atlas.borders.map((t) => [atlas.states[t.state].id, t.from, t.to]), [["a", 50, 90], ["a", 90, 300], ["b", 100, 200]]);
  assert.deepEqual(notes.borders.map((n) => n.note), ["a, early", "a, later", "b's land"], "notes line up with the borders");
  assert.deepEqual(atlas.borders[1].districts.map((i) => regions.districts[i].id), ["m1", "m3", "m4"]);
  assert.equal(atlas.borders[1].km2, [4, 6, 7].reduce((n, i) => n + regions.districts[i].km2, 0));
  assert.equal(atlas.borders[2].name, "House of B");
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
  // several pieces: on the biggest
  const [bx] = labelPoint({ type: "MultiPolygon", coordinates: [poly([[60, 10], [61, 10], [61, 11], [60, 11]]).coordinates, square.coordinates] });
  assert.equal(bx, 72);
});
