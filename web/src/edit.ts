// The border editor's logic, kept out of the Svelte file so the tests can run it in Node: which
// districts a proposal holds, what it changes, and the GitHub issue it becomes. The issue forms are
// .github/ISSUE_TEMPLATE/2-propose-a-border.yml and 3-add-a-state.yml; scripts/issue.mjs reads them.
import { compress, km2Of, type Regions } from "../../scripts/lib/regions.mjs";
import type { Atlas } from "./map/atlas.ts";
import type { Border } from "./map/types.ts";
import { REPO } from "./panels.ts";

export interface Draft {
  /** the state's number, or null for a state the map does not have yet */
  state: number | null;
  /** its name, when it is new */
  name: string;
  from: number;
  /** the last year it holds this land, as a reader writes it (the data's `to` is one more) */
  last: number;
  /** the districts it holds */
  set: Set<number>;
  source: string;
  why: string;
}

/** Start from the state's border in this year, or with nothing. */
export function draftFrom(atlas: Atlas, border: Border | null, year: number): Draft {
  return {
    state: border?.state ?? null,
    name: "",
    from: border?.from ?? year,
    last: border ? border.to - 1 : year,
    set: new Set(border?.districts ?? []),
    source: "",
    why: "",
  };
}

/** Add or remove a district, or its whole region: a region goes in unless all of it is in already. */
export function paint(set: Set<number>, district: number, R: Regions, whole: boolean): Set<number> {
  const out = new Set(set);
  const members = whole ? R.groups.get(R.districts[district]!.group)!.members : [district];
  const all = members.every((i) => out.has(i));
  for (const i of members) if (all) out.delete(i);
    else out.add(i);
  return out;
}

export interface Changes {
  added: number[];
  removed: number[];
  /** other states that hold some of the added land in these years: they would lose it */
  taken: { state: number; districts: number[]; from: number; to: number }[];
  /** the state's own other borders in these years, which this one would replace */
  own: { from: number; to: number; lost: number[] }[];
  km2: number;
}

/** What the draft changes against the border it started from, and against the neighbours. */
export function changes(atlas: Atlas, draft: Draft, before: Border | null): Changes {
  const was = new Set(before?.districts ?? []);
  const added = [...draft.set].filter((i) => !was.has(i)).sort((a, b) => a - b);
  const removed = [...was].filter((i) => !draft.set.has(i)).sort((a, b) => a - b);
  const taken: Changes["taken"] = [];
  for (const b of atlas.borders) {
    if (b.state === draft.state || b.to <= draft.from || b.from > draft.last) continue;
    const lost = b.districts.filter((i) => draft.set.has(i));
    if (!lost.length) continue;
    const from = Math.max(b.from, draft.from), to = Math.min(b.to - 1, draft.last);
    // one line for a state that holds the same land over several of its borders in a row
    const last = taken.findLast((t) => t.state === b.state);
    if (last && last.to === from - 1 && last.districts.join() === lost.join()) last.to = to;
    else taken.push({ state: b.state, districts: lost, from, to });
  }
  const own = atlas.borders
    .filter((b) => b.state === draft.state && b !== before && b.from <= draft.last && b.to > draft.from)
    .map((b) => ({ from: Math.max(b.from, draft.from), to: Math.min(b.to - 1, draft.last), lost: b.districts.filter((i) => !draft.set.has(i)) }));
  return { added, removed, taken, own, km2: km2Of([...draft.set], atlas.regions) };
}

/** Return a reason if the draft breaks the Himalayan frontier rule (docs/POLICY.md), or null. */
export function frontierProblem(atlas: Atlas, draft: Draft): string | null {
  const id =
    draft.state !== null
      ? atlas.states[draft.state]!.id
      : draft.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "");
  for (const i of draft.set) {
    const d = atlas.regions.districts[i]!;
    if (d.empty !== undefined && draft.last >= d.empty) {
      return `${d.name} must stay empty from ${d.empty} CE under the frontier rule.`;
    }
    const since = id ? d.not?.[id] : undefined;
    if (since !== undefined && draft.last >= since) {
      return `${d.name} may not be shown under this state from ${since} CE under the frontier rule.`;
    }
  }
  return null;
}

