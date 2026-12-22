import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { formatData, kindOf } from "../scripts/lib/format.mjs";
import { readRegions } from "../scripts/lib/regions.mjs";
import { miniRegions } from "./helpers.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : f.endsWith(".json") && !f.endsWith(".topo.json") ? [p] : [];
});
const R = readRegions(JSON.parse(readFileSync(join(root, "data", "regions", "regions.topo.json"), "utf8")));

test("every data file in the repo is formatted (run npm run format)", () => {
  const files = walk(join(root, "data"));
  assert.ok(files.length > 0);
  const bad = files.filter((f) => {
    const text = readFileSync(f, "utf8");
    return text !== formatData(JSON.parse(text), kindOf(relative(root, f)), R);
  });
  assert.deepEqual(bad.map((f) => relative(root, f)), []);
});

test("coordinates on one line, numbers as JavaScript prints them, newline at the end", () => {
  const text = formatData({ id: "x", capitals: [{ name: "c", coordinates: [74.0, 17.5] }] }, "polity");
  assert.match(text, /"coordinates": \[74, 17\.5\]\n/);
  assert.ok(text.endsWith("}\n"));
  assert.ok(!text.includes("\r"));
});

test("a border's districts come out in the map's order and the fewest words; a wrong list is left alone", () => {
  const tidy = (regions) => JSON.parse(formatData({ territories: [{ regions }] }, "polity", miniRegions())).territories[0].regions;
  assert.equal(tidy("s1  n4 n3 n2 n1"), "north s1");
  assert.equal(tidy("m1 m1 m3 m4"), "middle -m2");
  assert.equal(tidy("n1 nowhere"), "n1 nowhere");
});

test("known keys go in a fixed order; unknown keys keep theirs, after them", () => {
  const text = formatData({ territories: [{ regions: "n1", status: "draft", from: 1, zz: 1, to: 2, aa: 2 }], name: "X", id: "x" }, "polity");
  const order = [...text.matchAll(/"(\w+)":/g)].map((m) => m[1]);
  assert.deepEqual(order, ["id", "name", "territories", "from", "to", "status", "regions", "zz", "aa"]);
});

test("other lists stay one item per line; arrays of numbers stay on one line", () => {
  const text = formatData({ e0: [1, 650], keys: ["a", "b"] });
  assert.equal(text, '{\n  "e0": [1, 650],\n  "keys": [\n    "a",\n    "b"\n  ]\n}\n');
});

test("formatting twice changes nothing, and values survive", () => {
  const v = { id: "x", name: "Ā–ś \"q\"", capitals: [{ to: 9, from: 1, coordinates: [1.25, -0.5], name: "c" }], territories: [] };
  const once = formatData(v, "polity");
  assert.equal(formatData(JSON.parse(once), "polity"), once);
  assert.deepEqual(JSON.parse(once), v);
});

test("file kinds", () => {
  assert.equal(kindOf("data/staging/e0/gupta.json"), "polity");
  assert.equal(kindOf("data\\polities\\gupta.json"), "polity");
  assert.equal(kindOf("data/staging/e0/events.json"), "events");
  assert.equal(kindOf("data/sources.json"), "sources");
  assert.equal(kindOf("data/staging/eras.json"), "other");
});
