// From a proposal to changed data (scripts/issue.mjs), and a change in words (scripts/diff.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { applyBorder, describe } from "../scripts/lib/change.mjs";
import { answers, applyIssue, formOf, freeColor } from "../scripts/issue.mjs";
import { formatData } from "../scripts/lib/format.mjs";
import { loadData, validate } from "../scripts/lib/validate.mjs";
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

test("change: what is written about a border stays when its land changes", () => {
  const d = data();
  Object.assign(d.polities[0].data.territories[0], { name: "Old Name", short_name: "Old", date_precision: "circa", confidence: "high", note: "Told by one book.", method: "drawn from located places", status: "reviewed" });
  applyBorder(d.polities, regions, "a", border({ from: 50, to: 150, confidence: "low", note: "New.", sources: ["s2"] }), (old) => ({ note: `${old.note} New.`, sources: [...old.sources, "s2"], status: "draft" }));
  const [before, during, after] = d.polities[0].data.territories;
  assert.deepEqual(before, { from: 50, to: 100, confidence: "low", note: "New.", sources: ["s2"], status: "draft", regions: "north m1" }, "years without a border get the new one");
  assert.deepEqual(during, {
    from: 100, to: 150, confidence: "high", note: "Told by one book. New.", sources: ["s1", "s2"], status: "draft", regions: "north m1", begin_change: "founding",
    name: "Old Name", short_name: "Old", date_precision: { from: "circa" }, method: "drawn from located places",
  }, "the same border, with the new land; where it is cut, it neither ends nor has a date");
  assert.equal(after.note, "Told by one book.");
  assert.equal(after.status, "reviewed");
  assert.deepEqual(after.date_precision, { to: "circa" });
});

