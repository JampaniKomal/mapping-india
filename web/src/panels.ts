// What the panels show, as plain functions (tested in tests/web.test.mjs).
import type { Border, BorderNotes, HistEvent, State } from "./map/types.ts";
import type { View } from "./map/index.ts";

/** The GitHub repository that "Report a mistake" and "Data file" open. */
export const REPO = "JampaniKomal/mapping-india";
const BRANCH = "main";

export const fmtYear = (y: number): string => (y < 0 ? `${-y} BCE` : `${y} CE`);

export function fmtArea(km2: number): string {
  if (km2 >= 999_500) return `${(km2 / 1e6).toFixed(1)} million km²`;
  if (km2 >= 9950) return `${Math.round(km2 / 1000)},000 km²`;
  return `${Math.max(1, Math.round(km2 / 100)) * 100} km²`;
}

/** `date_precision` is one word or { from, to }. */
function precision(p: BorderNotes["date_precision"], end: "from" | "to"): string | undefined {
  return typeof p === "string" ? p : p?.[end];
}

/** A year with its precision: exact years plain, others with "c." (a decade or century is still approximate). */
function approx(y: number, p: string | undefined): string {
  return p && p !== "exact" ? `c. ${y}` : String(y);
}

/** Years as a reader reads them: `to` is the first year it no longer holds, so show `to - 1`. */
export function fmtSpan(t: { from: number; to: number }, p?: BorderNotes["date_precision"]): string {
  const a = approx(t.from, precision(p, "from")),
    b = approx(t.to - 1, precision(p, "to"));
  return a === b ? `${a} CE` : `${a} – ${b} CE`;
}

/** A note, and apart from it the page that speaks of one town only: "(for Daulatabad: Imperial Gazetteer vol. 11 p.201)" does not prove the sentence before it. */
export function splitNote(note: string): { said: string; read: string | null } {
  const page = /\s*\(for ([^:()]+): ([^()]+)\)/.exec(note);
  return page ? { said: note.replace(page[0], "").trim(), read: `Read for ${page[1]} only: ${page[2]}.` } : { said: note, read: null };
}

/** Why a border begins or ends, in words; unknown says nothing. */
const CHANGE: Record<string, string> = {
  founding: "the state's founding",
  conquest: "conquest",
  treaty: "a treaty",
  succession: "a new ruler or dynasty",
  annexation: "annexation",
  independence: "independence from an overlord",
  collapse: "the state's collapse",
};
export function changeText(t: Pick<BorderNotes, "begin_change" | "end_change">): string | null {
  const parts: string[] = [];
  const b = t.begin_change && CHANGE[t.begin_change];
  const e = t.end_change && CHANGE[t.end_change];
  if (b) parts.push(`Begins with ${b}`);
  if (e) parts.push(`${b ? "ends" : "Ends"} with ${e}`);
  return parts.length ? `${parts.join("; ")}.` : null;
}

/** A data file, opened for editing on GitHub. */
export const editUrl = (file: string): string => `https://github.com/${REPO}/edit/${BRANCH}/${file}`;

/** A new GitHub issue using the "Report a mistake" form, filled in; `link` is the page as the reader sees it.
 * Only one-line fields: what somebody types into a large box that a link has filled in jumps back on
 * GitHub's page, without a word (tried on 25 Dec 2026). */
export function issueUrl(state: State, border: Pick<Border, "from" | "to"> | undefined, year: number, link: string): string {
  const years = border ? `${border.from}-${border.to - 1}` : String(year);
  const q = new URLSearchParams({
    template: "1-report-a-mistake.yml",
    title: `Mistake: ${state.name} (${years})`,
    state_id: state.id,
    state_name: state.name,
    years,
    link,
  });
  return `https://github.com/${REPO}/issues/new?${q}`;
}

/** An event's year as the reader sees it: "1526", or "c. 750" where the books only know it roughly. */
export const eventYear = (e: HistEvent) => (e.date_precision ? `c. ${e.year}` : `${e.year}`);

/** The event to show as a caption: the latest one within `within` years before (or in) the year. */
export function recentEvent(events: HistEvent[], year: number, within = 20): HistEvent | null {
  let best: HistEvent | null = null;
  for (const e of events) if (e.year <= year && year - e.year < within && (!best || e.year >= best.year)) best = e;
  return best;
}

/** `?year=`, as a whole year, or null when it is missing or no number. */
export function parseYear(s: string | null): number | null {
  const y = Math.round(Number(s));
  return s && Number.isFinite(y) && y ? y : null;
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
