// The search: states, places and capitals by name, as plain functions (tested in tests/web.test.mjs).
import type { Atlas } from "./map/atlas.ts";

export interface Found {
  kind: "state" | "place";
  /** the state's number, or the piece of land's */
  id: number;
  name: string;
  /** what it is, in a few words */
  about: string;
  /** a year to go to, for a capital */
  year?: number;
}

/** Small letters without accents, so that "Kachchh", "kachchh" and "Kāchchh" are one. */
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** How well a name fits: 0 the same, 1 it begins so, 2 one of its words does, -1 not at all. */
function fit(name: string, q: string): number {
  const n = plain(name);
  return n === q ? 0 : n.startsWith(q) ? 1 : n.split(/[^a-z0-9]+/).some((w) => w.startsWith(q)) || n.includes(` ${q}`) ? 2 : -1;
}

/** The best matches for what the reader typed, two letters or more. */
export function find(atlas: Atlas, text: string, max = 12): Found[] {
  const q = plain(text).trim();
  if (q.length < 2) return [];
  const out: (Found & { rank: number })[] = [];
  atlas.regions.districts.forEach((d, id) => {
    const rank = fit(d.name, q);
    if (rank >= 0) out.push({ rank, kind: "place", id, name: d.name, about: "place through time" });
    for (const name of d.today ?? []) {
      const r = fit(name, q);
      if (r >= 0) out.push({ rank: r + 0.1, kind: "place", id, name, about: `today; on this map: ${d.name}` });
    }
  });
  const places = new Set(out.map((x) => plain(x.name))); // a capital of the same name need not be listed too
  atlas.states.forEach((s, id) => {
    const ranks = [fit(s.name, q), fit(s.short_name, q)].filter((r) => r >= 0);
    if (ranks.length) return out.push({ rank: Math.min(...ranks) + 0.2, kind: "state", id, name: s.name, about: `state, ${s.from}–${s.to - 1}` });
    for (const c of s.capitals) {
      const rank = fit(c.name, q);
      if (rank < 0 || places.has(plain(c.name))) continue;
      out.push({ rank: rank + 0.4, kind: "state", id, name: c.name, about: `capital of ${s.name}, ${c.from}–${c.to - 1}`, year: c.from });
    }
  });
  return out.sort((a, b) => a.rank - b.rank || a.name.length - b.name.length || a.name.localeCompare(b.name)).slice(0, max);
}

/** The year nearest to this one in which the state is on the map. */
export function nearestYear(atlas: Atlas, state: number, year: number): number {
  let best = year,
    away = Infinity;
  for (const b of atlas.borders) {
    if (b.state !== state) continue;
    const y = Math.max(b.from, Math.min(b.to - 1, year));
    if (Math.abs(y - year) < away) [best, away] = [y, Math.abs(y - year)];
  }
  return best;
}
