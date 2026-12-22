// What a pull request changes on the map, in words:
//   node scripts/diff.mjs <folder with the old repo> [folder with the new one, default this one]
// Prints Markdown (the check workflow puts it on the pull request's Checks page). With --years it prints
// only the years worth looking at, for scripts/snapshot.mjs.
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { loadData } from "./lib/validate.mjs";
import { describe } from "./lib/change.mjs";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!args[0]) {
  console.error("Which folder holds the old data? node scripts/diff.mjs ../old-copy");
  process.exit(1);
}
const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const before = loadData(resolve(args[0])), after = loadData(resolve(args[1] ?? here));
const { lines, years } = describe(before, after, after.regions);
if (process.argv.includes("--years")) console.log(years.join(","));
else console.log(lines.length ? `## What changes on the map\n\n${lines.join("\n")}` : "## What changes on the map\n\nNothing: no border or state is different.");
