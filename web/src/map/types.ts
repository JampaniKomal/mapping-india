// The files `npm run build` writes into site/data/eras/ (see scripts/lib/eras.mjs for the details).

// --- TopoJSON, only as much as we use (no type package is installed for it) ---
export interface TopoGeometry<P = Record<string, unknown>> {
  type: "Polygon" | "MultiPolygon" | "Point" | "LineString" | "MultiLineString" | "MultiPoint" | null;
  id?: number;
  properties?: P;
  arcs?: unknown;
  coordinates?: number[];
}
export interface GeometryCollection<P = Record<string, unknown>> {
  type: "GeometryCollection";
  geometries: TopoGeometry<P>[];
}
export interface Topology {
  type: "Topology";
  bbox?: number[];
  transform?: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  objects: Record<string, GeometryCollection>;
}

export type Confidence = "low" | "medium" | "high";

/** index.json: which eras have a file, in order. */
export interface EraIndex {
  generated: string;
  gap_km: number;
  eras: {
    id: string;
    from: number;
    to: number;
    file: string;
    slices: number;
  }[];
}

/** One border snapshot, without its geometry. */
export interface Territory {
  polity: string;
  from: number;
  to: number;
  confidence: Confidence;
  status: "draft" | "reviewed";
  name?: string;
  note?: string;
  method?: string;
  sources?: string[];
  /** one word, or one per end: { from: "exact", to: "circa" } */
  date_precision?: string | { from?: string; to?: string };
  begin_change?: string;
  end_change?: string;
}

export interface SliceInfo {
  from: number;
  to: number;
  /** Name of the slice's GeometryCollection in `objects`. */
  object: string;
  /** Arcs drawn as borders between two states, and as outer edges, in this slice. */
  inner: number[];
  outer: number[];
}

/** Properties of a state's shape in a slice: territory index, area (km²), label point. */
export interface ShapeProps {
  t: number;
  a: number;
  l: [number, number];
}

export interface CapitalProps {
  polity: string;
  name: string;
  from: number;
  to: number;
}

/** <era>.topo.json */
export interface EraFile extends Topology {
  era: string;
  from: number;
  to: number;
  slices: SliceInfo[];
  territories: Territory[];
}

/** A dated period in which a state was a vassal or tributary of another (PLAN D7). */
export interface Overlord {
  overlord: string;
  relation: "vassal" | "tributary";
  from: number;
  to: number;
  note?: string;
  sources?: string[];
}

/** polities.json: one entry per state, without its borders. */
export interface Polity {
  id: string;
  name: string;
  short_name: string;
  color: string;
  wikipedia?: string;
  wikidata?: string;
  summary?: string;
  /** dated vassal/tributary periods (from <= year < to) */
  overlords?: Overlord[];
  /** the data files this state comes from, repo-relative (one per era folder while in staging) */
  files?: string[];
  /** its first and last year on the map ([from, to)) */
  from?: number;
  to?: number;
}

/** sources.json: a citation, by the key territories use. */
export interface Source {
  citation: string;
  url?: string | null;
}

export interface HistEvent {
  year: number;
  text: string;
  polities?: string[];
}
