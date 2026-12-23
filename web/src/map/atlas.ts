// What the map knows, and what it looks like in any year.
//
// The shapes never change: some 900 historical districts and the edges between them go to the graphics
// card once, for all years (mesh.ts, paint.ts). A year only says which state holds which district. From
// that follow the colour of every district, and for every edge whether it is a border between two
// states, the outer edge of one, or hidden inside one. That is a year's look: one table of colours,
// faded from year to year (fade.ts).
// No browser APIs here, so the tests run it in Node.
import { feature } from "topojson-client";
import type { Feature, Geometry, LineString, MultiPolygon, Polygon, Position } from "geojson";
import { contains, readRegions, sides, type Regions, type RegionsTopology } from "../../../scripts/lib/regions.mjs";
import type { AtlasFile, Border, Capital, Confidence, HistEvent, Overlord, State } from "./types.ts";

export const ALPHA: Record<Confidence, number> = { high: 0.62, medium: 0.5, low: 0.34 };

export type Box = [west: number, south: number, east: number, north: number];
export interface Dot extends Capital {
  state: number;
  /** the zoom from which it shows: small states' capitals only when you come closer */
  zoom: number;
}
/** Who holds what in one year. */
export interface Frame {
  /** the borders in force, biggest first */
  borders: Border[];
  /** per district: the border it lies in, or null */
  holder: (Border | null)[];
}
export interface Atlas {
  regions: Regions;
  states: State[];
  borders: Border[];
  events: HistEvent[];
  /** the first and last year with a border */
  first: number;
  last: number;
  byId: Map<string, number>;
  /** each district's box, to fly to */
  boxes: Box[];
  /** the district on each side of every edge, -1 for none */
  left: Int32Array;
  right: Int32Array;
  dots: Dot[];
  /** every district's land, and every edge as a line */
  shapes: (Polygon | MultiPolygon)[];
  lines: Position[][];
  rows: Rows;
  /** the years in which anything changes */
  cuts: number[];
}

/** Where each kind of row starts in a look; the districts start at 0. After the look come the marks,
 * one per edge, which paint.ts adds: how strongly it is lit up, and whether it goes round the place
 * the reader clicked. */
export interface Rows {
  outline: number;
  left: number;
  right: number;
  capital: number;
  mark: number;
  end: number;
}

/** The box around any GeoJSON geometry's coordinates. */
export function boxOf(g: Geometry): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c: unknown): void => {
    if (typeof (c as number[])[0] === "number") {
      const [x, y] = c as [number, number];
      if (x < b[0]) b[0] = x;
      if (y < b[1]) b[1] = y;
      if (x > b[2]) b[2] = x;
      if (y > b[3]) b[3] = y;
    } else for (const d of c as unknown[]) walk(d);
  };
  if ("coordinates" in g) walk(g.coordinates);
  return b;
}

export function decode(topo: RegionsTopology, file: AtlasFile): Atlas {
  const regions = readRegions(topo);
  const { left, right } = sides(regions);
  const D = regions.districts.length;
  const E = topo.arcs.length;
  const shape = (g: object): Geometry => (feature(topo as never, g as never) as unknown as Feature).geometry;
  const shapes = topo.objects.regions.geometries.map((g) => shape(g) as Polygon | MultiPolygon);
  const largest = new Array<number>(file.states.length).fill(0);
  for (const b of file.borders) largest[b.state] = Math.max(largest[b.state]!, b.km2);
  const zoomFor = (km2: number) => (km2 > 60_000 ? 0 : km2 > 15_000 ? 4.6 : 5.4);
  const dots = file.states.flatMap((s, state) => s.capitals.map((c) => ({ ...c, state, zoom: zoomFor(largest[state]!) })));
  const cuts = new Set<number>();
  for (const x of [...file.borders, ...dots, ...file.states.flatMap((s) => s.overlords ?? [])]) cuts.add(x.from).add(x.to);
  return {
    regions,
    states: file.states,
    borders: file.borders,
    events: file.events,
    first: Math.min(...file.borders.map((b) => b.from)),
    last: Math.max(...file.borders.map((b) => b.to)) - 1,
    byId: new Map(file.states.map((s, i) => [s.id, i])),
    boxes: shapes.map(boxOf),
    left,
    right,
    dots,
    shapes,
    lines: topo.arcs.map((_, k) => (shape({ type: "LineString", arcs: [k] }) as LineString).coordinates),
    rows: { outline: D, left: D + E, right: D + 2 * E, capital: D + 3 * E, mark: D + 3 * E + dots.length, end: D + 4 * E + dots.length },
    cuts: [...cuts].sort((a, b) => a - b),
  };
}

const inForce = (x: { from: number; to: number }, year: number) => x.from <= year && year < x.to;

