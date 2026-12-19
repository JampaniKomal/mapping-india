// Label placement, kept free of MapLibre and the DOM so the tests can run it in Node.
// Bigger states place first. Capital dots are placed before any label, so a label that would cover
// a dot moves just above or below it; a label that still collides, or that would be far bigger
// than its state on screen, hides.

type Box = [number, number, number, number];
const overlaps = (a: Box, b: Box) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** Pure placement, so it can be tested without a browser. Returns each label's offset, or null if hidden. */
export function place(
  labels: { x: number; y: number; w: number; h: number; areaPx: number }[],
  dots: { x: number; y: number }[],
  dotRadius = 5,
): (number | null)[] {
  const placed: Box[] = dots.map((d) => [d.x - dotRadius, d.y - dotRadius, d.x + dotRadius, d.y + dotRadius]);
  const order = labels.map((_, i) => i).sort((a, b) => labels[b]!.areaPx - labels[a]!.areaPx);
  const out: (number | null)[] = new Array(labels.length).fill(null);
  for (const i of order) {
    const L = labels[i]!;
    if (L.areaPx < L.w * L.h * 0.5) continue; // the label would be far bigger than its state
    const shift = L.h / 2 + dotRadius + 2;
    for (const dy of [0, -shift, shift]) {
      const box: Box = [L.x - L.w / 2 - 2, L.y + dy - L.h / 2 - 1, L.x + L.w / 2 + 2, L.y + dy + L.h / 2 + 1];
      if (placed.some((o) => overlaps(box, o))) continue;
      placed.push(box);
      out[i] = dy;
      break;
    }
  }
  return out;
}
