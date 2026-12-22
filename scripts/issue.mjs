// Turn an approved GitHub issue ("Propose a border" or "Add a state") into a change of the data files:
//   node scripts/issue.mjs event.json      event.json: the payload GitHub gives a workflow ($GITHUB_EVENT_PATH)
// Writes the changed files, ready to commit, and prints a summary in Markdown. Exits 1 with the reason if the
// issue cannot be used as it is. The issue's text is a stranger's: it is only ever read as data here.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { loadData, validate } from "./lib/validate.mjs";
import { formatData } from "./lib/format.mjs";
import { applyBorder } from "./lib/change.mjs";
import { expand } from "./lib/regions.mjs";

const FORMS = { border: "2-propose-a-border.yml", "new-state": "3-add-a-state.yml" };

/** The answers of an issue form, by field id: GitHub writes them under each field's label. */
export function answers(body, form) {
  const ids = new Map([...form.matchAll(/^ {4}id: (\w+)\n {4}attributes:\n {6}label: (.+)$/gm)].map((m) => [m[2].trim().replace(/^"(.*)"$/, "$1"), m[1]]));
  const out = {};
  for (const part of `\n${body.replace(/\r/g, "")}`.split(/\n### /).slice(1)) {
    const k = part.indexOf("\n"), id = ids.get(part.slice(0, k).trim());
    const text = part.slice(k + 1).trim();
    if (id) out[id] = text === "_No response_" ? "" : text;
  }
  return out;
}

const year = (s, what) => {
  const n = Number(s);
  if (!Number.isInteger(n) || n < 1 || n > 1947) throw new Error(`${what} must be a whole year from 1 to 1947, not "${s}"`);
  return n;
};
const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const line = (s) => s.replace(/\s+/g, " ").trim();

// A colour that no state on the map in these years comes close to.
export function freeColor(polities, from, to) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const near = polities.filter((p) => p.data.territories.some((t) => t.from < to && from < t.to)).map((p) => rgb(p.data.color));
  let best = "#8a6d3b", far = -1;
  for (const r of [60, 110, 160, 210]) for (const g of [60, 110, 160, 210]) for (const b of [60, 110, 160, 210]) {
    if (Math.max(r, g, b) - Math.min(r, g, b) < 60) continue; // no greys
    const d = Math.min(...near.map((c) => Math.hypot(c[0] - r, c[1] - g, c[2] - b)), 442);
    if (d > far) [best, far] = ["#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join(""), d];
  }
  return best;
}

/** Apply one issue to loaded data. Returns { changed: the state files to write, title, text }. */
export function applyIssue(data, { kind, number, fields: f }) {
  const from = year(f.year_from, "The first year"), to = year(f.year_to, "The last year") + 1;
  if (from >= to) throw new Error("The first year must come before the last");
  const { problems } = expand(f.districts, data.regions);
  if (problems.length) throw new Error(`The list of districts cannot be used: ${problems.join("; ")}. Use the editor on the map, or fix the list in the issue.`);
  if (line(f.source ?? "").length < 8) throw new Error("There is no source");
  const key = `issue-${number}`;
  data.sources[key] = { citation: line(f.source), url: null };
  const confidence = /^(high|medium|low)/.exec(f.confidence ?? "")?.[1] ?? "low";
  const border = { from, to, confidence, note: line(f.why || f.change || "Proposed on GitHub."), method: "drawn from the sources' descriptions", sources: [key], status: "draft", regions: f.districts };
  let id;
  if (kind === "new-state") {
    id = slug(f.proposed_id || f.name);
    if (!id) throw new Error("The state has no name");
    if (data.polities.some((p) => p.data.id === id)) throw new Error(`There is already a state "${id}". If it is the same one, use "Propose a border"; if not, give another id.`);
    const name = line(f.name);
    const wikidata = /^Q[1-9]\d*$/.exec(line(f.wikidata ?? ""))?.[0];
    data.polities.push({ file: `data/polities/${id}.json`, data: { id, name, short_name: name.slice(0, 20).trim(), color: freeColor(data.polities, from, to), ...(wikidata ? { wikidata } : {}), capitals: [], territories: [border] } });
  } else {
    const wanted = line(f.state_id || "") || data.polities.find((p) => p.data.name.toLowerCase() === line(f.state_name ?? "").toLowerCase())?.data.id;
    id = data.polities.find((p) => p.data.id === wanted)?.data.id;
    if (!id) throw new Error(`There is no state "${line(f.state_id || f.state_name || "")}" on the map`);
  }
  const changed = applyBorder(data.polities, data.regions, id, border);
  const { errors } = validate(data);
  if (errors.length) throw new Error(`The data would not pass its checks: ${errors.slice(0, 5).join("; ")}`);
  const name = data.polities.find((p) => p.data.id === id).data.name;
  const others = changed.filter((p) => p.data.id !== id).map((p) => p.data.name);
  return {
    changed,
    title: `${kind === "new-state" ? "Add" : "Change"} ${name}, ${from}–${to - 1}`,
    text: `From issue #${number}. ${others.length ? `These states lose land in those years: ${others.join(", ")}.` : "No other state loses land."}`,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const { issue } = JSON.parse(readFileSync(process.argv[2], "utf8"));
  try {
    const kind = issue.labels.map((l) => l.name).find((n) => FORMS[n]);
    if (!kind) throw new Error(`Only issues labelled ${Object.keys(FORMS).join(" or ")} can become a pull request`);
    const form = readFileSync(join(root, ".github", "ISSUE_TEMPLATE", FORMS[kind]), "utf8").replace(/\r/g, "");
    const data = loadData(root);
    const { changed, title, text } = applyIssue(data, { kind, number: issue.number, fields: answers(issue.body ?? "", form) });
    for (const p of changed) writeFileSync(join(root, p.file), formatData(p.data, "polity", data.regions));
    writeFileSync(join(root, "data", "sources.json"), formatData(data.sources, "sources"));
    console.log(`${title}\n\n${text}`);
  } catch (e) {
    console.log(`This issue cannot become a pull request yet.\n\n${e.message}`);
    process.exit(1);
  }
}
