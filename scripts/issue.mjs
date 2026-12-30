// Turn an approved GitHub issue ("Propose a border" or "Add a state") into a change of the data files:
//   node scripts/issue.mjs event.json      event.json: the payload GitHub gives a workflow ($GITHUB_EVENT_PATH)
// Writes the changed files, ready to commit, and prints a title and a text for the pull request, in Markdown.
// Exits 2 if the issue cannot be used as it is, and prints why, for a comment. The issue's text is a stranger's: it is only ever
// read as data here, and printed again only inside backticks, where it cannot call anybody or pass for our words. Only a
// state's name goes into the title as it is, so it may hold nothing but plain letters and a few signs.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { booksIn, hasPage, loadData, validate } from "./lib/validate.mjs";
import { formatData } from "./lib/format.mjs";
import { isMain } from "./lib/main.mjs";
import { applyBorder } from "./lib/change.mjs";
import { expand } from "./lib/regions.mjs";

const FORMS = { border: "2-propose-a-border.yml", "new-state": "3-add-a-state.yml" };
const NAME_MAX = 80; // as in the editor on the map
const NOTE_MAX = 300; // more than two sentences is for the issue, not for the map

/** The fields of an issue form: [id, label] each. */
const fieldsOf = (form) => [...form.matchAll(/^ {4}id: (\w+)\n {4}attributes:\n {6}label: (.+)$/gm)].map((m) => [m[1], m[2].trim().replace(/^"(.*)"$/, "$1")]);
/** An issue as a reader sees it: without the comments that GitHub hides. */
const visible = (body) => `\n${body.replace(/\r/g, "").replace(/<!--[\s\S]*?(-->|$)/g, "")}`;
const parts = (body) => visible(body).split(/\n### /).slice(1).map((part) => {
  const k = part.indexOf("\n");
  return k < 0 ? [part.trim(), ""] : [part.slice(0, k).trim(), part.slice(k + 1).trim()];
});

/** The answers of an issue form, by field id: GitHub writes them under each field's label. */
export function answers(body, form) {
  const ids = new Map(fieldsOf(form).map(([id, label]) => [label, id]));
  const out = {};
  for (const [label, text] of parts(body)) {
    const id = ids.get(label);
    if (!id) continue;
    if (id in out) throw new Error(`The heading "${label}" is there twice, so it is not clear which answer counts`);
    out[id] = text === "_No response_" ? "" : text;
  }
  return out;
}

/** Which form an issue was made with: its label says so; without one, the headings that GitHub writes. */
export function formOf(labels, body, forms) {
  const headings = new Set(parts(body).map(([label]) => label));
  return labels.find((n) => forms[n]) ?? Object.keys(forms).find((k) => fieldsOf(forms[k]).every(([, label]) => headings.has(label)));
}

