import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { formatData, kindOf } from "../scripts/lib/format.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : f.endsWith(".json") ? [p] : [];
});

test("every data file in the repo is formatted (run npm run format)", () => {
  const files = walk(join(root, "data"));
  assert.ok(files.length > 0);
  const bad = files.filter((f) => {
    const text = readFileSync(f, "utf8");
    return text !== formatData(JSON.parse(text), kindOf(relative(root, f)));
  });
  assert.deepEqual(bad.map((f) => relative(root, f)), []);
});

test("coordinates on one line, numbers as JavaScript prints them, newline at the end", () => {
  const text = formatData({ id: "x", territories: [{ from: 1, to: 2, geometry: { type: "Polygon", coordinates: [[[74.0, 17.5], [75, 18], [74.0, 17.5]]] } }] }, "polity");
  assert.match(text, /"coordinates": \[\[\[74, 17\.5\], \[75, 18\], \[74, 17\.5\]\]\]\n/);
  assert.ok(text.endsWith("}\n"));
  assert.ok(!text.includes("\r"));
});

test("known keys go in a fixed order; unknown keys keep theirs, after them", () => {
  const text = formatData({ territories: [{ geometry: { coordinates: [], type: "Polygon" }, status: "draft", from: 1, zz: 1, to: 2, aa: 2 }], name: "X", id: "x" }, "polity");
  const order = [...text.matchAll(/"(\w+)":/g)].map((m) => m[1]);
  assert.deepEqual(order, ["id", "name", "territories", "from", "to", "status", "geometry", "type", "coordinates", "zz", "aa"]);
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
