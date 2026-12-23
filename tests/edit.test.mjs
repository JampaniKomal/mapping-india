// The border editor's logic (web/src/edit.ts): painting districts, what a change means, and the
// GitHub issue it becomes. The issue forms' field ids are checked against the forms themselves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildAtlas } from "../scripts/build.mjs";
import { decode } from "../web/src/map/atlas.ts";
import { changes, draftFrom, draftIssue, missing, paint } from "../web/src/edit.ts";
import { miniRegions, miniTopology, polity } from "./helpers.mjs";

const { atlas } = buildAtlas({ polities: [
  polity({ id: "a", name: "A Empire" }, { from: 100, to: 200, regions: "north" }),
  polity({ id: "b", name: "B Kingdom" }, { from: 150, to: 300, regions: "m1 m2" }),
], events: [], sources: {}, regions: miniRegions() });
const A = decode(miniTopology(), JSON.parse(JSON.stringify(atlas)));
const R = A.regions, id = (n) => R.index.get(n), names = (set) => [...set].sort((x, y) => x - y).map((i) => R.districts[i].id).join(" ");

test("editor: a click adds or removes a district; with whole regions on, the region goes together", () => {
  let set = new Set([id("n1")]);
  set = paint(set, id("n2"), R, false);
  assert.equal(names(set), "n1 n2");
  set = paint(set, id("n1"), R, false);
  assert.equal(names(set), "n2");
  set = paint(set, id("n4"), R, true);
  assert.equal(names(set), "n1 n2 n3 n4", "the rest of a half-filled region comes in");
  assert.equal(names(paint(set, id("n4"), R, true)), "", "a full region goes out");
});

test("editor: a draft starts from the border on screen, and says what it changes and who loses land", () => {
  const before = A.borders.find((b) => A.states[b.state].id === "a");
  const d = draftFrom(A, before, 160);
  assert.deepEqual([d.from, d.last, d.set.size], [100, 199, 4]);
  d.set = paint(paint(d.set, id("m1"), R, false), id("n4"), R, false);
  const c = changes(A, d, before);
  assert.equal(names(c.added), "m1");
  assert.equal(names(c.removed), "n4");
  assert.deepEqual(c.taken, [{ state: A.byId.get("b"), districts: [id("m1")], from: 150, to: 199 }]);
  assert.equal(changes(A, { ...d, from: 100, last: 149 }, before).taken.length, 0, "b is not there yet");
});

test("editor: a draft can be sent only when it is complete", () => {
  const before = A.borders.find((b) => A.states[b.state].id === "a");
  const d = draftFrom(A, before, 160), says = (x) => missing({ ...d, ...x }, changes(A, { ...d, ...x }, before));
  assert.match(says({}), /Click a piece of land/);
  const set = paint(d.set, id("m1"), R, false);
  assert.match(says({ set }), /source/);
  assert.equal(says({ set, source: "Smith 1914, p. 12" }), null);
  assert.match(says({ set, source: "Smith 1914, p. 12", from: 300 }), /before the last/);
  assert.match(says({ set, source: "Smith 1914, p. 12", last: 1950 }), /1 to 1947/);
  const fresh = draftFrom(A, null, 160);
  assert.match(missing(fresh, changes(A, fresh, null)), /name/);
});

test("editor: the issue it opens fills in fields the forms really have", () => {
  const forms = Object.fromEntries(["2-propose-a-border.yml", "3-add-a-state.yml"].map((f) => {
    const text = readFileSync(new URL(`../.github/ISSUE_TEMPLATE/${f}`, import.meta.url), "utf8");
    return [f, new Set([...text.matchAll(/^\s+id: (\w+)$/gm)].map((m) => m[1]))];
  }));
  const before = A.borders.find((b) => A.states[b.state].id === "a");
  const d = { ...draftFrom(A, before, 160), source: "Smith 1914, p. 12", why: "It says so." };
  d.set = paint(d.set, id("n4"), R, false);
  const fresh = { ...draftFrom(A, null, 160), name: "C Republic", set: new Set([id("s1")]), source: "Smith 1914, p. 13" };
  for (const [draft, b] of [[d, before], [fresh, null]]) {
    const url = new URL(draftIssue(A, draft, changes(A, draft, b)));
    const { template, title, ...fields } = Object.fromEntries(url.searchParams);
    assert.ok(title);
    for (const f of Object.keys(fields)) assert.ok(forms[template].has(f), `${template} has no field "${f}"`);
  }
  const q = new URL(draftIssue(A, d, changes(A, d, before))).searchParams;
  assert.equal(q.get("state_id"), "a");
  assert.equal(q.get("districts"), "north -n4");
  assert.equal(q.get("year_to"), "199");
  assert.match(q.get("change"), /Takes away: N4/);
});
