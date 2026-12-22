// What the panels show, as plain functions (tested in tests/web.test.mjs).
import type { HistEvent, Polity, Territory } from "./map/types.ts";
import type { View } from "./map/index.ts";

/** The GitHub repository that "Report a mistake" and "Edit this border" open. */
export const REPO = "JampaniKomal/mapping-india";
const BRANCH = "main";

export const fmtYear = (y: number): string => (y < 0 ? `${-y} BCE` : `${y} CE`);

export function fmtArea(km2: number): string {
  if (km2 >= 1e6) return `${(km2 / 1e6).toFixed(1)} million km²`;
  if (km2 >= 1e4) return `${Math.round(km2 / 1000)},000 km²`;
  return `${Math.max(1, Math.round(km2 / 100)) * 100} km²`;
}

/** `date_precision` is one word or { from, to }. */
function precision(p: Territory["date_precision"], end: "from" | "to"): string | undefined {
  return typeof p === "string" ? p : p?.[end];
}

/** A year with its precision: exact years plain, others with "c." (a decade or century is still approximate). */
function approx(y: number, p: string | undefined): string {
  return p && p !== "exact" ? `c. ${y}` : String(y);
}

/** A territory's dates as a reader reads them: `to` is the first year it no longer holds, so show `to - 1`. */
export function fmtSpan(t: Pick<Territory, "from" | "to" | "date_precision">): string {
  const p = t.date_precision;
  return `${approx(t.from, precision(p, "from"))} – ${approx(t.to - 1, precision(p, "to"))} CE`;
}

/** Why a snapshot begins or ends, in words; `era-edge` (a cut at the era folder's end) and unknown say nothing. */
const CHANGE: Record<string, string> = {
  founding: "the state's founding",
  conquest: "conquest",
  treaty: "a treaty",
  succession: "a new ruler or dynasty",
  annexation: "annexation",
  independence: "independence from an overlord",
  collapse: "the state's collapse",
};
export function changeText(t: Pick<Territory, "begin_change" | "end_change">): string | null {
  const parts: string[] = [];
  const b = t.begin_change && CHANGE[t.begin_change];
  const e = t.end_change && CHANGE[t.end_change];
  if (b) parts.push(`Begins with ${b}`);
  if (e) parts.push(`${b ? "ends" : "Ends"} with ${e}`);
  return parts.length ? `${parts.join("; ")}.` : null;
}

/** The data file to edit for a state in a year: the one in that year's era folder, while e0–e6 are staged. */
export function fileFor(p: Polity, era: string | null): string {
  const files = p.files?.length ? p.files : [`data/polities/${p.id}.json`];
  return (era && files.find((f) => f.split("/").includes(era))) || files[0]!;
}

export function editUrl(p: Polity, era: string | null): string {
  return `https://github.com/${REPO}/edit/${BRANCH}/${fileFor(p, era)}`;
}

/** A new GitHub issue using the "Report a mistake" form, filled in; `link` is the page as the reader sees it. */
export function issueUrl(p: Polity, t: Territory | undefined, year: number, link: string): string {
  const years = t ? `${t.from}-${t.to - 1}` : String(year);
  const q = new URLSearchParams({
    template: "1-report-a-mistake.yml",
    title: `Mistake: ${p.name} (${years})`,
    state_id: p.id,
    state_name: p.name,
    years,
    whats_wrong: `Viewed year ${year}: ${link}\n\n`,
  });
  return `https://github.com/${REPO}/issues/new?${q}`;
}

/** The event to show as a caption: the latest one within `within` years before (or in) the year. */
export function recentEvent(events: HistEvent[], year: number, within = 20): HistEvent | null {
  let best: HistEvent | null = null;
  for (const e of events) if (e.year <= year && year - e.year < within && (!best || e.year >= best.year)) best = e;
  return best;
}

/** `?view=w,s,e,n`, or null when it is missing or not a sane box. */
export function parseView(s: string | null): View | null {
  if (!s) return null;
  const v = s.split(",").map(Number);
  if (v.length !== 4 || !v.every(Number.isFinite)) return null;
  const [w, so, e, n] = v as View;
  if (w >= e || so >= n || so < -85 || n > 85 || w < -180 || e > 180) return null;
  return [w, so, e, n];
}

export const formatView = (v: View): string => v.map((n) => n.toFixed(2)).join(",");
