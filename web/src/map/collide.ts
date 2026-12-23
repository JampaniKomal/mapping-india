// Label placement, kept free of MapLibre and the DOM so the tests can run it in Node.
// Bigger states place first. Capital dots are placed before any label, so a label that would cover
// a dot moves just above or below it (twice as far where the state has room, as between two dots); a
// label that still collides, or that would be far bigger than its state on screen, hides. A big state has a few spots for its name: the first one that is on
// screen and not under a panel gets it. If none is, the smallest nudge that frees one of them does.

/** left, top, right, bottom in px */
export type Box = [number, number, number, number];
const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];

export interface Placed {
  /** which of the label's spots it takes */
  spot: number;
  /** how far to the right of it (left when negative), in px */
  dx: number;
  /** how far below it (above when negative), in px */
  dy: number;
}

/** Small moves up to so far sideways and up or down, in px, the shortest first. */
function nudges(x: number, y: number): [number, number][] {
  const out: [number, number][] = [];
  for (let dx = -Math.floor(x / 8) * 8; dx <= x; dx += 8) for (let dy = -Math.floor(y / 4) * 4; dy <= y; dy += 4) out.push([dx, dy]);
  return out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
}

/** Pure placement, so it can be tested without a browser. Returns each label's place, or null if hidden.
 * `screen` is the map's box and `panels` what lies over it. */
export function place(
  labels: { spots: { x: number; y: number }[]; w: number; h: number; areaPx: number }[],
  dots: { x: number; y: number }[],
  screen: Box = [-Infinity, -Infinity, Infinity, Infinity],
  panels: Box[] = [],
  dotRadius = 5,
): (Placed | null)[] {
  const placed: Box[] = dots.map((d) => [d.x - dotRadius, d.y - dotRadius, d.x + dotRadius, d.y + dotRadius]);
  const order = labels.map((_, i) => i).sort((a, b) => labels[b]!.areaPx - labels[a]!.areaPx);
  const out: (Placed | null)[] = new Array(labels.length).fill(null);
  for (const i of order) {
    const L = labels[i]!;
    if (L.areaPx < L.w * L.h * 0.5) continue; // the label would be far bigger than its state
    const shift = L.h / 2 + dotRadius + 2;
    const big = L.areaPx > L.w * L.h * 8, roomy = L.areaPx > L.w * L.h * 2, side = Math.sqrt(L.areaPx);
    const shifts = big ? [0, -shift, shift, -2 * shift, 2 * shift] : [0, -shift, shift];
    const free = (box: Box) => !panels.some((p) => overlaps(box, p));
    const seen = (box: Box) => inside(box, screen) && free(box);
    const settle = (spot: number, dx: number, dy: number, allowed: (box: Box) => boolean): boolean => {
      const x = L.spots[spot]!.x + dx, y = L.spots[spot]!.y + dy;
      const box: Box = [x - L.w / 2 - 2, y - L.h / 2 - 1, x + L.w / 2 + 2, y + L.h / 2 + 1];
      if (!allowed(box) || placed.some((o) => overlaps(box, o))) return false;
      placed.push(box);
      out[i] = { spot, dx, dy };
      return true;
    };
    const spots = [...L.spots.keys()];
    // Fully on screen somewhere? Else a little beside or below one of its spots: up to a quarter of the
    // state's width if the state has room for two names, further if it is big. Else the first spot, even
    // off screen: it comes into view with a drag.
    spots.some((s) => shifts.some((dy) => settle(s, 0, dy, seen))) ||
      (roomy && nudges(...(big ? [L.w / 4, 4 * shift] : [side / 4, side / 4]) as [number, number]).some(([dx, dy]) => spots.some((s) => settle(s, dx, dy, seen)))) ||
      shifts.some((dy) => settle(0, 0, dy, free));
  }
  return out;
}
