// What the map knows, and what it looks like in any year.
//
// The shapes never change: 860 historical districts and the edges between them go to the graphics card
// once, for all years. A year only says which state holds which district. From that follow the colour
// of every district, and for every edge whether it is a border between two states, the outer edge of
// one, or hidden inside one. The map shows these as feature-state values, faded from year to year.
// No browser APIs here, so the tests run it in Node.
import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry, LineString } from "geojson";
import { readRegions, sides, type Regions, type RegionsTopology } from "../../../scripts/lib/regions.mjs";
import type { AtlasFile, Border, Capital, Confidence, HistEvent, Overlord, State } from "./types.ts";

export const ALPHA: Record<Confidence, number> = { high: 0.62, medium: 0.5, low: 0.34 };

export type Box = [west: number, south: number, east: number, north: number];
export type StateValues = Record<string, number>;
export interface Dot extends Capital {
  id: number;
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
  /** the one source for the map. Ids: districts from 0, then edges, then capitals. */
  source: FeatureCollection<Geometry, { kind: "district" | "edge" | "capital"; zoom?: number }>;
  /** the years in which anything changes */
  cuts: number[];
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
  const districts = topo.objects.regions.geometries.map(shape);
  const edges = topo.arcs.map((_, k) => shape({ type: "LineString", arcs: [k] }) as LineString);
  const largest = new Array<number>(file.states.length).fill(0);
  for (const b of file.borders) largest[b.state] = Math.max(largest[b.state]!, b.km2);
  const zoomFor = (km2: number) => (km2 > 60_000 ? 0 : km2 > 15_000 ? 4.6 : 5.4);
  const dots = file.states.flatMap((s, state) => s.capitals.map((c) => ({ ...c, state, id: 0, zoom: zoomFor(largest[state]!) })));
  dots.forEach((d, i) => (d.id = D + E + i));
  const make = (kind: "district" | "edge" | "capital", id: number, geometry: Geometry, more = {}) => ({ type: "Feature" as const, id, properties: { kind, ...more }, geometry });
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
    boxes: districts.map(boxOf),
    left,
    right,
    dots,
    source: {
      type: "FeatureCollection",
      features: [
        ...districts.map((g, i) => make("district", i, g)),
        ...edges.map((g, k) => make("edge", D + k, g)),
        ...dots.map((d) => make("capital", d.id, { type: "Point", coordinates: d.coordinates }, { zoom: d.zoom })),
      ],
    },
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

/** What to fade every feature to, and the overlords' colours for the strips along vassals' edges
 * (`lc` and `rc`: on the edge's left and right side), which do not fade.
 *   districts  r, g, b, a: the colour (only a = 0 when no state holds it: it fades out as it was)
 *   edges      outer / inner = 1 when it is a state's outer edge / a border between two states;
 *              lv, lt (left) and rv, rt (right) = 1 when that side is a vassal / tributary
 *   capitals   o = 1 while the state has this capital */
export function targets(atlas: Atlas, frame: Frame, year: number): { values: Map<number, StateValues>; strips: Map<number, { lc?: string; rc?: string }> } {
  const values = new Map<number, StateValues>();
  const strips = new Map<number, { lc?: string; rc?: string }>();
  const { holder } = frame;
  const D = holder.length;
  const color = atlas.states.map((s) => rgb(s.color));
  holder.forEach((b, d) => {
    if (!b) return void values.set(d, { a: 0 });
    const [r, g, bl] = color[b.state]!;
    values.set(d, { r, g, b: bl, a: ALPHA[b.confidence] });
  });
  // the strip a state gets along its edges: its overlord's colour, if the map knows the overlord
  const strip = new Map<number, { relation: Overlord["relation"]; color: string } | null>();
  for (const { state } of frame.borders) {
    const o = overlordAt(atlas.states[state], year);
    const lord = o ? atlas.byId.get(o.overlord) : undefined;
    strip.set(state, o && lord !== undefined ? { relation: o.relation, color: atlas.states[lord]!.color } : null);
  }
  for (let k = 0; k < atlas.left.length; k++) {
    const l = holder[atlas.left[k]!] ?? null,
      r = holder[atlas.right[k]!] ?? null;
    const split = l?.state !== r?.state;
    const ls = split && l ? strip.get(l.state) : null,
      rs = split && r ? strip.get(r.state) : null;
    values.set(D + k, {
      outer: split && !(l && r) ? 1 : 0,
      inner: split && l && r ? 1 : 0,
      lv: ls?.relation === "vassal" ? 1 : 0,
      lt: ls?.relation === "tributary" ? 1 : 0,
      rv: rs?.relation === "vassal" ? 1 : 0,
      rt: rs?.relation === "tributary" ? 1 : 0,
    });
    if (ls || rs) strips.set(D + k, { ...(ls ? { lc: ls.color } : {}), ...(rs ? { rc: rs.color } : {}) });
  }
  for (const c of atlas.dots) values.set(c.id, { o: inForce(c, year) && frame.borders.some((b) => b.state === c.state) ? 1 : 0 });
  return { values, strips };
}

/** The edges around one state's land in a frame, as feature ids. */
export function edgesOf(atlas: Atlas, frame: Frame, state: number): number[] {
  const out: number[] = [];
  const own = (d: number) => frame.holder[d]?.state === state;
  for (let k = 0; k < atlas.left.length; k++) if (own(atlas.left[k]!) !== own(atlas.right[k]!)) out.push(frame.holder.length + k);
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
