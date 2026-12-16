import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadData, validate, ringSelfIntersects } from "../scripts/lib/validate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sources = { s1: { citation: "Some atlas" } };
const square = [[70, 20], [72, 20], [72, 22], [70, 22], [70, 20]];

const polity = (over = {}, terr = {}) => ({
  file: `data/polities/${over.id ?? "test"}.json`,
  data: {
    id: "test", name: "Test", color: "#123456", capitals: [],
    territories: [{ from: 100, to: 200, confidence: "low", status: "draft", note: "n", sources: ["s1"],
      geometry: { type: "Polygon", coordinates: [square] }, ...terr }],
    ...over,
  },
});
const run = (polities, events = []) => validate({ polities, sources, events });

test("the repo's own data passes, drafts included", () => {
  const data = loadData(root, { staging: true });
  assert.ok(data.polities.length > 0, "no data found");
  assert.deepEqual(validate(data).errors, []);
});

test("a good polity passes", () => {
  assert.deepEqual(run([polity()]).errors, []);
});

test("from must be before to", () => {
  assert.match(run([polity({}, { from: 300, to: 200 })]).errors.join(), /must be before/);
});

test("ring must be closed", () => {
  const open = square.slice(0, 4);
  assert.match(run([polity({}, { geometry: { type: "Polygon", coordinates: [open] } })]).errors.join(), /at least 4|not closed/);
  const open5 = [[70, 20], [72, 20], [72, 22], [70, 22], [70, 21]];
  assert.match(run([polity({}, { geometry: { type: "Polygon", coordinates: [open5] } })]).errors.join(), /not closed/);
});

test("bow-tie border is rejected", () => {
  const bowtie = [[70, 20], [72, 22], [72, 20], [70, 22], [70, 20]];
  assert.ok(ringSelfIntersects(bowtie));
  assert.ok(!ringSelfIntersects(square));
  assert.match(run([polity({}, { geometry: { type: "Polygon", coordinates: [bowtie] } })]).errors.join(), /crosses itself/);
});

test("unknown source and missing source are rejected", () => {
  assert.match(run([polity({}, { sources: ["nope"] })]).errors.join(), /unknown source/);
  assert.match(run([polity({}, { sources: [] })]).errors.join(), /at least one source/);
});

test("time ranges of one polity may not overlap", () => {
  const p = polity();
  p.data.territories.push({ ...p.data.territories[0], from: 150, to: 250 });
  assert.match(run([p]).errors.join(), /overlap in time/);
});

test("file name must match id, ids unique", () => {
  assert.match(run([{ ...polity(), file: "data/polities/other.json" }]).errors.join(), /file name must match/);
  assert.match(run([polity(), polity()]).errors.join(), /duplicate id/);
});

test("swapped lat/lon gives a warning", () => {
  const swapped = square.map(([a, b]) => [b, a]);
  const { warnings } = run([polity({}, { geometry: { type: "Polygon", coordinates: [swapped] } })]);
  assert.match(warnings.join(), /swapped/);
});

test("source url must be https or null", () => {
  const errs = (url) => validate({ polities: [polity()], sources: { s1: { citation: "Some atlas", url } }, events: [] }).errors.join();
  assert.match(errs("javascript:alert(1)"), /https URL/);
  assert.match(errs("http://example.org/atlas"), /https URL/);
  assert.equal(errs("https://example.org/atlas"), "");
  assert.equal(errs(null), "");
});

test("events must point at real polities", () => {
  assert.match(run([polity()], [{ year: 150, text: "x", polities: ["ghost"] }]).errors.join(), /unknown polity/);
});
