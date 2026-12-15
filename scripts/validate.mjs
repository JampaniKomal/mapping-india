// npm run validate — checks every data file. Exit code 1 if anything is wrong (used by CI on PRs).
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadData, validate } from "./lib/validate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const staging = argv.includes("--era") ? argv[argv.indexOf("--era") + 1].split(",") : argv.includes("--staging");
const data = loadData(root, { staging });
const { errors, warnings } = validate(data);

for (const w of warnings) console.log(`warning: ${w}`);
for (const e of errors) console.log(`ERROR:   ${e}`);

const territories = data.polities.reduce((n, p) => n + (p.data?.territories?.length || 0), 0);
console.log(`\n${data.polities.length} polities, ${territories} territories, ${data.events.length} events`);
if (errors.length) {
  console.log(`${errors.length} error(s). Fix these before merging.`);
  process.exit(1);
}
console.log("All checks passed.");
