// The map of districts: lists of words to districts and back, outlines, sides of edges, places.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as turf from "@turf/turf";
import { compress, contains, districtAt, expand, km2Of, outline, readRegions, sides } from "../scripts/lib/regions.mjs";
import { miniRegions } from "./helpers.mjs";

const R = miniRegions();
const ids = (words, map = R) => expand(words, map).set.map((i) => map.districts[i].id);
const real = readRegions(JSON.parse(readFileSync(new URL("../data/regions/regions.topo.json", import.meta.url), "utf8")));

test("a border is a list of districts and regions, with a minus to leave one out", () => {
  assert.deepEqual(ids("n1 s2"), ["n1", "s2"]);
  assert.deepEqual(ids("middle -m2 n4"), ["n4", "m1", "m3", "m4"]);
  assert.deepEqual(ids("  -m2   middle "), ["m1", "m3", "m4"], "the order of the words does not matter");
});

test("mistakes in the list are named, with a suggestion", () => {
  const bad = (words) => expand(words, R).problems.join("; ");
  assert.equal(bad("north -n1"), "");
  assert.match(bad(""), /no districts/);
  assert.match(bad(undefined), /no districts/);
  assert.match(bad("nroth"), /no district or region "nroth" \(did you mean north/);
  assert.match(bad("n1 -n2"), /"-n2" takes away a district that is not in the list/);
  assert.match(bad("north -north"), /leave out districts, not a whole region/);
  assert.match(bad("n1 n1"), /"n1" is there twice/);
  assert.match(bad("n1 -n1"), /no districts/);
});

test("the shortest list for the same land, always in the map's order", () => {
  const short = (words) => compress(expand(words, R).set, R);
  assert.equal(short("n4 n3 n2 n1"), "north");
  assert.equal(short("m3 m1 m4"), "middle -m2");
  assert.equal(short("s2 n1"), "n1 s2");
  assert.equal(short("m1 m2"), "m1 m2", "leaving two of four out is no shorter");
  for (const words of ["north middle -m3 s1", "n2 n3 middle south"]) assert.deepEqual(ids(short(words)), ids(words));
});

test("an outline has no lines between its own districts, and its area is the sum of theirs", () => {
  const g = outline(expand("n1 n2 m1 m2", R).set, R);
  assert.equal(turf.area(g).toFixed(0), turf.area(turf.polygon([[[80, 23], [82, 23], [82, 25], [80, 25], [80, 23]]])).toFixed(0));
  const two = outline(expand("n1 s4", R).set, R);
  assert.equal(two.type, "MultiPolygon");
  assert.equal(two.coordinates.length, 2);
  const set = expand("malwa nimar", real).set;
  const off = turf.area(outline(set, real)) / 1e6 / km2Of(set, real) - 1;
  assert.ok(Math.abs(off) < 0.001, `the outline of Malwa and Nimar is ${(off * 100).toFixed(2)}% off its districts' areas`);
});

test("every edge knows the district on its left and on its right", () => {
  for (const map of [R, real]) {
    const { left, right } = sides(map);
    const arcs = map.topo.arcs;
    let checked = 0;
    for (let k = 0; k < arcs.length; k += map === R ? 1 : 37) {
      assert.ok(left[k] >= 0 || right[k] >= 0, `edge ${k} borders no district`);
      assert.notEqual(left[k], right[k]);
      // a point just left of the edge's first step lies in the left district
      const t = map.topo.transform;
      const at = (p) => (t ? [p[0] * t.scale[0] + t.translate[0], p[1] * t.scale[1] + t.translate[1]] : p);
      const [a, b] = [at(arcs[k][0]), at(arcs[k][1])];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), e = Math.min(1e-4, len / 20);
      const side = (s) => [(a[0] + b[0]) / 2 - (s * e * (b[1] - a[1])) / len, (a[1] + b[1]) / 2 + (s * e * (b[0] - a[0])) / len];
      assert.equal(districtAt(side(1), map, 0), left[k], `edge ${k}: wrong district on the left`);
      assert.equal(districtAt(side(-1), map, 0), right[k], `edge ${k}: wrong district on the right`);
      checked++;
    }
    assert.ok(checked > 10);
  }
});

test("a place finds its district; one just off the coast counts as in the nearest", () => {
  const at = (x, y, reach) => R.districts[districtAt([x, y], R, reach)]?.id;
  assert.equal(at(80.5, 24.5), "n1");
  assert.equal(at(83.5, 22.5), "s4");
  assert.equal(at(84.05, 22.02), "s4", "within about 12 km");
  assert.equal(at(84.05, 22.02, 0), undefined);
  assert.equal(at(90, 22), undefined);
  assert.ok(contains(turf.polygon([[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], [[1, 1], [1, 3], [3, 3], [3, 1], [1, 1]]]).geometry, [0.5, 0.5]));
  assert.ok(!contains(turf.polygon([[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], [[1, 1], [1, 3], [3, 3], [3, 1], [1, 1]]]).geometry, [2, 2]), "inside a hole");
  for (const [name, x, y] of [["ujjain", 75.78, 23.18], ["delhi", 77.23, 28.65], ["kathmandu", 85.32, 27.7], ["goa", 73.83, 15.5], ["lahore", 74.33, 31.57]])
    assert.equal(real.districts[districtAt([x, y], real)].id, name);
});

test("the real map: ids are unique, every district has land, a region and a sensible size", () => {
  const all = [...real.districts.map((d) => d.id), ...real.groups.keys()];
  assert.equal(new Set(all).size, all.length);
  for (const d of real.districts) {
    assert.match(d.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(d.km2 > 0, `${d.id} has no land`);
    assert.ok(real.groups.has(d.group), `${d.id}: unknown region ${d.group}`);
  }
  for (const g of real.groups.values()) assert.ok(g.members.length, `${g.id} has no districts`);
  assert.equal(real.districts[real.index.get("aksai-chin")].empty, 1800, "the frontier rule is on the map");
});
