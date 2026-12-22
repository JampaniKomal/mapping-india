// Label placement, kept free of MapLibre and the DOM so the tests can run it in Node.
// Bigger states place first. Capital dots are placed before any label, so a label that would cover
// a dot moves just above or below it (twice as far where the state has room, as between two dots); a
// label that still collides, or that would be far bigger than its state on screen, hides. A big state has a few spots for its name: the first one that is on
// screen and not under a panel gets it.

/** left, top, right, bottom in px */
export type Box = [number, number, number, number];
const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const inside = (a: Box, b: Box) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];

export interface Placed {
  /** which of the label's spots it takes */
  spot: number;
  /** how far below it (above when negative), in px */
  dy: number;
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
    const shifts = L.areaPx > L.w * L.h * 8 ? [0, -shift, shift, -2 * shift, 2 * shift] : [0, -shift, shift];
    const boxAt = (spot: number, dy: number): Box => {
      const { x, y } = L.spots[spot]!;
      return [x - L.w / 2 - 2, y + dy - L.h / 2 - 1, x + L.w / 2 + 2, y + dy + L.h / 2 + 1];
    };
    const settle = (spots: number[], allowed: (box: Box) => boolean): boolean => {
      for (const spot of spots)
        for (const dy of shifts) {
          const box = boxAt(spot, dy);
          if (!allowed(box) || placed.some((o) => overlaps(box, o))) continue;
          placed.push(box);
          out[i] = { spot, dy };
          return true;
        }
      return false;
    };
    const free = (box: Box) => !panels.some((p) => overlaps(box, p));
    // Fully on screen somewhere? Else the first spot, even off screen: it comes into view with a drag.
    settle([...L.spots.keys()], (box) => inside(box, screen) && free(box)) || settle([0], free);
  }
  return out;
}
