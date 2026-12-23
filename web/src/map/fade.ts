// Fades the look of the map (atlas.ts) from what is on screen to a new one over `ms`, a step a frame.
// A new look takes over from the in-between colours, so scrubbing never jumps.

export class Fader {
  /** the look on screen, changed in place */
  readonly now: Float32Array;
  private plain: [first: number, end: number];
  private draw: () => void;
  private ms: number;
  private run = 0;

  /** `plain` names the rows that are four separate numbers, not a colour (from first to before end). */
  constructor(now: Float32Array, plain: [first: number, end: number], draw: () => void, ms = 300) {
    this.now = now;
    this.plain = plain;
    this.draw = draw;
    this.ms = ms;
  }

  to(look: Float32Array, animate = true): void {
    const { now } = this;
    let same = 0;
    while (same < now.length && now[same] === look[same]) same++;
    const run = ++this.run;
    if (same === now.length) return;
    const from = now.slice(),
      to = look.slice();
    const [first, end] = this.plain;
    for (let i = 0; i < to.length; i += 4) {
      const a = from[i + 3]!,
        b = to[i + 3]!;
      if (!a === !b || (i >= first * 4 && i < end * 4)) continue;
      // a colour that appears from nothing starts as itself, and one that goes leaves as itself:
      // never through black
      const [bare, full] = a ? [to, from] : [from, to];
      for (let k = i; k < i + 3; k++) bare[k] = full[k]!;
    }
    const step = (t: number) => {
      for (let i = 0; i < now.length; i++) now[i] = from[i]! + (to[i]! - from[i]!) * t;
      this.draw();
    };
    if (!animate || typeof requestAnimationFrame === "undefined") return step(1);
    const start = performance.now();
    const tick = (at: number) => {
      if (run !== this.run) return; // a newer look took over
      const t = Math.min(1, Math.max(0, (at - start) / this.ms));
      step(t);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
