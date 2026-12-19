// The timeline's arithmetic, kept out of the Svelte files so the tests can run it in Node.
import type { EraIndex, HistEvent } from "./map/types.ts";

/** Years per second while playing (spike 1: fast enough to watch borders move, slow enough to read). */
export const PLAY_SPEED = 25;

export interface Segment {
  from: number;
  to: number;
  polity: string | null;
}

/** The whole ribbon: every era's segments in order, with years no era covers as empty segments. */
export function segments(index: EraIndex): Segment[] {
  const out: Segment[] = [];
  for (const era of index.eras) {
    const last = out.at(-1);
    if (last && last.to < era.from) out.push({ from: last.to, to: era.from, polity: null });
    for (const s of era.ribbon ?? [{ from: era.from, to: era.to, polity: null }]) {
      const prev = out.at(-1);
      if (prev && prev.polity === s.polity && prev.to === s.from) prev.to = s.to;
      else out.push({ ...s });
    }
  }
  return out;
}

/** Where a year sits along the timeline, 0–100. */
export function pct(year: number, min: number, max: number): number {
  return max > min ? ((year - min) / (max - min)) * 100 : 0;
}

/** How far to shift the year label left (in % of its width) so it stays on screen near both ends. */
export function labelShift(p: number): number {
  return p < 8 ? -15 : p > 92 ? -85 : -50;
}

/** Events that fall on the timeline, with their place along it. */
export function ticks(events: HistEvent[], min: number, max: number): (HistEvent & { at: number })[] {
  return events.filter((e) => e.year >= min && e.year <= max).map((e) => ({ ...e, at: pct(e.year, min, max) }));
}

/** The year a key moves to, or null if the key is not ours. ← → one year (Shift: ten), Home, End. */
export function keyYear(key: string, shift: boolean, year: number, min: number, max: number): number | null {
  const clamp = (y: number) => Math.max(min, Math.min(max, y));
  switch (key) {
    case "ArrowLeft":
      return clamp(year - (shift ? 10 : 1));
    case "ArrowRight":
      return clamp(year + (shift ? 10 : 1));
    case "Home":
      return min;
    case "End":
      return max;
    default:
      return null;
  }
}

/** One step of Play: the new position after `ms`, and whether it reached the end. */
export function advance(pos: number, ms: number, max: number, speed = PLAY_SPEED): { pos: number; done: boolean } {
  const next = pos + (ms / 1000) * speed;
  return next >= max ? { pos: max, done: true } : { pos: next, done: false };
}
