// The files `npm run build` writes into site/data/atlas/ (scripts/build.mjs).

export type Confidence = "low" | "medium" | "high";
export type Precision = "exact" | "circa" | "decade" | "century";

/** A dated period in which a state was a vassal or tributary of another. */
export interface Overlord {
  overlord: string;
  relation: "vassal" | "tributary";
  from: number;
  to: number;
}
export interface Capital {
  name: string;
  coordinates: [number, number];
  from: number;
  to: number;
}
export interface HistEvent {
  year: number;
  /** the year is only about right */
  date_precision?: "circa";
  text: string;
  polities?: string[];
}
/** A citation, by the key borders use. */
export interface Source {
  citation: string;
  url?: string | null;
  /** where each volume can be read, by its number */
  volumes?: Record<string, string>;
}

export interface State {
  id: string;
  name: string;
  short_name: string;
  color: string;
  /** its first and last year on the map: from <= year < to, like every pair of years here */
  from: number;
  to: number;
  capitals: Capital[];
  overlords?: Overlord[];
}
/** A state's land over a span of years. */
export interface Border {
  /** the state's place in `states` */
  state: number;
  from: number;
  to: number;
  /** a display name for these years, e.g. a new dynasty */
  name?: string;
  /** the map label for these years, where the state's own would be out of its time ("Amber" for Jaipur) */
  short_name?: string;
  confidence: Confidence;
  km2: number;
  /** [lon, lat] to hang the label on */
  at: [number, number];
  /** a big state's other places for its label, for when the first is off screen or under a panel */
  also?: [number, number][];
  /** the districts it is made of, by number (scripts/lib/regions.mjs) */
  districts: number[];
}
/** borders.json */
export interface AtlasFile {
  generated: string;
  /** the same mark as in regions.topo.json: the two belong together */
  fit?: string;
  states: State[];
  borders: Border[];
  events: HistEvent[];
}

/** The text about a state and a border, in notes.json: loaded after the map has drawn. */
export interface StateNotes {
  wikipedia?: string;
  wikidata?: string;
  summary?: string;
  /** the data file it comes from, repo-relative */
  file: string;
  /** one per entry of the state's `overlords` */
  overlords?: { note?: string; sources?: string[] }[];
}
export interface BorderNotes {
  note?: string;
  method?: string;
  sources?: string[];
  status: "draft" | "reviewed";
  /** one word, or one per end: { from: "exact", to: "circa" } */
  date_precision?: Precision | { from?: Precision; to?: Precision };
  begin_change?: string;
  end_change?: string;
}
/** notes.json: `states` and `borders` are in the same order as in borders.json */
export interface Notes {
  /** when the build ran: the same as in borders.json */
  generated?: string;
  states: StateNotes[];
  borders: BorderNotes[];
  sources: Record<string, Source>;
}