/** Regions beyond the subcontinent: they are on the map only for the states that reached out of it or into it, and
 * the map does not follow who else held them (docs/POLICY.md says so of Tibet). */
export const BEYOND = new Set(["khurasan", "transoxiana", "persia-east", "tarim", "tibet", "siam-yunnan"]);

/** Whether to ask the reader for the state that is missing on a piece of land that nobody holds this year: not
 * beyond the subcontinent, and not where the frontier rule leaves land empty or bars a state. */
export function mayAdd(atlas: Atlas, district: number, year: number): boolean {
  const d = atlas.regions.districts[district]!;
  const tibetan = d.id === "chumbi" ? 1792 : undefined; // from then on left empty as Tibet is, says the policy
  return !BEYOND.has(d.group) && ![d.empty, tibetan, ...Object.values(d.not ?? {})].some((from) => from !== undefined && year >= from);
}

/** What still keeps a draft from being sent, in words, or null when it is ready. */
export function missing(draft: Draft, c: Changes, atlas?: Atlas): string | null {
  if (draft.state === null && !draft.name.trim()) return "Give the state a name.";
  if (!Number.isInteger(draft.from) || !Number.isInteger(draft.last) || draft.from < 1 || draft.last > 1947) return "Years run from 1 to 1947.";
  if (draft.from > draft.last) return "The first year must come before the last.";
  if (!draft.set.size) return "Click the land the state held.";
  if (draft.state !== null && !c.added.length && !c.removed.length) return "Click a piece of land to add it or take it away.";
  const rule = atlas ? frontierProblem(atlas, draft) : null;
  if (rule) return rule;
  if (draft.source.trim().length < 8) return "Name a published source, with the page.";
  if (atlas && draftIssue(atlas, draft, c).length > MAX_LINK) return "This is too long for GitHub's form. Please shorten what the source says; you can add more in a comment, once it is sent.";
  return null;
}

const list = (ids: number[], R: Regions, max = 40) =>
  ids.slice(0, max).map((i) => R.districts[i]!.name).join(", ") + (ids.length > max ? ` and ${ids.length - max} more` : "");

/** GitHub keeps a filled-in form through its sign-in page up to an address of about 6,100 characters
 * (tried on 23 Dec 2026); a longer one arrives empty. The longest border of today needs 1,750. */
const MAX_LINK = 5800;

/** The GitHub issue for a draft: the form, filled in. */
export function draftIssue(atlas: Atlas, draft: Draft, c: Changes): string {
  const R = atlas.regions;
  const words = compress(draft.set, R);
  const years = { year_from: String(draft.from), year_to: String(draft.last) };
  const text = { source: draft.source.trim(), why: draft.why.trim() };
  let q: Record<string, string>;
  if (draft.state === null) {
    q = { template: "3-add-a-state.yml", title: `New state: ${draft.name.trim()} (${draft.from}-${draft.last})`, name: draft.name.trim(), ...years, districts: words, ...text };
  } else {
    const s = atlas.states[draft.state]!;
    const what = [c.added.length ? `Adds: ${list(c.added, R)}.` : "", c.removed.length ? `Takes away: ${list(c.removed, R)}.` : ""].filter(Boolean).join(" ");
    q = {
      template: "2-propose-a-border.yml",
      title: `Border: ${s.name} (${draft.from}-${draft.last})`,
      state_id: s.id,
      state_name: s.name,
      ...years,
      districts: words,
      change: what,
      ...text,
    };
  }
  return `https://github.com/${REPO}/issues/new?${new URLSearchParams(q)}`;
}
