// Checks scripts/issue.mjs against both real issue forms and synthetic map data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { answers, applyIssue } from "../scripts/issue.mjs";
import { miniRegions, polity } from "./helpers.mjs";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const readForm = (name) => readFileSync(join(root, ".github", "ISSUE_TEMPLATE", name), "utf8").replace(/\r/g, "");

function sampleData() {
  return {
    polities: [polity({ id: "alpha", name: "Alpha Kingdom", short_name: "Alpha" }, { from: 100, to: 200, regions: "n1 n2" })],
    sources: { s1: { citation: "Source One", url: null } },
    events: [],
    regions: miniRegions(),
  };
}

test("answers parses every field of the border proposal form", () => {
  const form = readForm("2-propose-a-border.yml");
  const body = [
    "### State id",
    "_No response_",
    "",
    "### State name",
    "Alpha Kingdom",
    "",
    "### From year",
    "120",
    "",
    "### To year",
    "150",
    "",
    "### Districts it held",
    "n1 n2 n3",
    "",
    "### What changes, in words",
    "Adds n3.",
    "",
    "### Source, with page or plate",
    "Imperial Gazetteer vol. 2 p. 100",
    "",
    "### What the source says (optional)",
    "_No response_",
    "",
    "### If your source is a map, is it in the public domain?",
    "My source is not a map",
    "",
    "### How firm is the evidence?",
    "medium: the core and the rough limits are known from inscriptions, chronicles or coins",
  ].join("\n");
  assert.deepEqual(answers(body, form), {
    state_id: "",
    state_name: "Alpha Kingdom",
    year_from: "120",
    year_to: "150",
    districts: "n1 n2 n3",
    change: "Adds n3.",
    source: "Imperial Gazetteer vol. 2 p. 100",
    why: "",
    map_status: "My source is not a map",
    confidence: "medium: the core and the rough limits are known from inscriptions, chronicles or coins",
  });
});

test("answers parses every field of the new-state form", () => {
  const form = readForm("3-add-a-state.yml");
  const body = [
    "### Name",
    "Principality of the North",
    "",
    "### Proposed id (optional)",
    "_No response_",
    "",
    "### Wikidata item (optional)",
    "Q12345",
    "",
    "### From year",
    "150",
    "",
    "### To year",
    "180",
    "",
    "### Districts it held",
    "m1 m2",
    "",
    "### Sources, with page or plate",
    "Test Chronicle p. 42",
    "",
    "### How firm is the evidence?",
    "low: the evidence is thin, or sources disagree",
  ].join("\n");
  const out = answers(body, form);
  assert.equal(out.name, "Principality of the North");
  assert.equal(out.proposed_id, "");
  assert.equal(out.wikidata, "Q12345");
  assert.equal(out.districts, "m1 m2");
});

test("applyIssue trims trailing space when short_name is sliced to 20 characters", () => {
  const data = sampleData();
  const res = applyIssue(data, {
    kind: "new-state",
    number: 42,
    fields: {
      name: "Principality of the North",
      year_from: "150",
      year_to: "180",
      districts: "m1 m2",
      source: "Test Chronicle p. 42",
      confidence: "low: the evidence is thin, or sources disagree",
    },
  });
  const added = data.polities.find((p) => p.data.id === "principality-of-the-north");
  assert.ok(added);
  assert.equal(added.data.short_name, "Principality of the");
  assert.equal(added.data.short_name, added.data.short_name.trim());
  assert.equal(res.title, "Add Principality of the North, 150–180");
  assert.ok(data.sources["issue-42"]);
});

test("applyIssue updates borders and reports states losing land", () => {
  const data = sampleData();
  data.polities.push(polity({ id: "beta", name: "Beta State", short_name: "Beta" }, { from: 100, to: 200, regions: "n3 n4" }));
  const res = applyIssue(data, {
    kind: "border",
    number: 99,
    fields: {
      state_id: "alpha",
      year_from: "120",
      year_to: "140",
      districts: "n1 n2 n3",
      source: "Test Book p. 12",
      change: "Alpha takes n3.",
      confidence: "medium: the core and the rough limits are known from inscriptions, chronicles or coins",
    },
  });
  assert.equal(res.title, "Change Alpha Kingdom, 120–140");
  assert.match(res.text, /Beta State/);
});

test("applyIssue rejects bad years, missing source, unknown state, duplicate id, and invalid districts", () => {
  assert.throws(() => applyIssue(sampleData(), { kind: "border", number: 1, fields: { state_id: "alpha", year_from: "0", year_to: "10", districts: "n1", source: "Valid Source" } }), /whole year/);
  assert.throws(() => applyIssue(sampleData(), { kind: "border", number: 1, fields: { state_id: "alpha", year_from: "150", year_to: "140", districts: "n1", source: "Valid Source" } }), /before the last/);
  assert.throws(() => applyIssue(sampleData(), { kind: "border", number: 1, fields: { state_id: "alpha", year_from: "120", year_to: "130", districts: "n1", source: "short" } }), /no source/);
  assert.throws(() => applyIssue(sampleData(), { kind: "border", number: 1, fields: { state_id: "nope", year_from: "120", year_to: "130", districts: "n1", source: "Valid Source" } }), /no state/);
  assert.throws(() => applyIssue(sampleData(), { kind: "new-state", number: 1, fields: { name: "Alpha", year_from: "120", year_to: "130", districts: "m1", source: "Valid Source" } }), /already a state/);
  assert.throws(() => applyIssue(sampleData(), { kind: "border", number: 1, fields: { state_id: "alpha", year_from: "120", year_to: "130", districts: "unknown-district", source: "Valid Source" } }), /cannot be used/);
});
