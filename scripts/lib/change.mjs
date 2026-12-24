// Changing the data from a proposal, and saying in words what a change does. Used by scripts/issue.mjs
// (an approved GitHub issue becomes a pull request) and scripts/diff.mjs (what a pull request changes).
import { compress, expand, km2Of } from "./regions.mjs";

const overlaps = (t, from, to) => t.from < to && from < t.to;

/** The part of a border between two of its years. A year where it was cut is no beginning or end any more, so
 * what the border said about that year (why, and how exactly it is known) goes. */
function part(t, from, to) {
  const out = { ...t, from, to }, cutStart = from > t.from, cutEnd = to < t.to;
  if (cutStart) out.begin_change = undefined;
  if (cutEnd) out.end_change = undefined;
  if (t.date_precision && (cutStart || cutEnd)) {
    const known = precision(t), left = {};
    if (!cutStart && known.from) left.from = known.from;
    if (!cutEnd && known.to) left.to = known.to;
    out.date_precision = Object.keys(left).length ? left : undefined;
  }
  return out;
}
/** How exactly the first and the last year are known: { from, to }, whichever way the file says it. */
const precision = (t) => (typeof t.date_precision === "string" ? { from: t.date_precision, to: t.date_precision } : (t.date_precision ?? {}));

/** Cut a state's borders so that none of them covers [from, to) any more; the pieces outside stay. */
const cutOut = (territories, from, to) =>
  territories.flatMap((t) => (overlaps(t, from, to) ? [...(t.from < from ? [part(t, t.from, from)] : []), ...(t.to > to ? [part(t, to, t.to)] : [])] : [t]));
const tidy = (list) => list.sort((a, b) => a.from - b.from).map((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)));

/** Give a state the land of `border` in its years. Where the state had a border, that one keeps everything written
 * about it (note, sources, name, dating) and gets the new land, with the changes that `amend(old)` returns; years
 * without one get `border` itself. States that held some of the land in those years lose it, so the data stays
 * valid. Returns the files that changed. Changes `polities`. */
export function applyBorder(polities, R, id, border, amend = () => ({})) {
  const own = polities.find((p) => p.data.id === id);
  if (!own) throw new Error(`there is no state with the id "${id}"`);
  const { set, problems } = expand(border.regions, R);
  if (problems.length) throw new Error(problems.join("; "));
  const { from, to } = border, regions = compress(set, R), now = [];
  let year = from;
  for (const t of own.data.territories.filter((t) => overlaps(t, from, to)).sort((a, b) => a.from - b.from)) {
    if (t.from > year) now.push({ ...border, from: year, to: t.from, regions });
    const end = Math.min(t.to, to);
    now.push({ ...part(t, Math.max(t.from, from), end), ...amend(t), regions });
    year = end;
  }
  if (year < to) now.push({ ...border, from: year, to, regions });
  own.data.territories = tidy([...cutOut(own.data.territories, from, to), ...now]);

  const changed = new Set([own]), taken = new Set(set);
  for (const p of polities) {
    if (p === own) continue;
    const next = p.data.territories.flatMap((t) => {
      if (!overlaps(t, from, to)) return [t];
      const land = expand(t.regions, R).set;
      const left = land.filter((i) => !taken.has(i));
      if (left.length === land.length) return [t];
      changed.add(p);
      return [...cutOut([t], from, to), ...(left.length ? [{ ...part(t, Math.max(t.from, from), Math.min(t.to, to)), regions: compress(left, R) }] : [])];
    });
    if (changed.has(p)) {
      if (!next.length) throw new Error(`${p.data.name} would have no land left in any year; change it by hand`);
      p.data.territories = tidy(next);
    }
  }
  return [...changed];
}

/** What changed between two sets of data, in Markdown lines, biggest change first; and the years to look at. */
export function describe(before, after, R) {
  const byId = (d) => new Map(d.polities.map((p) => [p.data.id, p.data]));
  const A = byId(before), B = byId(after);
  const rows = [], texts = [];
  const name = (i) => R.districts[i].name;
  const list = (ids) => ids.slice(0, 15).map(name).join(", ") + (ids.length > 15 ? ` and ${ids.length - 15} more` : "");
  const span = (a, b) => (a === b - 1 ? `${a}` : `${a}–${b - 1}`);
  for (const id of [...new Set([...A.keys(), ...B.keys()])].sort()) {
    const a = A.get(id), b = B.get(id);
    const ta = (a?.territories ?? []).map((t) => ({ ...t, set: expand(t.regions, R).set })), tb = (b?.territories ?? []).map((t) => ({ ...t, set: expand(t.regions, R).set }));
    const cuts = [...new Set([...ta, ...tb].flatMap((t) => [t.from, t.to]))].sort((x, y) => x - y);
    const polityMeta = (p) => JSON.stringify(p && { ...p, territories: undefined });
    const borderCore = (t) => {
      const { regions, from, to, begin_change, end_change, date_precision, set, ...rest } = t;
      return JSON.stringify(rest);
    };
    // what is said about a border's first and last year counts only while that year stays
    const start = (t) => `${t.begin_change} ${precision(t).from}`, end = (t) => `${t.end_change} ${precision(t).to}`;
    let details = Boolean(a && b && polityMeta(a) !== polityMeta(b));
    let last = null;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [y, to] = [cuts[i], cuts[i + 1]];
      const wt = ta.find((t) => t.from <= y && y < t.to);
      const it = tb.find((t) => t.from <= y && y < t.to);
      if (wt && it && (borderCore(wt) !== borderCore(it) || (wt.from === it.from && start(wt) !== start(it)) || (wt.to === it.to && end(wt) !== end(it)))) details = true;
      const was = wt?.set ?? [], is = it?.set ?? [];
      const plus = is.filter((d) => !was.includes(d)), minus = was.filter((d) => !is.includes(d));
      if (!plus.length && !minus.length) { last = null; continue; }
      const key = `${plus}|${minus}`;
      if (last?.key === key) last.to = to;
      else rows.push((last = { key, name: (b ?? a).name, from: y, to, plus, minus, was: km2Of(was, R), is: km2Of(is, R), size: km2Of([...plus, ...minus], R) }));
    }
    if (details) texts.push(b.name);
  }
  rows.sort((x, y) => y.size * (y.to - y.from) - x.size * (x.to - x.from));
  const km = (n) => `${Math.round(n / 1000).toLocaleString("en-US")},000 km²`.replace(/^0,000/, "under 1,000");
  const lines = rows.map((r) => `- **${r.name}**, ${span(r.from, r.to)}: ${[r.plus.length ? `+ ${list(r.plus)}` : "", r.minus.length ? `− ${list(r.minus)}` : ""].filter(Boolean).join("; ")} (${r.was ? km(r.was) : "not on the map"} → ${r.is ? km(r.is) : "not on the map"})`);
  if (texts.length) lines.push(`- Notes, dates, sources or other details changed: ${texts.join(", ")}`);
  return { lines, years: [...new Set(rows.slice(0, 4).map((r) => Math.floor((r.from + r.to - 1) / 2)))] };
}
