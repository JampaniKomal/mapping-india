// Fades feature-state values from where they are to new targets over `ms`, one step per frame.
// A new target set takes over from the current in-between values, so scrubbing never jumps.
// Only features whose values change are touched, so a year change inside the same slice costs
// almost nothing.
import type { StateValues } from "./era.ts";

export type SetState = (id: number, values: StateValues) => void;

export class Fader {
  private values = new Map<number, StateValues>();
  private run = 0;

  constructor(private set: SetState, private ms = 300) {}

  /** Forget every value (after the source's data is replaced). */
  reset(): void {
    this.values.clear();
    this.run++;
  }

  to(targets: Map<number, StateValues>, animate = true): void {
    const changes: { id: number; from: StateValues; to: StateValues }[] = [];
    for (const [id, to] of targets) {
      const from = this.values.get(id) ?? {};
      if (Object.keys(to).some((k) => (from[k] ?? 0) !== to[k])) changes.push({ id, from: { ...from }, to });
    }
    const run = ++this.run;
    const step = (t: number) => {
      for (const c of changes) {
        const v: StateValues = {};
        for (const k of Object.keys(c.to)) v[k] = (c.from[k] ?? 0) + (c.to[k]! - (c.from[k] ?? 0)) * t;
        this.values.set(c.id, { ...this.values.get(c.id), ...v });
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
