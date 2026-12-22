// Where to hang a state's name: the middle of its land if there is room there, else the roomiest spot.
// "Room" is the distance to the nearest edge, with east-west shrunk, because a name is wider than tall.
const WIDE = 2.4;

/** How far a place is from the nearest edge; below 0 outside. */
function toEdge(x, y, rings) {
  let inside = false, best = Infinity;
  for (const r of rings) {
    let ax = r[0][0], ay = r[0][1];
    for (let i = 1; i < r.length; i++) {
      const bx = r[i][0], by = r[i][1], dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      if (ay > y !== by > y && x < (dx * (y - ay)) / dy + ax) inside = !inside;
      let t = len ? ((x - ax) * dx + (y - ay) * dy) / len : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey;
      if (d < best) best = d;
      ax = bx;
      ay = by;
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
  return a ? [x / (3 * a), y / (3 * a)] : r[0]; // a ring without area has no middle: take a corner
}

const polygonsOf = (geometry) => (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates);

/** Rings on a flat plane, in degrees north to south and with east-west shrunk (see WIDE), their box and its short side. */
function flat(rings) {
  const lat = rings.flatMap((r) => r.map((p) => p[1])), y0 = lat.reduce((a, b) => Math.min(a, b)), y1 = lat.reduce((a, b) => Math.max(a, b));
  const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180) / WIDE;
  const lon = rings.flatMap((r) => r.map((p) => p[0] * k)), x0 = lon.reduce((a, b) => Math.min(a, b)), x1 = lon.reduce((a, b) => Math.max(a, b));
  const size = Math.min(x1 - x0, y1 - y0) || 1e-6;
  // a coastline's small bends say nothing about room: keep only points a little apart
  const apart = size / 90;
  const thin = rings.map((r) => {
    let last = [r[0][0] * k, r[0][1]];
    return r.map(([x, y]) => [x * k, y]).filter((p, i) => i === 0 || i === r.length - 1 || (Math.hypot(p[0] - last[0], p[1] - last[1]) > apart && ((last = p), true)));
  });
  return { k, rings: thin, box: [x0, y0, x1, y1], size };
}

/** The place with the most room: search squares, the most promising first, splitting each in four until
 * none can do much better (the method of Mapbox's polylabel). `room` may not change faster than the
 * distance does. `best` is a first guess. */
function roomiest(room, [x0, y0, x1, y1], size, fine, best = { d: -Infinity }) {
  const cell = (x, y, h) => {
    const d = room(x, y);
    return { x, y, d, h, max: d + h * Math.SQRT2 };
  };
  const todo = [];
  for (let x = x0; x < x1; x += size) for (let y = y0; y < y1; y += size) todo.push(cell(x + size / 2, y + size / 2, size / 2));
  while (todo.length) {
    let top = 0;
    for (let i = 1; i < todo.length; i++) if (todo[i].max > todo[top].max) top = i;
    const [c] = todo.splice(top, 1);
    if (c.d > best.d) best = c;
    if (c.max - best.d <= fine) break;
    const h = c.h / 2;
    for (const [dx, dy] of [[-h, -h], [h, -h], [-h, h], [h, h]]) todo.push(cell(c.x + dx, c.y + dy, h));
  }
  return best;
}
const round = (x, y, k, n) => [Math.round((x / k) * n) / n, Math.round(y * n) / n];

/** [lon, lat] for the label of a Polygon or MultiPolygon. `before` is where the name hung on the state's
 * border before this one: it stays there while there is still enough room. */
export function labelPoint(geometry, before) {
  const { k, rings, box, size } = flat(polygonsOf(geometry).reduce((a, b) => (ringArea(b[0]) > ringArea(a[0]) ? b : a))); // the mainland
  const room = (x, y) => toEdge(x, y, rings);
  const [cx, cy] = centroid(rings[0]), mid = { x: cx, y: cy, d: room(cx, cy) };
  const best = roomiest(room, box, size, size / 30, mid);
  if (before && room(before[0] * k, before[1]) > 0.7 * best.d) return before;
  const at = mid.d > 0.6 * best.d ? mid : best;
  return round(at.x, at.y, k, 100);
}

/** Spare places for a big state's name, for when the first (`at`) is off screen, under a panel or taken:
 * up to seven, the roomiest first, on any big part of its land. Each has room for a name when the whole
 * map is on screen, or at least a third of the first place's room, and is some way from the others. */
export function sparePoints(geometry, at) {
  const polygons = polygonsOf(geometry), biggest = Math.max(...polygons.map((p) => ringArea(p[0])));
  const { k, rings, box } = flat(polygons.filter((p) => ringArea(p[0]) > biggest / 5).flat());
  const [x0, y0, x1, y1] = box, need = Math.min(toEdge(at[0] * k, at[1], rings) / 3, 0.7);
  // a grid of some 900 places over the box, each with its room and (halved) its distance to the nearest place taken
  const step = Math.sqrt(((x1 - x0) * (y1 - y0)) / 900), places = [];
  for (let x = x0 + step / 2; x < x1; x += step)
    for (let y = y0 + step / 2; y < y1; y += step) {
      const room = toEdge(x, y, rings);
      if (room >= need) places.push({ x, y, room, near: Infinity });
    }
  const out = [];
  for (let [x, y] = [at[0] * k, at[1]]; out.length < 7; ) {
    let best = null;
    for (const p of places) {
      p.near = Math.min(p.near, Math.hypot(p.x - x, p.y - y) / 2);
      p.free = Math.min(p.near, p.room);
      if (p.free >= need && !(best && best.free >= p.free)) best = p;
    }
    if (!best) break;
    ({ x, y } = best);
    out.push(round(x, y, k, 10)); // a tenth of a degree is fine for a spare
  }
  return out;
}