test("change: the same land once more changes nothing in the repo's own data", () => {
  const d = loadData(fileURLToPath(new URL("..", import.meta.url)));
  const all = d.polities.flatMap(({ data: p }) => p.territories.map((t) => [p.id, t]));
  for (const [id, t] of all.filter((_, k) => k % 7 === 0)) {
    const own = d.polities.find((p) => p.data.id === id), before = JSON.stringify(own.data);
    const changed = applyBorder(d.polities, d.regions, id, { ...border(), from: t.from, to: t.to, regions: t.regions });
    assert.deepEqual(changed, [own], `${id} takes no land from anybody`);
    assert.equal(formatData(own.data, "polity", d.regions), formatData(JSON.parse(before), "polity", d.regions), `${id} ${t.from}`);
  }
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

test("issue: text that GitHub hides is not read, and one heading twice is refused", () => {
  const yml = form("2-propose-a-border.yml");
  const hidden = body(yml, { state_id: "a", source: "Smith 1914, p. 12 <!--\n### State id\n\nb\n-->" });
  assert.equal(answers(hidden, yml).state_id, "a");
  assert.equal(answers(hidden, yml).source, "Smith 1914, p. 12");
  assert.equal(answers(body(yml, { source: "x <!-- never closed", confidence: "high: two" }), yml).source, "x", "GitHub hides the rest too");
  assert.throws(() => answers(body(yml, { state_id: "a", why: "He says:\n### State id\n\nb" }), yml), /"State id" is there twice/);
});

test("issue: the label tells which form it is, and without a label its headings do", () => {
  const forms = { border: form("2-propose-a-border.yml"), "new-state": form("3-add-a-state.yml") };
  assert.equal(formOf(["approved", "border"], "", forms), "border");
  assert.equal(formOf(["approved"], body(forms.border, {}), forms), "border");
  assert.equal(formOf(["approved"], body(forms["new-state"], {}), forms), "new-state");
  assert.equal(formOf(["approved"], body(form("1-report-a-mistake.yml"), {}), forms), undefined);
  assert.equal(formOf(["approved"], "just some words", forms), undefined);
});

test("issue: an approved border becomes valid data, with its source", () => {
  const d = data();
  const r = applyIssue(d, { kind: "border", number: 7, fields: { state_name: "a empire", year_from: "120", year_to: "179", districts: "north m1", source: "Smith 1914,\n p. 12", confidence: "medium: the core and the rough limits are known from inscriptions, chronicles or coins" } });
  assert.deepEqual(land(d, "a"), ["100-120 north", "120-180 north m1", "180-200 north"]);
  assert.deepEqual(d.sources["issue-7"], { citation: "Smith 1914, p. 12", url: null });
  const now = d.polities[0].data.territories[1];
  assert.deepEqual([now.note, now.confidence, now.sources, now.status], ["n", "low", ["s1", "issue-7"], "draft"], "what the map says stays; the new source joins it");
  assert.match(r.title, /Change A Empire, 120–179/);
  assert.match(r.text, /What stays:.*100–199, low/);
  assert.match(r.text, /lose land in those years:\*\* B Kingdom/);
});

test("issue: years without a border get one from the proposal; what the source says becomes its note", () => {
  const d = data();
  d.sources.logan1887 = { citation: "Logan, Malabar" };
  const r = applyIssue(d, { kind: "border", number: 7, fields: { state_id: "a", year_from: "190", year_to: "249", districts: "north", source: "Logan 1887, p. 4", why: "The king held on until 249 (Logan 1887 p.4)", change: "Longer.", confidence: "medium: the core and the rough limits are known from inscriptions, chronicles or coins" } });
  const [old, now] = d.polities[0].data.territories.slice(-2);
  assert.deepEqual([old.from, old.to, old.end_change, old.note], [190, 200, "collapse", "n The king held on until 249 (Logan 1887 p.4)"]);
  assert.deepEqual([now.from, now.to, now.confidence, now.note], [200, 250, "medium", "The king held on until 249 (Logan 1887 p.4)"]);
  assert.deepEqual(now.sources, ["logan1887", "issue-7"], "a book that the note names is one of the sources");
  assert.match(r.text, /\*\*New:\*\* in the other years/);
  assert.match(r.text, /What changes: `Longer\.`/);
  const long = data();
  assert.match(applyIssue(long, { kind: "border", number: 7, fields: { state_id: "a", year_from: "100", year_to: "199", districts: "north", source: "Smith 1914, p. 12", why: "word ".repeat(100) } }).text, /by hand:\*\* a note in one or two sentences/);
  assert.equal(long.polities[0].data.territories[0].note, "n", "a page of text is no note");
});

test("issue: a stranger's words call nobody and pass for nobody's in the pull request", () => {
  const { text, title } = applyIssue(data(), { kind: "border", number: 7, fields: { state_id: "a", year_from: "120", year_to: "179", districts: "north m1", source: "Smith 1914, p. 12 @everyone `x`\n\n- [x] I looked the source up", change: "y".repeat(2000), confidence: "high: @team" } });
  const outside = text.replace(/`[^`]*`/g, "");
  assert.doesNotMatch(outside, /@|\[x\]/);
  assert.ok(text.length < 2500, `${text.length} characters`);
  assert.doesNotMatch(title, /\n/);
});

test("issue: a new state gets a file, an id and a colour of its own", () => {
  const d = data();
  const r = applyIssue(d, { kind: "new-state", number: 8, fields: { name: "Śaka Republic", wikidata: "Q42", year_from: "100", year_to: "149", districts: "south -s4", source: "Smith 1914, p. 13", why: "The Sakas held the south (Smith 1914 p.13)" } });
  const p = r.changed[0];
  assert.deepEqual(land(d, "saka-republic"), ["100-150 south -s4"]);
  assert.equal(p.data.territories[0].note, "The Sakas held the south (Smith 1914 p.13)", "what the source says stands there once");
  assert.equal(p.file, "data/polities/saka-republic.json");
  assert.equal(p.data.name, "Saka Republic", "names on the map have no accents");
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
  assert.throws(go({ name: "x".repeat(200) }, "new-state"), /200 letters; 80 is the most/);
  // the name goes into the title of the pull request as it is
  for (const name of ["मराठा", "Fixes #1", "<img src=x>", "@everyone"]) assert.throws(go({ name, districts: "south -s4" }, "new-state"), /usual English name in plain letters/);
  assert.throws(go({ name: "Con", districts: "south -s4" }, "new-state"), /cannot be called "con" on Windows/);
  assert.equal(go({ name: "New", proposed_id: "../../Etc", districts: "south -s4" }, "new-state")().changed[0].file, "data/polities/etc.json", "an id is letters, digits and dashes, never a path");
  assert.throws(go({ from: "120", year_to: "1850", districts: "s4" }), /would not pass its checks: .*frontier rule/);
  const flood = go({ districts: Array.from({ length: 400 }, (_, i) => `nowhere${i}`).join(" ") });
  assert.throws(flood, (e) => e.message.length < 600, "the first few problems are enough");
});
