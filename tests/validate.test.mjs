import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { booksIn, loadData, validate } from "../scripts/lib/validate.mjs";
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

test("the ways a note may name a book", () => {
  const books = Object.fromEntries(["smith1914", "smith1917", "ray1931", "igi1909"].map((k) => [k, {}]));
  const keys = (text) => booksIn(text, books).join();
  for (const text of ["Smith 1914 p.395", "Smith (1914), p. 395", "See Smith, 1914, pp. 395-396", "as in Smith 1914, p. 3"]) assert.equal(keys(text), "smith1914", text);
  assert.equal(keys("In Ray vol. 1 p.3 and Imperial Gazetteer, vol. 2, p. 4"), "ray1931,igi1909");
  assert.equal(keys("Smith 1920 p.4; taken in 1914; Ray says so"), "", "another year, or no page, is no reference");
  assert.equal(keys(undefined), "");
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
  p.data.territories.push({ ...p.data.territories[0], from: 200, to: 300, regions: "north", note: "The whole north." });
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

test("swapped lat/lon is an error, a place far away only a warning", () => {
  const at = (coordinates) => run([polity({ capitals: [{ name: "C", coordinates, from: 100, to: 200 }] })]);
  assert.match(at([24.5, 80.5]).errors.join(), /swapped; write \[80\.5, 24\.5\]/);
  assert.deepEqual(at([51.7, 32.6]).errors, []);
  assert.match(at([51.7, 32.6]).warnings.join(), /outside South Asia/);
});

test("names are in plain letters, and no text has signs that nobody sees", () => {
  const errs = (over, terr) => run([polity(over, terr)]).errors.join("\n");
  assert.match(errs({ name: "Haidar\u0101b\u0101d" }), /without accents/);
  assert.match(errs({}, { short_name: "Delh\u012b" }), /without accents/);
  assert.match(errs({ summary: "A state\u202e of the north." }), /hidden sign/);
  assert.match(errs({}, { note: "It holds\u200b the coast." }), /hidden sign/);
  assert.equal(errs({ summary: "Kings of 300–350, by L\u00e9vi." }), "", "other texts may have accents and long dashes");
});

test("a book cannot tell what came after it", () => {
  const books = { s1: { citation: "x" }, wikipedia: { citation: "w" }, igi1909: { citation: "i" }, goba1935: { citation: "a" }, "issue-1234": { citation: "new" } };
  const errs = (from, confidence, ...list) => validate({ polities: [polity({}, { from, to: 1948, confidence, sources: list })], sources: books, events: [], regions }).errors.join("\n");
  assert.match(errs(1940, "medium", "igi1909", "wikipedia"), /newest book is from 1909, so it cannot tell of 1940/);
  assert.equal(errs(1940, "low", "igi1909", "wikipedia"), "");
  assert.equal(errs(1937, "medium", "goba1935"), "", "an Act takes effect after it is printed");
  assert.equal(errs(1940, "medium", "igi1909", "issue-1234"), "", "a source whose year the key does not say");
});

test("source url must be https or null", () => {
  const errs = (url) => validate({ polities: [polity()], sources: { s1: { citation: "Some atlas", url } }, events: [], regions }).errors.join();
  assert.match(errs("javascript:alert(1)"), /https URL/);
  assert.match(errs("http://example.org/atlas"), /https URL/);
  assert.equal(errs("https://example.org/atlas"), "");
  assert.equal(errs(null), "");
});

// One wrong value at a time: [what to break in a good state, what the check must say]
test("every rule of a state's file answers a wrong value", () => {
  const t = (over) => [{}, over];
  const cases = [
    [{ color: "red" }, /"color" must look like/],
    [{ color: undefined }, /"color" must look like/],
    [{ name: " " }, /missing "name"/],
    [{ id: "Test" }, /"id" must be lowercase-with-dashes/],
    [{ id: "con" }, /a file cannot be called "con" on Windows/],
    [{ id: "a".repeat(61) }, /"id" has 61 letters; 60 is the most/],
    [{ wikipedia: "http://en.wikipedia.org/wiki/X" }, /"wikipedia" must be/],
    [{ wikipedia: 7 }, /"wikipedia" must be/],
    [{ colour: "#123456" }, /unknown field "colour" \(did you mean "color"\?\)/],
    [{ capitals: ["Delhi"] }, /capital 0: must be an object/],
    [{ capitals: [{ name: "C", coordinates: [80.5, 24.5], from: 100, to: 200, until: 3 }] }, /capital 0.*unknown field "until"/],
    [{ overlords: [null] }, /overlord 0.*must be an object/],
    [{ territories: [null] }, /territory 0: must be an object/],
    [{ territories: [] }, /territories/],
    [...t({ confidence: "sure" }), /"confidence" must be one of high, medium, low/],
    [...t({ status: "done" }), /"status" must be/],
    [...t({ note: "" }), /missing "note"/],
    [...t({ notes: "x" }), /unknown field "notes" \(did you mean "note"\?\)/],
    [...t({ sources: "s1" }), /at least one source/],
    [...t({ from: 100, to: 100 }), /"from" \(100\) must be before "to" \(100\)/],
    [...t({ from: 100.5 }), /must be whole years/],
    [...t({ from: "100" }), /must be whole years/],
    [...t({ from: 0 }), /the map runs from 1 to 1947/],
    [...t({ to: 1949 }), /the map runs from 1 to 1947/],
  ].map((c) => (c.length === 3 ? c : [c[0], {}, c[1]]));
  for (const [over, terr, expected] of cases) assert.match(run([polity(over, terr)]).errors.join("\n"), expected, JSON.stringify([over, terr]));
  assert.deepEqual(run([polity({}, { from: 1, to: 1948, regions: "n1" })]).errors, [], "the first and the last year are fine");
});

test("every rule of the events and the sources answers a wrong value", () => {
  const events = (...list) => run([polity()], list).errors.join("\n");
  assert.equal(events({ year: 1, text: "x" }, { year: 1947, text: "x", polities: ["test"] }), "");
  assert.equal(events({ year: 750, date_precision: "circa", text: "x" }), "");
  assert.match(events({ year: 750, date_precision: "decade", text: "x" }), /"date_precision" of an event is "circa"/);
  assert.match(events({ year: 0, text: "x" }), /"year" must be a whole year from 1 to 1947/);
  assert.match(events({ year: 1948, text: "x" }), /"year" must be a whole year from 1 to 1947/);
  assert.match(events({ year: 150 }), /missing "text"/);
  assert.match(events({ year: 150, text: "x" }, { year: 150, text: "x" }), /item 1: the same event as item 0/);
  assert.match(events({ year: 150, text: "x", polities: "test" }), /"polities" must be a list/);
  assert.match(events({ year: 150, text: "x", polity: ["test"] }), /unknown field "polity"/);
  assert.match(events(null), /item 0: must be an object/);
  assert.match(run([polity()], [{ year: 150, text: "x".repeat(101) }]).warnings.join(), /101 characters/);
  assert.match(run([polity()], { year: 150 }).errors.join(), /events\.json: must be a list/);
  const source = (s) => validate({ polities: [polity()], sources: { s1: s }, events: [], regions }).errors.join("\n");
  assert.match(source({}), /missing "citation"/);
  assert.match(source("Some atlas"), /"s1": must be an object/);
  assert.match(source({ citation: "x", link: "https://example.org" }), /unknown field "link"/);
});

test("a file that cannot be read is named once, and nothing else is blamed on it", () => {
  const dir = mkdtempSync(join(tmpdir(), "mapping-india-"));
  try {
    cpSync(join(root, "data"), join(dir, "data"), { recursive: true });
    const broken = (...path) => writeFileSync(join(dir, "data", ...path), '{ "id": "mughal" "name": 3 }');
    broken("polities", "mughal.json"); // an overlord of many, and named by many events
    let { errors } = validate(loadData(dir));
    assert.equal(errors.length, 1, errors.join("\n"));
    assert.match(errors[0], /mughal\.json: not valid JSON/);
    cpSync(join(root, "data", "polities", "mughal.json"), join(dir, "data", "polities", "mughal.json"));
    broken("sources.json");
    broken("events.json");
    ({ errors } = validate(loadData(dir)));
    assert.equal(errors.length, 2, errors.join("\n"));
    assert.match(errors.join("\n"), /sources\.json: not valid JSON[^]*events\.json: not valid JSON/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("neighbours in colours that look the same give a warning", () => {
  const next = (color, terr = {}) => run([polity({ color: "#8a6d3b" }), polity({ id: "other", name: "Other", color }, { regions: "n3", ...terr })]).warnings.join();
  assert.match(next("#8c6f3d"), /other and test are neighbours in 100, and their colours look the same/);
  assert.equal(next("#3b6d8a"), "");
  assert.equal(next("#8c6f3d", { from: 200, to: 300 }), "", "not in the same year");
  assert.equal(next("#8c6f3d", { regions: "s4", to: 180 }), "", "not next to each other");
});

test("nobody stands under a state that stands under them", () => {
  const state = (id, regions, overlord, from = 100, to = 200) => polity({ id, name: id, overlords: overlord ? [{ overlord, relation: "vassal", from, to, sources: ["s1"] }] : undefined }, { regions });
  const { errors } = run([state("a", "n1", "b"), state("b", "n2", "c", 150), state("c", "n3", "a", 100, 160)]);
  assert.deepEqual(errors.map((e) => e.replace(/^.*?: /, "")), ["a circle of overlords in 150: a under b under c under a"]);
  assert.deepEqual(run([state("a", "n1", "b"), state("b", "n2", "c", 150), state("c", "n3", "a", 100, 150)]).errors, [], "never all in one year");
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
  assert.match(run([polity({}, { short_name: "" })]).errors.join(), /"short_name" \(optional: another map label/);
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
  assert.match(warnings.join(), /the overlord boss has no territory in 250/);
});

test("a border's note stands alone, and high confidence needs a page for the border", () => {
  const all = (...terr) => { const p = polity(), t = p.data.territories[0]; p.data.territories = terr.map((x) => ({ ...t, ...x })); const r = run([p]); return [...r.errors, ...r.warnings].join("\n"); };
  assert.match(all({ note: "(Gait 1906 p.1)" }), /holds only a reference/);
  assert.match(all({ note: "The state reaches: (Gait 1906 p.1)" }), /breaks off after a colon/);
  assert.match(all({ note: "He takes Delhi in 1206." }), /begins with "He"/);
  assert.match(all({ from: 100, to: 150, note: "The same land." }, { from: 150, to: 200, note: "The same land." }), /same as that of the border before/);
  assert.match(all({ from: 100, to: 500, confidence: "medium", note: "The same land." }), /no change in 400 years/);
  assert.match(all({ confidence: "high", note: "It holds the coast. (for Diu: Imperial Gazetteer vol. 2 p.449)" }), /needs a page for this border/);
  assert.doesNotMatch(all({ confidence: "high", note: "It holds the coast. (Imperial Gazetteer vol. 2 p.449)" }), /needs a page/);
  assert.doesNotMatch(all({ confidence: "high", note: "It holds the coast. (Mirashi 1955 p.lxviii-lxx)" }), /needs a page/);
});

test("an overlord is on the map for the whole of the period", () => {
  const under = polity({ overlords: [{ overlord: "lord", relation: "vassal", from: 100, to: 200, sources: ["s1"] }] }), lord = polity({ id: "lord" }, { from: 100, to: 150, regions: "s1" });
  assert.match(run([under, { ...lord, file: "data/polities/lord.json" }]).warnings.join("\n"), /overlord lord has no territory in 150/);
});

test("today's names belong to a piece of land, and each volume has an https address", () => {
  const errs = (more) => validate({ polities: [polity()], sources, events: [], regions, ...more }).errors.join("\n");
  assert.equal(errs({ names: { n1: ["Mumbai"] } }), "");
  assert.match(errs({ names: { nowhere: ["Mumbai"] } }), /no piece of land has this id/);
  assert.match(errs({ names: { n1: "Mumbai" } }), /must be a list of names/);
  assert.match(errs({ sources: { ...sources, b: { citation: "Book", volumes: { 1: "http://x.org" } } } }), /"volumes" must be/);
});
