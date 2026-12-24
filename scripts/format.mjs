// npm run format              rewrite every data file in the one canonical layout (scripts/lib/format.mjs)
// npm run format -- --check   change nothing; list the files that are not in it and the lines as they should be, exit 1
//                             if any (CI runs this last, so that nothing else waits for it)
// Extra arguments name single files instead of every file under data/.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative, resolve } from "node:path";
import { formatData, kindOf } from "./lib/format.mjs";
import { readRegions } from "./lib/regions.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const R = readRegions(JSON.parse(readFileSync(join(root, "data", "regions", "regions.topo.json"), "utf8")));
const check = argv.includes("--check");
const named = argv.filter((a) => !a.startsWith("--"));

function walk(dir) {
  return readdirSync(dir).sort().flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return walk(p);
    return f.endsWith(".json") && !f.endsWith(".topo.json") ? [p] : []; // the map of districts is made by a script
  });
}

/** Where a file leaves the one layout, and how it should read there. */
function shouldRead(text, want) {
  const a = text.split("\n"), b = want.split("\n");
  let i = 0, j = 0;
  while (i < a.length && a[i] === b[i]) i++;
  while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  const lines = b.slice(i, b.length - j);
  return `line ${i + 1} should read:\n${lines.slice(0, 12).join("\n")}${lines.length > 12 ? `\n    … and ${lines.length - 12} more` : ""}`;
}

const files = named.length ? named.map((f) => resolve(f)) : walk(join(root, "data"));
let bad = 0, changed = 0;
for (const file of files) {
  const rel = relative(root, file).replace(/\\/g, "/");
  const text = readFileSync(file, "utf8");
  let want;
  try {
    want = formatData(JSON.parse(text), kindOf(rel), R);
  } catch (e) {
    console.log(`ERROR:   ${rel}: not valid JSON (${e.message})`);
    bad++;
    continue;
  }
  if (text === want) continue;
  if (check) {
    console.log(`not in the one layout: ${rel}, ${shouldRead(text, want)}`);
    bad++;
  } else {
    writeFileSync(file, want);
    console.log(`formatted: ${rel}`);
    changed++;
  }
}

if (check) {
  if (bad) {
    console.log(`\n${bad} file(s) to fix: run "npm run format" and commit the result, or paste the lines above. A maintainer can do it for you.`);
    process.exit(1);
  }
  console.log(`${files.length} files checked; all are formatted.`);
} else {
  console.log(`${files.length} files checked; ${changed} rewritten.`);
  if (bad) process.exit(1);
}
