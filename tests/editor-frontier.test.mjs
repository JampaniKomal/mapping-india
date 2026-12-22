// Checks that the border editor warns before sending a draft that breaks the frontier rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { changes, frontierProblem, missing } from "../web/src/edit.ts";
import { miniRegions } from "./helpers.mjs";

function miniAtlas() {
  const regions = miniRegions();
  return {
    regions,
    states: [
      { id: "tibet", name: "Tibet", short_name: "Tibet", color: "#aa5500", from: 1700, to: 1948 },
      { id: "other", name: "Other", short_name: "Other", color: "#0055aa", from: 1700, to: 1948 },
    ],
    borders: [],
    capitals: [],
    events: [],
    byId: new Map([["tibet", 0], ["other", 1]]),
    first: 1,
    last: 1947,
    left: new Int32Array(),
    right: new Int32Array(),
  };
}

test("frontierProblem blocks empty-rule districts from their start year", () => {
  const a = miniAtlas();
  const s4 = a.regions.index.get("s4");
  const draft = { state: 1, name: "", from: 1790, last: 1799, set: new Set([s4]), source: "Valid Book p. 1", why: "" };
  assert.equal(frontierProblem(a, draft), null);
  assert.match(frontierProblem(a, { ...draft, last: 1800 }) ?? "", /must stay empty from 1800 CE/);
  assert.match(missing({ ...draft, last: 1800 }, changes(a, { ...draft, last: 1800 }, null), a) ?? "", /frontier rule/);
});

test("frontierProblem blocks not-rule districts only for the forbidden state", () => {
  const a = miniAtlas();
  const s3 = a.regions.index.get("s3");
  const tibetDraft = { state: 0, name: "", from: 1750, last: 1850, set: new Set([s3]), source: "Valid Book p. 1", why: "" };
  assert.match(frontierProblem(a, tibetDraft) ?? "", /may not be shown under this state from 1800 CE/);
  assert.equal(frontierProblem(a, { ...tibetDraft, last: 1799 }), null);
  assert.equal(frontierProblem(a, { ...tibetDraft, state: 1 }), null);
  assert.match(frontierProblem(a, { ...tibetDraft, state: null, name: "Tibet" }) ?? "", /from 1800 CE/);
});
