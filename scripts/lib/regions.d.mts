// Types of regions.mjs, for the site's TypeScript.
import type { Geometry } from "geojson";

export interface District {
  /** its number: its place in the list, used everywhere else */
  i: number;
  id: string;
  name: string;
  /** the region it belongs to */
  group: string;
  km2: number;
  /** names of today, for the search (data/regions/names.json) */
  today?: string[];
  empty?: number;
  not?: Record<string, number>;
}
export interface Region {
  id: string;
  name: string;
  members: number[];
}
export interface RegionsTopology {
  type: "Topology";
  groups: Record<string, string>;
  transform?: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  objects: { regions: { type: "GeometryCollection"; geometries: object[] } };
}
export interface Regions {
  topo: RegionsTopology;
  districts: District[];
  index: Map<string, number>;
  groups: Map<string, Region>;
}
export function readRegions(topo: RegionsTopology): Regions;
/** The names in a list that come closest to a word, best first, three at most. */
export function near(word: string, all: string[]): string[];
export function expand(words: string, R: Regions): { set: number[]; problems: string[] };
export function compress(set: Iterable<number>, R: Regions): string;
export function km2Of(set: number[], R: Regions): number;
export function outline(set: number[], R: Regions): Geometry;
export function sides(R: Regions): { left: Int32Array; right: Int32Array };
export function contains(geometry: Geometry, point: [number, number]): boolean;
export function districtAt(point: [number, number], R: Regions, reach?: number): number;
