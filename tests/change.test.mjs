// From a proposal to changed data (scripts/issue.mjs), and a change in words (scripts/diff.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyBorder, describe } from "../scripts/lib/change.mjs";
import { answers, applyIssue, freeColor } from "../scripts/issue.mjs";
import { validate } from "../scripts/lib/validate.mjs";
import { miniRegions, polity } from "./helpers.mjs";

const regions = miniRegions();
const data = () => ({ regions, events: [], sources: { s1: { citation: "Some atlas" } }, polities: [
  polity({ id: "a", name: "A Empire" }, { from: 100, to: 200, regions: "north", begin_change: "founding", end_change: "collapse" }),
  polity({ id: "b", name: "B Kingdom" }, { from: 150, to: 300, regions: "m1 m2" }),
] });
const land = (d, id) => d.polities.find((p) => p.data.id === id).data.territories.map((t) => `${t.from}-${t.to} ${t.regions}`);
const border = (over) => ({ from: 120, to: 180, confidence: "low", note: "n", sources: ["s1"], status: "draft", regions: "north m1", ...over });

test("change: a new border cuts the state's old ones, and takes land from whoever held it in those years", () => {
  const d = data();
  const changed = applyBorder(d.polities, regions, "a", border());
  assert.deepEqual(land(d, "a"), ["100-120 north", "120-180 north m1", "180-200 north"]);
  assert.deepEqual(land(d, "b"), ["150-180 m2", "180-300 m1 m2"]);
  assert.deepEqual(changed.map((p) => p.data.id).sort(), ["a", "b"]);
  const [first, , last] = d.polities[0].data.territories;
  assert.deepEqual([first.begin_change, first.end_change, last.begin_change, last.end_change], ["founding", undefined, undefined, "collapse"], "a cut is not a founding or a collapse");
  assert.deepEqual(validate(d).errors, []);
});

test("change: a border that would leave a state without land in any year is refused", () => {
  const d = data();
  assert.throws(() => applyBorder(d.polities, regions, "a", border({ from: 100, to: 400, regions: "m1 m2" })), /B Kingdom would have no land left/);
  assert.throws(() => applyBorder(d.polities, regions, "ghost", border()), /no state with the id "ghost"/);
});

test("change: the difference is told in words, the same land over touching years once", () => {
  const before = data(), after = data();
  applyBorder(after.polities, regions, "a", border());
  const { lines, years } = describe(before, after, regions);
  assert.ok(lines.some((l) => /^- \*\*A Empire\*\*, 120–179: \+ M1 \(/.test(l)), lines.join("\n"));
  assert.ok(lines.some((l) => /^- \*\*B Kingdom\*\*, 150–179: − M1 \(/.test(l)), lines.join("\n"));
  assert.ok(years.every((y) => y >= 120 && y < 180));
  assert.deepEqual(describe(before, data(), regions).lines, []);
  const words = data();
  words.polities[0].data.territories[0].note = "another note";
  assert.match(describe(before, words, regions).lines.join(), /details changed: A Empire/);
});

// GitHub writes a form's answers under each field's label
const form = (f) => readFileSync(new URL(`../.github/ISSUE_TEMPLATE/${f}`, import.meta.url), "utf8").replace(/\r/g, "");
const body = (yml, fields) => [...yml.matchAll(/^ {4}id: (\w+)\n {4}attributes:\n {6}label: (.+)$/gm)].map(([, id, label]) => `### ${label.replace(/^"(.*)"$/, "$1")}\n\n${fields[id] ?? "_No response_"}`).join("\n\n");

test("issue: the form's answers come back by field id", () => {
  const yml = form("2-propose-a-border.yml");
  const f = answers(body(yml, { state_id: "a", districts: "north m1", source: "Smith, 1914\np. 12" }), yml);
  assert.equal(f.state_id, "a");
  assert.equal(f.districts, "north m1");
  assert.equal(f.source, "Smith, 1914\np. 12");
  assert.equal(f.why, "");
});

test("issue: an approved border becomes valid data, with its source", () => {
  const d = data();
  const r = applyIssue(d, { kind: "border", number: 7, fields: { state_name: "a empire", year_from: "120", year_to: "179", districts: "north m1", source: "Smith 1914,\n p. 12", confidence: "medium: one scholarly source" } });
  assert.deepEqual(land(d, "a"), ["100-120 north", "120-180 north m1", "180-200 north"]);
  assert.deepEqual(d.sources["issue-7"], { citation: "Smith 1914, p. 12", url: null });
  assert.equal(d.polities[0].data.territories[1].confidence, "medium");
  assert.equal(d.polities[0].data.territories[1].status, "draft", "only a person marks a border reviewed");
  assert.match(r.title, /Change A Empire, 120–179/);
  assert.match(r.text, /lose land in those years: B Kingdom/);
});

test("issue: a new state gets a file, an id and a colour of its own", () => {
  const d = data();
  const r = applyIssue(d, { kind: "new-state", number: 8, fields: { name: "Śaka Republic", wikidata: "Q42", year_from: "100", year_to: "149", districts: "south -s4", source: "Smith 1914, p. 13" } });
  const p = r.changed[0];
  assert.equal(p.file, "data/polities/saka-republic.json");
  assert.equal(p.data.wikidata, "Q42");
  assert.match(p.data.color, /^#[0-9a-f]{6}$/);
  assert.notEqual(p.data.color, freeColor(d.polities, 100, 150), "the next state gets another colour");
});

test("issue: what cannot be used is refused, with the reason", () => {
  const go = (fields, kind = "border") => () => applyIssue(data(), { kind, number: 9, fields: { state_id: "a", year_from: "120", year_to: "179", districts: "north", source: "Smith 1914, p. 12", ...fields } });
  assert.throws(go({ year_to: "2020" }), /from 1 to 1947/);
  assert.throws(go({ year_from: "180" }), /must come before/);
  assert.throws(go({ districts: "the north and the coast" }), /cannot be used: there is no district or region "the"/);
  assert.throws(go({ source: "" }), /no source/);
  assert.throws(go({ state_id: "zz" }), /no state "zz"/);
  assert.throws(go({ name: "A", proposed_id: "a" }, "new-state"), /already a state "a"/);
});
