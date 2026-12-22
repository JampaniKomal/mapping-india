// Fades feature-state values from where they are to new targets over `ms`, one step per frame.
// A new set of targets takes over from the current in-between values, so scrubbing never jumps.
// Only features whose values change are touched.
import type { StateValues } from "./atlas.ts";

export type SetState = (id: number, values: StateValues) => void;

export class Fader {
  private values = new Map<number, StateValues>();
  private run = 0;
  private set: SetState;
  private ms: number;

  /** `set` gets all of a feature's values, not only the changed ones. */
  constructor(set: SetState, ms = 300) {
    this.set = set;
    this.ms = ms;
  }

  to(targets: Map<number, StateValues>, animate = true): void {
    const changes: { id: number; from: StateValues; to: StateValues }[] = [];
    for (const [id, to] of targets) {
      let from = this.values.get(id) ?? {};
      if (!Object.keys(to).some((k) => (from[k] ?? 0) !== to[k])) continue;
      // a colour that appears from nothing starts as itself, not as black
      if (to.a && !from.a) from = { ...to, a: 0 };
      changes.push({ id, from, to });
    }
    const run = ++this.run;
    const step = (t: number) => {
      for (const c of changes) {
        const v: StateValues = { ...c.from };
        for (const k of Object.keys(c.to)) v[k] = (c.from[k] ?? 0) + (c.to[k]! - (c.from[k] ?? 0)) * t;
        this.values.set(c.id, v);
        this.set(c.id, v);
      }
    };
    if (!animate || !changes.length || typeof requestAnimationFrame === "undefined") {
      step(1);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      if (run !== this.run) return; // a newer change took over
      const t = Math.min(1, (now - start) / this.ms);
      step(t);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
