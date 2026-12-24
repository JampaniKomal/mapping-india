// Regression checks for describe(): splitting a neighbour's border should not report metadata changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyBorder, describe } from "../scripts/lib/change.mjs";
import { miniRegions, polity } from "./helpers.mjs";

const regions = miniRegions();
const fixture = () => ({
  regions,
  events: [],
  sources: { s1: { citation: "Some atlas" } },
  polities: [
    polity({ id: "a", name: "A Empire" }, { from: 100, to: 200, regions: "north", begin_change: "founding", end_change: "collapse" }),
    polity({ id: "b", name: "B Kingdom" }, { from: 150, to: 300, regions: "m1 m2", begin_change: "founding", end_change: "collapse" }),
  ],
});

test("describe: splitting a neighbour does not falsely flag its details as changed", () => {
  const before = fixture(), after = fixture();
  applyBorder(after.polities, regions, "a", { from: 120, to: 180, confidence: "low", note: "new note", sources: ["s1"], status: "draft", regions: "north m1" }, () => ({ note: "new note" }));
  const { lines } = describe(before, after, regions);
  const detailsLine = lines.find((l) => l.startsWith("- Notes, dates, sources or other details changed:"));
  assert.ok(detailsLine, "A Empire's new border has a different note");
  assert.ok(detailsLine.includes("A Empire"), detailsLine);
  assert.ok(!detailsLine.includes("B Kingdom"), `B Kingdom was only split, not re-annotated: ${detailsLine}`);
});

test("describe: flags real begin_change, end_change, and polity-level edits", () => {
  const before = fixture(), changeBegin = fixture(), changePolity = fixture();
  changeBegin.polities[1].data.territories[0].begin_change = "conquest";
  assert.match(describe(before, changeBegin, regions).lines.join("\n"), /details changed: B Kingdom/);
  changePolity.polities[0].data.summary = "Updated summary.";
  assert.match(describe(before, changePolity, regions).lines.join("\n"), /details changed: A Empire/);
});

test("describe: reports no detail noise when a neighbour loses land without metadata changes", () => {
  const before = fixture(), after = fixture();
  applyBorder(after.polities, regions, "a", { ...before.polities[0].data.territories[0], from: 150, to: 180, regions: "north m1", begin_change: undefined, end_change: undefined });
  const { lines } = describe(before, after, regions);
  assert.ok(!lines.some((l) => l.includes("details changed:")), lines.join("\n"));
});
