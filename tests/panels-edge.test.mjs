// Edge-case checks for web/src/panels.ts (complements tests/web.test.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtArea, fmtSpan, parseView, recentEvent } from "../web/src/panels.ts";

test("fmtArea handles rounding across 9,950..10,000 without dropping the comma", () => {
  assert.equal(fmtArea(0), "100 km²");
  assert.equal(fmtArea(4_260), "4300 km²");
  assert.equal(fmtArea(9_949), "9900 km²");
  assert.equal(fmtArea(9_950), "10,000 km²");
  assert.equal(fmtArea(9_960), "10,000 km²");
  assert.equal(fmtArea(10_000), "10,000 km²");
  assert.equal(fmtArea(1_000_000), "1.0 million km²");
});

test("fmtSpan handles single-year and asymmetric precision spans", () => {
  assert.equal(fmtSpan({ from: 1526, to: 1527 }), "1526 CE");
  assert.equal(fmtSpan({ from: 1526, to: 1527 }, "circa"), "c. 1526 CE");
  assert.equal(fmtSpan({ from: 1764, to: 1948 }, { from: "circa", to: "exact" }), "c. 1764 – 1947 CE");
});

test("parseView enforces valid bounds and rejects malformed inputs", () => {
  assert.deepEqual(parseView("68,6,98,37"), [68, 6, 98, 37]);
  assert.equal(parseView(null), null);
  assert.equal(parseView("68,6,98"), null);
  assert.equal(parseView("98,6,68,37"), null);
  assert.equal(parseView("68,37,98,6"), null);
  assert.equal(parseView("68,-86,98,37"), null);
  assert.equal(parseView("68,6,181,37"), null);
  assert.equal(parseView("NaN,6,98,37"), null);
});

test("recentEvent respects the exclusive within window boundary", () => {
  const events = [{ year: 100, text: "early", polities: ["a"] }, { year: 120, text: "later", polities: ["a"] }];
  assert.equal(recentEvent(events, 99), null);
  assert.equal(recentEvent(events, 100)?.text, "early");
  assert.equal(recentEvent(events, 119)?.text, "early");
  assert.equal(recentEvent(events, 120)?.text, "later");
  assert.equal(recentEvent(events, 139)?.text, "later");
  assert.equal(recentEvent(events, 140), null);
});
