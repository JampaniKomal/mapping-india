// The command that keeps the counts in the guides right (npm run numbers). An old count fails nothing; a sentence
// that was rewritten without telling the command does.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { QUOTES, count, refresh } from "../scripts/numbers.mjs";
import { loadData } from "../scripts/lib/validate.mjs";

const root = join(import.meta.dirname, "..");

test("numbers: every quoted count is found in its guide, and has a value", () => {
  const counts = count(loadData(root));
  for (const [file, quotes] of Object.entries(QUOTES)) {
    const { text } = refresh(readFileSync(join(root, file), "utf8"), quotes, counts);
    assert.doesNotMatch(text, /undefined|NaN/, file);
  }
  assert.equal(counts.low + counts.medium + counts.high, counts.borders);
  assert.equal(counts.page + counts.noPage, counts.borders);
  assert.equal(counts.town + counts.bookNoPage + counts.noBook, counts.noPage);
});

test("numbers: an old count is corrected, a right one stays, a lost sentence is named", () => {
  const quotes = ["{states} states and {borders} borders"], counts = { states: 602, borders: 2247 };
  assert.deepEqual(refresh("On it: 602 states and 2,203 borders.", quotes, counts), { text: "On it: 602 states and 2,247 borders.", old: ["borders 2,203, now 2,247"] });
  assert.deepEqual(refresh("602 states and 2,247 borders", quotes, counts).old, []);
  assert.throws(() => refresh("602 kingdoms", quotes, counts), /is not there/);
});
