import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadData, validate } from "../scripts/lib/validate.mjs";
import { miniRegions, polity } from "./helpers.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sources = { s1: { citation: "Some atlas" } };
const regions = miniRegions();
const run = (polities, events = []) => validate({ polities, sources, events, regions });

test("the repo's own data passes", () => {
  const data = loadData(root);
  assert.ok(data.polities.length > 0, "no data found");
  assert.deepEqual(validate(data).errors, []);
});

test("a good polity passes", () => {
  assert.deepEqual(run([polity()]).errors, []);
});

test("from must be before to", () => {
  assert.match(run([polity({}, { from: 300, to: 200 })]).errors.join(), /must be before/);
});

test("a book named in a note must be in the sources", () => {
  const books = Object.fromEntries(["s1", "logan1887", "wilberforce1916", "igi1909", "hutchison1933", "stein1900", "stein1907"].map((k) => [k, { citation: k }]));
  const errs = (note, ...list) => validate({ polities: [polity({}, { note, sources: list })], sources: books, events: [], regions }).errors.join();
  assert.equal(errs("x. (Logan 1887 p.4; Imperial Gazetteer vol. 2 p.3)", "logan1887", "igi1909"), "");
  assert.match(errs("x. (Logan 1887 p.4)", "s1"), /names Logan, so "sources" must list "logan1887"/);
  assert.match(errs("x. (Wilberforce-Bell 1916 p.4)", "s1"), /must list "wilberforce1916"/);
  assert.match(errs("x. (for y: Imperial Gazetteer vol. 2 p.3)", "s1"), /must list "igi1909"/);
  assert.match(errs("x. (Hutchison and Vogel vol. 1 p.50)", "s1"), /must list "hutchison1933"/);
  assert.match(errs("x. (Stein vol. 2 p.433)", "s1"), /must list "stein1900" or "stein1907"/);
  assert.equal(errs("x. (Stein vol. 2 p.433)", "stein1900"), "");
  assert.equal(errs("Taken in 1887. (Unknown 1900 p.4)", "s1"), "", "a year or an unknown book names no source");
});

test("the list of districts must make sense", () => {
  const errs = (regions) => run([polity({}, { regions })]).errors.join();
  assert.equal(errs("north -n2 s1"), "");
  assert.match(errs(undefined), /"regions": no districts/);
  assert.match(errs("nowhere"), /there is no district or region "nowhere"/);
  assert.match(errs("n1 -n2"), /takes away a district that is not in the list/);
  assert.match(run([polity({}, { geometry: { type: "Polygon", coordinates: [] } })]).errors.join(), /lists of districts now/);
});

test("two states cannot hold one district in the same year", () => {
  const other = (terr) => polity({ id: "other", name: "Other" }, terr);
  assert.deepEqual(run([polity(), other({ regions: "n3" })]).errors, []);
  assert.deepEqual(run([polity(), other({ regions: "n2", from: 200, to: 300 })]).errors, [], "one after the other is fine");
  const { errors } = run([polity(), other({ regions: "north", from: 150, to: 300 })]);
  assert.equal(errors.length, 1, "one line for the pair, not one per district");
  assert.match(errors[0], /test and other both hold n1, n2 in 150\.\.200/);
});

