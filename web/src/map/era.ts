// Turns one era file into a single GeoJSON source for MapLibre, plus what is visible in each year.
//
// The whole era goes to the GPU once (spike 1). Every feature has its own numeric id, and a year
// change only flips feature-state values:
//   shapes    one feature per distinct cleaned shape (the build gives the same id to the same shape
//             in every slice it appears in); state `o` = 1 while it is shown
//   arcs      one line feature per border arc; state `outer` / `inner` = 1 in the slices where the
//             arc is an outer edge / a border between two states
//   capitals  one point per capital; state `o` = 1 during the capital's own years
// No browser APIs here, so the tests run it in Node.
import { collection, single } from "./topo.ts";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { CapitalProps, EraFile, Overlord, Polity, ShapeProps, Territory } from "./types.ts";

export const ALPHA: Record<string, number> = { high: 0.62, medium: 0.5, low: 0.34 };

export type FeatureKind = "area" | "arc" | "capital";
export interface Shape {
  id: number;
  polity: string;
  territory: Territory;
  /** km² after cleanup */
  area: number;
  /** [lon, lat] to hang the label on */
  label: [number, number];
  /** [west, south, east, north], to fly to */
  bbox: [number, number, number, number];
}
export interface Capital extends CapitalProps {
  id: number;
  coordinates: [number, number];
}
export interface Era {
  id: string;
  from: number;
  to: number;
  slices: { from: number; to: number }[];
  /** The one source for MapLibre: shapes, arcs and capitals, each with a unique numeric id. */
  source: FeatureCollection<Geometry, FeatureProps>;
  /** shapes[i]: the shapes shown in slice i */
  shapes: Shape[][];
  /** arcKinds.get(featureId)[i]: 0 hidden, 1 outer edge, 2 border between two states, in slice i */
  arcKinds: Map<number, Int8Array>;
  capitals: Capital[];
  /** overlord periods and known polity ids, so targets() can toggle the D7 strip per year */
  overlords: Map<string, Overlord[]>;
  polityIds: Set<string>;
}

export interface FeatureProps {
  kind: FeatureKind;
  /** areas: fill colour with the confidence's alpha, and the state's id (for clicks) */
  fill?: string;
  polity?: string;
}

/** The bounding box of any GeoJSON geometry's coordinates. */
export function bboxOf(g: Geometry): [number, number, number, number] {
  const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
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

export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

export function decodeEra(file: EraFile, polities: Map<string, Polity>): Era {
  const features: Feature<Geometry, FeatureProps>[] = [];
  const boxes = new Map<number, [number, number, number, number]>();
  const seen = new Set<number>();
  let maxId = -1;
  const shapes = file.slices.map((s) => {
    const obj = file.objects[s.object];
    if (!obj) throw new Error(`${file.era}: slice object ${s.object} is missing`);
    const fc = collection<ShapeProps>(file, obj);
    return fc.features.map((f) => {
      const id = Number(f.id);
      const { t, a, l } = f.properties;
      const territory = file.territories[t];
      if (!territory) throw new Error(`${file.era}: shape ${id} names territory ${t}, which is not in the file`);
      maxId = Math.max(maxId, id);
      if (!seen.has(id)) {
        seen.add(id);
        const color = polities.get(territory.polity)?.color ?? "#888888";
        features.push({ type: "Feature", id, properties: { kind: "area", fill: hexA(color, ALPHA[territory.confidence] ?? 0.5), polity: territory.polity }, geometry: f.geometry });
        boxes.set(id, bboxOf(f.geometry));
      }
      return { id, polity: territory.polity, territory, area: a, label: l, bbox: boxes.get(id)! };
    });
  });

  const capitals: Capital[] = [];
  const capObj = file.objects.capitals;
  if (capObj) {
    for (const f of collection<CapitalProps>(file, capObj).features) {
      const id = Number(f.id);
      maxId = Math.max(maxId, id);
      const coordinates = (f.geometry as unknown as { coordinates: [number, number] }).coordinates;
      capitals.push({ id, ...f.properties, coordinates });
      features.push({ type: "Feature", id, properties: { kind: "capital" }, geometry: f.geometry });
    }
  }

  // Arc ids follow on after every id the build gave out.
  const arcBase = maxId + 1;
  const arcKinds = new Map<number, Int8Array>();
  file.slices.forEach((s, i) => {
    for (const [list, kind] of [[s.outer, 1], [s.inner, 2]] as const) {
      for (const k of list) {
        const id = arcBase + k;
        let kinds = arcKinds.get(id);
        if (!kinds) {
          kinds = new Int8Array(file.slices.length);
          arcKinds.set(id, kinds);
          const line = single(file, { type: "LineString", arcs: [k] });
          features.push({ type: "Feature", id, properties: { kind: "arc" }, geometry: line.geometry });
        }
        kinds[i] = kind;
      }
    }
  });

  return {
    id: file.era,
    from: file.from,
    to: file.to,
    slices: file.slices.map(({ from, to }) => ({ from, to })),
    source: { type: "FeatureCollection", features },
    shapes,
    arcKinds,
    capitals,
    overlords: new Map([...polities].filter(([, p]) => p.overlords?.length).map(([id, p]) => [id, p.overlords!])),
    polityIds: new Set(polities.keys()),
  };
}

/** The overlord period in force for a state in `year` (from <= year < to), or null. */
export function overlordAt(polity: Pick<Polity, "overlords"> | undefined, year: number): Overlord | null {
  return polity?.overlords?.find((o) => o.from <= year && year < o.to) ?? null;
}

/** The slice that holds `year` (slices cover the era's window without gaps). */
export function sliceAt(era: Era, year: number): number {
  const s = era.slices;
  let lo = 0, hi = s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid]!.from <= year) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export type StateValues = Record<string, number>;

/** Every feature's state values for one year: what to fade to. */
export function targets(era: Era, year: number): Map<number, StateValues> {
  const i = sliceAt(era, year);
  const out = new Map<number, StateValues>();
  for (const slice of era.shapes) for (const s of slice) out.set(s.id, { o: 0 });
  for (const s of era.shapes[i] ?? []) {
    const o = overlordAt({ overlords: era.overlords.get(s.polity) }, year);
    const known = o && era.polityIds.has(o.overlord);
    out.set(s.id, { o: 1, ov: known && o.relation === "vassal" ? 1 : 0, ot: known && o.relation === "tributary" ? 1 : 0 });
  }
  for (const [id, kinds] of era.arcKinds) out.set(id, { outer: kinds[i] === 1 ? 1 : 0, inner: kinds[i] === 2 ? 1 : 0 });
  for (const c of era.capitals) out.set(c.id, { o: c.from <= year && year < c.to ? 1 : 0 });
  return out;
}

/** Find the era for a year in the index; undefined if no era file covers it. */
export function eraFor<T extends { from: number; to: number }>(eras: T[], year: number): T | undefined {
  return eras.find((e) => e.from <= year && year < e.to);
}