const line = (s) => (s ?? "").replace(/\s+/g, " ").trim();
const short = (s, max) => (s.length > max ? `${s.slice(0, max).trim()}…` : s);
const quote = (s, max = 300) => `\`${short(line(s).replace(/`/g, "'"), max)}\``;
const span = (a, b) => (a === b - 1 ? `${a}` : `${a}–${b - 1}`);
const year = (s, what) => {
  const n = Number(line(s) || NaN);
  if (!Number.isInteger(n) || n < 1 || n > 1947) throw new Error(`${what} must be a whole year from 1 to 1947, not "${short(line(s), 20)}"`);
  return n;
};
const noAccents = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const slug = (s) => noAccents(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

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
  if (problems.length) throw new Error(`The list of districts cannot be used: ${problems.slice(0, 5).join("; ")}. Use the editor on the map, or fix the list in the issue`);
  if (line(f.source).length < 8) throw new Error("There is no source");

  const key = `issue-${number}`, why = line(f.why);
  let evidence = /^(high|medium|low)/.exec(f.confidence ?? "")?.[1];
  if (evidence === "high" && !hasPage(why)) evidence = "medium"; // "high" needs a page in the note
  data.sources[key] = { citation: line(f.source), url: null };
  const say = why.length > NOTE_MAX ? "" : why && !/[.!?)]$/.test(why) ? `${why}.` : why;
  const known = booksIn(say, data.sources); // a book that the note names must stand in the sources too
  const border = { from, to, confidence: evidence ?? "low", note: say || `Suggested on GitHub, issue ${number}.`, method: "drawn from the sources' descriptions", sources: [...known, key], status: "draft", regions: f.districts };

  let id;
  const text = [], byHand = [];
  if (kind === "new-state") {
    const name = noAccents(line(f.name)); // as everywhere on the map
    if (name.length > NAME_MAX) throw new Error(`The name has ${name.length} letters; ${NAME_MAX} is the most`);
    if (!/^[A-Za-z][A-Za-z0-9 '().,-]*$/.test(name)) throw new Error("Give the state's usual English name in plain letters (a-z); digits, spaces and ' ( ) . , - may be in it too");
    id = slug(line(f.proposed_id) || name);
    if (!id) throw new Error("The state has no name");
    if (data.polities.some((p) => p.data.id === id)) throw new Error(`There is already a state "${short(id, 60)}". If it is the same one, use "Propose a border"; if not, give another id`);
    const wikidata = /^Q[1-9]\d*$/.exec(line(f.wikidata))?.[0];
    data.polities.push({ file: `data/polities/${id}.json`, data: { id, name, short_name: name.slice(0, 20).trim(), color: freeColor(data.polities, from, to), ...(wikidata ? { wikidata } : {}), capitals: [], territories: [] } }); // applyBorder gives it the border
    byHand.push("a summary in one sentence", `the capital${line(f.capitals) ? `: ${quote(f.capitals)}` : ""}`);
    if (line(f.overlord)) byHand.push(`the overlord: ${quote(f.overlord)}`);
    if (name.length > 20) byHand.push(`a shorter name for the map than ${quote(name.slice(0, 20))}`);
  } else {
    const wanted = line(f.state_id), name = line(f.state_name).toLowerCase();
    const state = data.polities.find((p) => (wanted ? p.data.id === wanted : p.data.name.toLowerCase() === name))?.data;
    if (!state) throw new Error(`There is no state "${short(wanted || line(f.state_name), 60)}" on the map`);
    id = state.id;
    const old = state.territories.filter((t) => t.from < to && from < t.to).sort((a, b) => a.from - b.from);
    if (old.length) text.push(`- **What stays:** the note, the sources, the name and the dating of ${old.length === 1 ? "the border" : "the borders"} the map has now (${old.map((t) => `${span(t.from, t.to)}, ${t.confidence}`).join("; ")}). ${old.length === 1 ? "It gets" : "Each gets"} the new land and the new source.`);
    const covered = old.reduce((n, t) => n + Math.min(t.to, to) - Math.max(t.from, from), 0);
    if (covered < to - from) text.push(`- **New:** ${old.length ? "in the other years" : "in these years"} the map had no land for this state.`);
  }
  if (why && !say) byHand.push(`a note in one or two sentences; what the source says has ${why.length} letters and stays in the issue`);

  const changed = applyBorder(data.polities, data.regions, id, border, (t) => ({
    note: [t.note, say].filter(Boolean).join(" "),
    sources: [...new Set([...t.sources, ...known, key])],
    status: "draft",
  }));
  const { errors } = validate(data);
  if (errors.length) throw new Error(`The data would not pass its checks: ${errors.slice(0, 5).join("; ")}`);

  const { name } = data.polities.find((p) => p.data.id === id).data;
  const others = changed.filter((p) => p.data.id !== id).map((p) => p.data.name);
  text.push(others.length ? `- **States that lose land in those years:** ${others.join(", ")}.` : "- No other state loses land.");
  if (byHand.length) text.push(`- **Still to add by hand:** ${byHand.join("; ")}.`);
  const said = [["Source", f.source], ["What it says", f.why], ["What changes", f.change], ["Evidence", f.confidence], ["If it is a map", f.map_status]].filter(([, v]) => line(v));
  return {
    changed,
    title: `${kind === "new-state" ? "Add" : "Change"} ${name}, ${span(from, to)}`,
    text: [
      `From issue #${number}.`, "", ...text, "", "In the proposer's words:", "", ...said.map(([what, v]) => `- ${what}: ${quote(v)}`), "",
      "Before merging:", "", "- [ ] The checks ran and are green (the button on this page lets them start)", "- [ ] I looked the source up, and it says this", "- [ ] The note says what the land shows, in neutral words", "- [ ] The confidence fits the evidence", "",
      "If GitHub reports a conflict in `data/sources.json` (another suggestion was merged first): press **Resolve conflicts** and keep both entries, with a comma between them.",
    ].join("\n"),
  };
}

if (isMain(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const { issue } = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const forms = Object.fromEntries(Object.entries(FORMS).map(([k, f]) => [k, readFileSync(join(root, ".github", "ISSUE_TEMPLATE", f), "utf8").replace(/\r/g, "")]));
  const data = loadData(root), body = issue.body ?? "";
  try {
    const kind = formOf(issue.labels.map((l) => l.name), body, forms);
    if (!kind) throw new Error('Only the forms "Propose a border" and "Add a state" can become a pull request. Anything else is changed by hand, in the files under data/');
    const { changed, title, text } = applyIssue(data, { kind, number: issue.number, fields: answers(body, forms[kind]) });
    for (const p of changed) writeFileSync(join(root, p.file), formatData(p.data, "polity", data.regions));
    writeFileSync(join(root, "data", "sources.json"), formatData(data.sources, "sources"));
    console.log(`${title}\n\n${text}`);
  } catch (e) {
    if (e.constructor !== Error || e.code) throw e; // our own trouble, not the issue's fault
    // the reason may repeat words from the issue, so it goes into a code block
    console.log(`This issue cannot become a pull request yet:\n\n    ${short(line(e.message), 900)}.\n\nIf that can be put right, edit the issue. A maintainer then takes the label \`approved\` off and puts it on again, and it is tried afresh.`);
    process.exitCode = 2;
  }
}