test("the frontier rule: some land stays empty, or may not be shown as one state, from a year on", () => {
  const errs = (id, regions, from, to) => run([polity({ id, name: id }, { regions, from, to })]).errors.join();
  assert.equal(errs("x", "s4", 1700, 1800), "");
  assert.match(errs("x", "s4", 1700, 1801), /s4 stays empty from 1800 on \(the frontier rule/);
  assert.equal(errs("x", "s3", 1700, 1900), "");
  assert.equal(errs("tibet", "s3", 1700, 1800), "");
  assert.match(errs("tibet", "s3", 1700, 1900), /s3 may not be shown as tibet from 1800 on/);
});

test("a capital outside its own state's land gives a warning", () => {
  const cap = (coordinates, from = 100, to = 200) => [{ name: "C", coordinates, from, to }];
  const warns = (capitals, terr) => run([polity({ capitals }, terr)]).warnings.join();
  assert.equal(warns(cap([80.5, 24.5])), "");
  assert.match(warns(cap([80.5, 22.5])), /capital 0 \(C\): test does not hold s1 in 100/);
  assert.match(warns(cap([80.5, 24.5], 100, 220)), /test does not hold n1 in 200/);
  assert.match(warns(cap([95, 24.5])), /not on any district/);
  assert.equal(warns(cap([80.5, 23.95])), "", "a few km over the border is fine");
  // held by two borders in a row, with no year missing
  const p = polity({ capitals: cap([80.5, 24.5], 100, 300) });
  p.data.territories.push({ ...p.data.territories[0], from: 200, to: 300, regions: "north" });
  assert.equal(run([p]).warnings.join(), "");
});

test("unknown source and missing source are rejected", () => {
  assert.match(run([polity({}, { sources: ["nope"] })]).errors.join(), /unknown source/);
  assert.match(run([polity({}, { sources: [] })]).errors.join(), /at least one source/);
});

test("a border that rests on Wikipedia alone is low confidence", () => {
  const errs = (terr) => validate({ polities: [polity({}, terr)], sources: { ...sources, wikipedia: { citation: "Wikipedia" } }, events: [], regions }).errors.join();
  assert.match(errs({ sources: ["wikipedia"], confidence: "medium" }), /rests on Wikipedia alone/);
  assert.equal(errs({ sources: ["wikipedia"], confidence: "low" }), "");
  assert.equal(errs({ sources: ["s1", "wikipedia"], confidence: "medium" }), "");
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
  const { warnings } = run([polity({ capitals: [{ name: "C", coordinates: [24.5, 80.5], from: 100, to: 200 }] })]);
  assert.match(warnings.join(), /swapped/);
});

test("source url must be https or null", () => {
  const errs = (url) => validate({ polities: [polity()], sources: { s1: { citation: "Some atlas", url } }, events: [], regions }).errors.join();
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
  // a border can have a map label of its own
  assert.match(run([polity({}, { short_name: "" })]).errors.join(), /"short_name" \(optional map label/);
  assert.match(run([polity({}, { short_name: "A Very Long State Name Here" })]).warnings.join(), /territory 0 .*"short_name" is 27 characters/);
});

test("wikidata must be a Q id; missing beside a Wikipedia article is only a warning", () => {
  assert.match(run([polity({ wikidata: "11774" })]).errors.join(), /"wikidata" must look like/);
  assert.match(run([polity({ wikidata: "Q0" })]).errors.join(), /"wikidata" must look like/);
  const { errors, warnings } = run([polity({ wikidata: undefined, wikipedia: "https://en.wikipedia.org/wiki/Test" })]);
  assert.deepEqual(errors, []);
  assert.match(warnings.join(), /no "wikidata" id/);
  // a small state without an article of its own needs neither
  assert.doesNotMatch(run([polity({ wikidata: undefined })]).warnings.join(), /no "wikidata" id/);
});

test("summary over 160 characters gives a warning", () => {
  assert.match(run([polity({ summary: "x".repeat(161) })]).warnings.join(), /keep it under 160/);
});

test("date_precision, begin_change, end_change and method", () => {
  const ok = (t) => assert.deepEqual(run([polity({}, t)]).errors, []);
  const bad = (t, re) => assert.match(run([polity({}, t)]).errors.join(), re);
  ok({ date_precision: "circa", begin_change: "conquest", end_change: "unknown", method: "drawn from located places" });
  ok({ date_precision: { from: "exact", to: "century" } });
  ok({ date_precision: { to: "decade" } });
  bad({ date_precision: "about" }, /date_precision/);
  bad({ date_precision: { from: "exact", until: "circa" } }, /date_precision/);
  bad({ date_precision: {} }, /date_precision/);
  bad({ begin_change: "invasion" }, /"begin_change" must be one of/);
  bad({ end_change: "" }, /"end_change" must be one of/);
  bad({ method: 3 }, /"method" must be text/);
});

const boss = () => polity({ id: "boss", name: "Boss", short_name: "Boss" }, { regions: "south -s4" });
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
