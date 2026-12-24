// The shared map of historical districts (docs/REGIONS.md), as the checks, the build, the tests and the
// site use it. No Node imports, so it runs in the browser too.
//
// A border is a list of words: districts and whole regions, with a minus in front of a district to leave
// it out. "malwa nimar -mandu" is every district of Malwa and of Nimar, except Mandu.
import { feature, mergeArcs } from "topojson-client";

/** Index data/regions/regions.topo.json: districts in order, and the regions (groups) they belong to. */
export function readRegions(topo) {
  const districts = topo.objects.regions.geometries.map((g, i) => ({ i, id: g.id, ...g.properties }));
  const index = new Map(districts.map((d) => [d.id, d.i]));
  const groups = new Map(Object.entries(topo.groups).map(([id, name]) => [id, { id, name, members: [] }]));
  for (const d of districts) groups.get(d.group).members.push(d.i);
  return { topo, districts, index, groups };
}

// How many letters to change, add or drop to turn a into b (for "did you mean").
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
/** The names in a list that come closest to a word, best first, three at most. */
export function near(word, all) {
  const by = all.map((id) => [id.includes(word) || word.includes(id) ? 1 : distance(word, id), id]).sort((a, b) => a[0] - b[0]);
  return by.filter(([d]) => d <= Math.max(2, word.length / 3)).slice(0, 3).map(([, id]) => id);
}

/** The districts a list of words names, in order, and what is wrong with the words (as text). */
export function expand(words, R) {
  const problems = [];
  const list = typeof words === "string" ? words.split(/\s+/).filter(Boolean) : [];
  if (!list.length) return { set: [], problems: ["no districts"] };
  const add = new Set(), drop = [], seen = new Set();
  for (const w of list) {
    if (seen.has(w)) problems.push(`"${w}" is there twice`);
    seen.add(w);
    const minus = w.startsWith("-");
    const id = minus ? w.slice(1) : w;
    if (R.index.has(id)) {
      if (minus) drop.push(id);
      else add.add(R.index.get(id));
    } else if (R.groups.has(id)) {
      if (minus) problems.push(`"${w}": leave out districts, not a whole region`);
      else for (const i of R.groups.get(id).members) add.add(i);
    } else {
      const like = near(id, [...R.groups.keys(), ...R.index.keys()]);
      problems.push(`there is no district or region "${id}"${like.length ? ` (did you mean ${like.join(", ")}?)` : ""}`);
    }
  }
  for (const id of drop) if (!add.delete(R.index.get(id))) problems.push(`"-${id}" takes away a district that is not in the list`);
  if (!add.size && !problems.length) problems.push("no districts");
  return { set: [...add].sort((a, b) => a - b), problems };
}

/** The shortest list of words for a set of districts: whole regions by name, or with a few taken out. */
export function compress(set, R) {
  const has = new Set(set);
  const words = [];
  for (const g of R.groups.values()) {
    const inside = g.members.filter((i) => has.has(i));
    if (!inside.length) continue;
    const missing = g.members.filter((i) => !has.has(i));
    if (1 + missing.length < inside.length || !missing.length) words.push(g.id, ...missing.map((i) => `-${R.districts[i].id}`));
    else words.push(...inside.map((i) => R.districts[i].id));
  }
  return words.join(" ");
}

export const km2Of = (set, R) => set.reduce((n, i) => n + R.districts[i].km2, 0);

/** The outline of a set of districts as one GeoJSON geometry; borders between them disappear. */
export function outline(set, R) {
  const geoms = R.topo.objects.regions.geometries;
  return feature(R.topo, mergeArcs(R.topo, set.map((i) => geoms[i]))).geometry;
}

const area2 = (ring) => {
  let n = 0;
  for (let i = 1; i < ring.length; i++) n += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  return n;
};

/** The two sides of every edge: the district on its left and on its right (-1 = none: the sea, or land
 * outside the map of districts), going along the edge's points. */
export function sides(R) {
  const left = new Int32Array(R.topo.arcs.length).fill(-1), right = left.slice();
  R.topo.objects.regions.geometries.forEach((g, i) => {
    const polys = g.type === "Polygon" ? [g.arcs] : g.arcs;
    for (const poly of polys) {
      const rings = feature(R.topo, { type: "Polygon", arcs: poly }).geometry.coordinates;
      poly.forEach((ring, k) => {
        const landLeft = area2(rings[k]) > 0 === (k === 0); // the land is on the left of an outer ring drawn anticlockwise
        for (const a of ring) (a >= 0 === landLeft ? left : right)[a >= 0 ? a : ~a] = i;
      });
    }
  });
  return { left, right };
}

function inRing([x, y], ring) {
  let hit = false;
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1] = ring[i - 1], [x2, y2] = ring[i];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) hit = !hit;
  }
  return hit;
}
/** Is a point inside a Polygon or MultiPolygon? */
export function contains(geometry, point) {
  const polys = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return polys.some((rings) => rings.reduce((hit, r) => hit !== inRing(point, r), false));
}

/** Which district a place lies in: its number, or -1. A port can fall just off the simplified coast, so a
 * point at sea counts as in the nearest district within `reach` degrees (0.12 is about 12 km). */
export function districtAt(point, R, reach = 0.12) {
  R.shapes ??= R.topo.objects.regions.geometries.map((g) => {
    const geometry = feature(R.topo, g).geometry;
    const pts = geometry.coordinates.flat(geometry.type === "Polygon" ? 1 : 2);
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { geometry, pts, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
  const [x, y] = point;
  const near = (b, d) => x >= b[0] - d && x <= b[2] + d && y >= b[1] - d && y <= b[3] + d;
  const hit = R.shapes.findIndex((s) => near(s.box, 0) && contains(s.geometry, point));
  if (hit >= 0) return hit;
  let best = -1, far = reach;
  R.shapes.forEach((s, i) => {
    if (!near(s.box, reach)) return;
    for (const [px, py] of s.pts) {
      const d = Math.hypot(px - x, py - y);
      if (d < far) [best, far] = [i, d];
    }
  });
  return best;
}
