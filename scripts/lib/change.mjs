// Changing the data from a proposal, and saying in words what a change does. Used by scripts/issue.mjs
// (an approved GitHub issue becomes a pull request) and scripts/diff.mjs (what a pull request changes).
import { compress, expand, km2Of } from "./regions.mjs";

const overlaps = (t, from, to) => t.from < to && from < t.to;

/** Cut a state's borders so that none of them covers [from, to) any more; the pieces outside stay. */
function cutOut(territories, from, to) {
  return territories.flatMap((t) => {
    if (!overlaps(t, from, to)) return [t];
    const out = [];
    if (t.from < from) out.push({ ...t, to: from, end_change: undefined });
    if (t.to > to) out.push({ ...t, from: to, begin_change: undefined });
    return out;
  });
}
const tidy = (list) => list.sort((a, b) => a.from - b.from).map((t) => Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined)));

/** Give a state this land in [from, to). `border` is the new territory. States that held some of it in
 * those years lose it, so the data stays valid. Returns the files that changed. Changes `polities`. */
export function applyBorder(polities, R, id, border) {
  const own = polities.find((p) => p.data.id === id);
  if (!own) throw new Error(`there is no state with the id "${id}"`);
  const { set, problems } = expand(border.regions, R);
  if (problems.length) throw new Error(problems.join("; "));
  own.data.territories = tidy([...cutOut(own.data.territories, border.from, border.to), { ...border, regions: compress(set, R) }]);
  const changed = new Set([own]);
  const taken = new Set(set);
  for (const p of polities) {
    if (p === own) continue;
    const next = p.data.territories.flatMap((t) => {
      if (!overlaps(t, border.from, border.to)) return [t];
      const land = expand(t.regions, R).set;
      const left = land.filter((i) => !taken.has(i));
      if (left.length === land.length) return [t];
      changed.add(p);
      const from = Math.max(t.from, border.from), to = Math.min(t.to, border.to);
      const pieces = cutOut([t], from, to);
      if (left.length) pieces.push({ ...t, from, to, ...(from > t.from ? { begin_change: undefined } : {}), ...(to < t.to ? { end_change: undefined } : {}), regions: compress(left, R) });
      return pieces;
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
      const { regions, from, to, begin_change, end_change, set, ...rest } = t;
      return JSON.stringify(rest);
    };
    let details = Boolean(a && b && polityMeta(a) !== polityMeta(b));
    let last = null;
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [y, to] = [cuts[i], cuts[i + 1]];
      const wt = ta.find((t) => t.from <= y && y < t.to);
      const it = tb.find((t) => t.from <= y && y < t.to);
      if (wt && it && (borderCore(wt) !== borderCore(it) || (wt.from === it.from && wt.begin_change !== it.begin_change) || (wt.to === it.to && wt.end_change !== it.end_change))) details = true;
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