/** How many changes have happened by `year`: two years with the same number look the same. */
export function stage(atlas: Atlas, year: number): number {
  let lo = 0,
    hi = atlas.cuts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (atlas.cuts[mid]! <= year) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function frameAt(atlas: Atlas, year: number): Frame {
  const borders = atlas.borders.filter((b) => inForce(b, year)).sort((a, b) => b.km2 - a.km2);
  const holder: (Border | null)[] = new Array(atlas.regions.districts.length).fill(null);
  for (const b of borders) for (const d of b.districts) holder[d] = b;
  return { borders, holder };
}

/** The overlord period in force for a state, or null. */
export function overlordAt(state: Pick<State, "overlords"> | undefined, year: number): Overlord | null {
  return state?.overlords?.find((o) => inForce(o, year)) ?? null;
}

export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/** How solid an overlord's strip is. */
const STRIP = 230;

/** What the map looks like in a year: a table of rows of four numbers from 0 to 255 (atlas.rows).
 *   a district's   r, g, b, a: its state's colour, or a = 0 when no state holds it
 *   an edge's      outline: it is a state's outer edge; a border between two states; the strip on its
 *                  left is whole (a vassal's) and not dashed (a tributary's); the same on its right
 *                  left, right: r, g, b, a of the strip on that side: the overlord's colour, just
 *                  inside the border of a state that has one
 *   a capital's    0, 0, 0, a: a = 255 while the state has this capital */
export function lookAt(atlas: Atlas, frame: Frame, year: number): Float32Array {
  const { rows } = atlas;
  const look = new Float32Array(rows.mark * 4);
  const put = (row: number, r: number, g: number, b: number, a: number) => {
    look[row * 4] = r;
    look[row * 4 + 1] = g;
    look[row * 4 + 2] = b;
    look[row * 4 + 3] = a;
  };
  for (const border of frame.borders) {
    const [r, g, b] = rgb(atlas.states[border.state]!.color);
    for (const d of border.districts) put(d, r, g, b, ALPHA[border.confidence] * 255);
  }
  // the strip a state gets along its edges, if the map knows its overlord
  const strips = new Map<number, { r: number; g: number; b: number; whole: number }>();
  for (const { state } of frame.borders) {
    const o = overlordAt(atlas.states[state], year);
    const lord = o ? atlas.byId.get(o.overlord) : undefined;
    if (!o || lord === undefined) continue;
    const [r, g, b] = rgb(atlas.states[lord]!.color);
    strips.set(state, { r, g, b, whole: o.relation === "vassal" ? 255 : 0 });
  }
  const stateOf = (d: number) => frame.holder[d]?.state ?? -1;
  for (let k = 0; k < atlas.left.length; k++) {
    const l = stateOf(atlas.left[k]!),
      r = stateOf(atlas.right[k]!);
    if (l === r) continue; // inside one state, or outside all
    const ls = strips.get(l),
      rs = strips.get(r);
    const outer = l < 0 || r < 0;
    put(rows.outline + k, outer ? 255 : 0, outer ? 0 : 255, ls?.whole ?? 0, rs?.whole ?? 0);
    if (ls) put(rows.left + k, ls.r, ls.g, ls.b, STRIP);
    if (rs) put(rows.right + k, rs.r, rs.g, rs.b, STRIP);
  }
  const shown = new Set(frame.borders.map((b) => b.state));
  atlas.dots.forEach((c, i) => {
    if (inForce(c, year) && shown.has(c.state)) look[(rows.capital + i) * 4 + 3] = 255;
  });
  return look;
}

/** The district at a place, or null at sea and outside the map. */
export function districtUnder(atlas: Atlas, lng: number, lat: number): number | null {
  const i = atlas.boxes.findIndex(([w, s, e, n], d) => lng >= w && lng <= e && lat >= s && lat <= n && contains(atlas.shapes[d]!, [lng, lat]));
  return i < 0 ? null : i;
}

/** The edges around one state's land in a frame. */
export function edgesOf(atlas: Atlas, frame: Frame, state: number): number[] {
  const out: number[] = [];
  const own = (d: number) => frame.holder[d]?.state === state;
  for (let k = 0; k < atlas.left.length; k++) if (own(atlas.left[k]!) !== own(atlas.right[k]!)) out.push(k);
  return out;
}

/** The box around a border's land. */
export function boxOfBorder(atlas: Atlas, border: Border): Box {
  return border.districts.reduce<Box>(
    (b, d) => {
      const x = atlas.boxes[d]!;
      return [Math.min(b[0], x[0]), Math.min(b[1], x[1]), Math.max(b[2], x[2]), Math.max(b[3], x[3])];
    },
    [Infinity, Infinity, -Infinity, -Infinity],
  );
}

/** A state's land over some years, by the name it went by then. */
export interface Span {
  state: number;
  name: string;
  from: number;
  to: number;
}
/** Every state that held a district, in order of years. Neighbouring spans of one state are joined
 * while its name stays the same: a new dynasty starts a new one. */
export function historyOf(atlas: Atlas, district: number): Span[] {
  const out: Span[] = [];
  for (const b of atlas.borders.filter((x) => x.districts.includes(district)).sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    const name = b.name ?? atlas.states[b.state]!.name;
    if (last && last.state === b.state && last.name === name && last.to === b.from) last.to = b.to;
    else out.push({ state: b.state, name, from: b.from, to: b.to });
  }
  return out;
}
