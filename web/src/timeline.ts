// The timeline's arithmetic, kept out of the Svelte files so the tests can run it in Node.
import type { HistEvent } from "./map/types.ts";

/** Years per second while playing (tried out: fast enough to watch borders move, slow enough to read). */
export const PLAY_SPEED = 25;

/** Events that fall on the timeline. */
export function ticks(events: HistEvent[], min: number, max: number): HistEvent[] {
  return events.filter((e) => e.year >= min && e.year <= max);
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
