// Where to hang a state's name: the middle of its land if there is room there, else the roomiest spot.
// "Room" is the distance to the nearest edge, with east-west shrunk, because a name is wider than tall.
const WIDE = 2.4;

function toEdge(x, y, rings) {
  let inside = false, best = Infinity;
  for (const r of rings) {
    for (let i = 1; i < r.length; i++) {
      const [ax, ay] = r[i - 1], [bx, by] = r[i];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len)) : 0;
      best = Math.min(best, (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2);
    }
  }
  return (inside ? 1 : -1) * Math.sqrt(best);
}
const ringArea = (r) => {
  let n = 0;
  for (let i = 1; i < r.length; i++) n += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1];
  return Math.abs(n / 2);
};
function centroid(r) {
  let a = 0, x = 0, y = 0;
  for (let i = 1; i < r.length; i++) {
    const c = r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1];
    a += c;
    x += (r[i - 1][0] + r[i][0]) * c;
    y += (r[i - 1][1] + r[i][1]) * c;
  }
  return [x / (3 * a), y / (3 * a)];
}

/** [lon, lat] for the label of a Polygon or MultiPolygon. */
export function labelPoint(geometry) {
  const polys = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const main = polys.reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a));
  const ys = main[0].map((p) => p[1]);
  const k = Math.cos((((Math.min(...ys) + Math.max(...ys)) / 2) * Math.PI) / 180) / WIDE;
  const rings = main.map((r) => r.map(([x, y]) => [x * k, y]));
  const xs = rings[0].map((p) => p[0]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // Search squares, the most promising first, splitting each in four until none can do much better
  // (the method of Mapbox's polylabel).
  const cell = (x, y, h) => {
    const d = toEdge(x, y, rings);
    return { x, y, h, d, max: d + h * Math.SQRT2 };
  };
  const size = Math.min(x1 - x0, y1 - y0) || 1e-6, h0 = size / 2, fine = size / 60;
  let todo = [];
  for (let x = x0; x < x1; x += size) for (let y = y0; y < y1; y += size) todo.push(cell(x + h0, y + h0, h0));
  const mid = cell(...centroid(rings[0]), 0);
  let best = mid;
  while (todo.length) {
    todo.sort((a, b) => a.max - b.max);
    const c = todo.pop();
    if (c.d > best.d) best = c;
    if (c.max - best.d <= fine) break;
    const h = c.h / 2;
    for (const [dx, dy] of [[-h, -h], [h, -h], [-h, h], [h, h]]) todo.push(cell(c.x + dx, c.y + dy, h));
  }
  const at = mid.d > 0.6 * best.d ? mid : best; // the middle keeps the name still from one border to the next
  return [Math.round((at.x / k) * 100) / 100, Math.round(at.y * 100) / 100];
}
