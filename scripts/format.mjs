// npm run format              rewrite every data file in the one canonical layout (scripts/lib/format.mjs)
// npm run format -- --check   change nothing; list the files that are not in it, exit 1 if any (CI runs this)
// npm run format -- --era e3  only data/staging/e3/ (what an era drafter runs; other eras stay untouched)
// Extra arguments name single files instead of every file under data/.
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";
import { formatData, kindOf } from "./lib/format.mjs";
import { readRegions } from "./lib/regions.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const R = readRegions(JSON.parse(readFileSync(join(root, "data", "regions", "regions.topo.json"), "utf8")));
const check = argv.includes("--check");
const eras = argv.includes("--era") ? argv[argv.indexOf("--era") + 1].split(",") : null;
const named = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--era");

function walk(dir) {
  return readdirSync(dir).sort().flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return walk(p);
    return f.endsWith(".json") && !f.endsWith(".topo.json") ? [p] : []; // the map of districts is made by a script
  });
}

const files = named.length ? named.map((f) => join(process.cwd(), f))
  : eras ? eras.flatMap((e) => walk(join(root, "data", "staging", e)))
  : walk(join(root, "data"));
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
    console.log(`not formatted: ${rel}`);
    bad++;
  } else {
    writeFileSync(file, want);
    console.log(`formatted: ${rel}`);
    changed++;
  }
}

if (check) {
  if (bad) {
    console.log(`\n${bad} file(s) to fix. Run "npm run format" and commit the result.`);
    process.exit(1);
  }
  console.log(`${files.length} files checked; all are formatted.`);
} else {
  console.log(`${files.length} files checked; ${changed} rewritten.`);
  if (bad) process.exit(1);
}
