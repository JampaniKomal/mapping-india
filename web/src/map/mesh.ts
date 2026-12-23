// The shapes cut up for the graphics card: every district into triangles, and every edge into a flat
// ribbon that the card pulls as wide as a line has to be (paint.ts). Made once, at the start.
// No browser APIs here, so the tests run it in Node.
import earcut from "earcut";
import type { MultiPolygon, Polygon, Position } from "geojson";

export interface Mesh {
  /** the numbers of every corner, one corner after the other */
  corners: Float32Array;
  /** three corners a triangle, by number */
  triangles: Uint32Array;
}

/** A place on MapLibre's flat world (Mercator), 0 to 1 from its north-west corner. */
export const flat = ([lng, lat]: Position): [number, number] => [
  (lng! + 180) / 360,
  0.5 - Math.log(Math.tan(Math.PI / 4 + (lat! * Math.PI) / 360)) / (2 * Math.PI),
];

/** Every district as triangles. A corner is x, y and the district's number. */
export function landMesh(shapes: (Polygon | MultiPolygon)[]): Mesh {
  const corners: number[] = [],
    triangles: number[] = [];
  shapes.forEach((shape, district) => {
    for (const rings of shape.type === "Polygon" ? [shape.coordinates] : shape.coordinates) {
      const at: number[] = [],
        holes: number[] = [],
        first = corners.length / 3;
      rings.forEach((ring, i) => {
        if (i) holes.push(at.length / 2);
        for (const p of ring.slice(0, -1)) at.push(...flat(p)); // the last point is the first again
      });
      for (const n of earcut(at, holes)) triangles.push(first + n);
      for (let i = 0; i < at.length; i += 2) corners.push(at[i]!, at[i + 1]!, district);
    }
  });
  return { corners: new Float32Array(corners), triangles: new Uint32Array(triangles) };
}

const EDGE_CORNER = 9; // numbers in a corner of an edge
/** A sharp bend reaches out this many times half the line's width, and no further. */
const REACH = 2;

/** Every edge as a ribbon: two corners at each of its points, one on its left (1) and one on its
 * right (-1). A corner is
 *   x, y    the point
 *   ox, oy  the way out to the left there, y down: times half the width it gives the line's side,
 *           longer in a bend so that the line keeps its width
 *   ex, ey  the way on past the end, at the edge's two ends only: it closes the small gaps where
 *           edges meet
 *   side, how far along the edge (in the world's width), the edge's number */
export function edgeMesh(lines: Position[][]): Mesh {
  const corners: number[] = [],
    triangles: number[] = [];
  lines.forEach((line, edge) => {
    const at = line.map(flat),
      last = at.length - 1;
    const closed = at[0]![0] === at[last]![0] && at[0]![1] === at[last]![1];
    const ways = at.slice(1).map(([x, y], i) => {
      const dx = x - at[i]![0],
        dy = y - at[i]![1],
        long = Math.hypot(dx, dy);
      return { x: dx / (long || 1), y: dy / (long || 1), long };
    });
    const first = corners.length / EDGE_CORNER;
    let along = 0;
    at.forEach(([x, y], i) => {
      const before = ways[i - 1] ?? ways[closed ? last - 1 : 0]!,
        after = ways[i] ?? ways[closed ? 0 : last - 1]!;
      // the sum of the two ways' left sides points along the bend's middle
      let ox = before.y + after.y,
        oy = -before.x - after.x;
      const long = Math.hypot(ox, oy);
      if (long < 0.01) [ox, oy] = [after.y, -after.x]; // straight back
      else {
        const grow = Math.min(2 / long, REACH) / long;
        ox *= grow;
        oy *= grow;
      }
      const end = closed ? 0 : i === 0 ? -1 : i === last ? 1 : 0;
      for (const side of [1, -1]) corners.push(x, y, ox, oy, end * after.x, end * after.y, side, along, edge);
      along += ways[i]?.long ?? 0;
      if (i < last) {
        const n = first + 2 * i;
        triangles.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    });
  });
  return { corners: new Float32Array(corners), triangles: new Uint32Array(triangles) };
}

/** Places as single points, without triangles. A corner is x, y, the zoom it shows from, its number. */
export function dotMesh(dots: { coordinates: Position; zoom: number }[]): Mesh {
  return { corners: new Float32Array(dots.flatMap((d, i) => [...flat(d.coordinates), d.zoom, i])), triangles: new Uint32Array() };
}
