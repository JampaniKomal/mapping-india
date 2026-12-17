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
    id: "test", name: "Test", short_name: "Test", wikidata: "Q1", color: "#123456", capitals: [],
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

test("short_name is required and short", () => {
  assert.match(run([polity({ short_name: undefined })]).errors.join(), /missing "short_name"/);
  const { errors, warnings } = run([polity({ short_name: "A Very Long State Name Here" })]);
  assert.deepEqual(errors, []);
  assert.match(warnings.join(), /short_name" is 27 characters/);
});

test("wikidata must be a Q id; missing is only a warning", () => {
  assert.match(run([polity({ wikidata: "11774" })]).errors.join(), /"wikidata" must look like/);
  assert.match(run([polity({ wikidata: "Q0" })]).errors.join(), /"wikidata" must look like/);
  const { errors, warnings } = run([polity({ wikidata: undefined })]);
  assert.deepEqual(errors, []);
  assert.match(warnings.join(), /no "wikidata" id/);
});

test("summary over 160 characters gives a warning", () => {
  assert.match(run([polity({ summary: "x".repeat(161) })]).warnings.join(), /keep it under 160/);
});

test("date_precision, begin_change, end_change and method", () => {
  const ok = (t) => assert.deepEqual(run([polity({}, t)]).errors, []);
  const bad = (t, re) => assert.match(run([polity({}, t)]).errors.join(), re);
  ok({ date_precision: "circa", begin_change: "conquest", end_change: "era-edge", method: "drawn from located places" });
  ok({ date_precision: { from: "exact", to: "century" } });
  ok({ date_precision: { to: "decade" } });
  bad({ date_precision: "about" }, /date_precision/);
  bad({ date_precision: { from: "exact", until: "circa" } }, /date_precision/);
  bad({ date_precision: {} }, /date_precision/);
  bad({ begin_change: "invasion" }, /"begin_change" must be one of/);
  bad({ end_change: "" }, /"end_change" must be one of/);
  bad({ method: 3 }, /"method" must be text/);
});

const boss = () => polity({ id: "boss", name: "Boss", short_name: "Boss" });
const under = (overlords) => polity({ overlords });
const period = (over = {}) => ({ overlord: "boss", relation: "vassal", from: 120, to: 150, sources: ["s1"], ...over });

test("a good overlord period passes", () => {
  const { errors, warnings } = run([boss(), under([period(), period({ relation: "tributary", from: 150, to: 180 })])]);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
});

test("bad overlord periods are rejected", () => {
  const errs = (o, extra = [boss()]) => run([...extra, under(o)]).errors.join();
  assert.match(errs([period({ overlord: "ghost" })]), /unknown overlord "ghost"/);
  assert.match(errs([period({ overlord: "test" })]), /its own overlord/);
  assert.match(errs([period({ relation: "ally" })]), /"relation" must be one of vassal, tributary/);
  assert.match(errs([period({ sources: [] })]), /needs at least one source/);
  assert.match(errs([period({ sources: ["nope"] })]), /unknown source "nope"/);
  assert.match(errs([period({ from: 150, to: 120 })]), /must be before/);
  assert.match(errs([period(), period({ from: 140, to: 160 })]), /overlap in time; a state has one overlord at a time/);
  assert.match(errs("not a list"), /"overlords" must be a list/);
});

test("overlord periods outside either state's years give warnings", () => {
  const { errors, warnings } = run([boss(), under([period({ from: 250, to: 260 })])]);
  assert.deepEqual(errors, []);
  assert.match(warnings.join(), /test has no territory in these years/);
  assert.match(warnings.join(), /the overlord boss has no territory in these years/);
});
