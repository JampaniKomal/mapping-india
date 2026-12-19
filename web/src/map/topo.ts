// Typed wrappers for topojson-client's feature(): a collection, or one geometry (an arc as a line).
import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry, GeoJsonProperties } from "geojson";
import type { GeometryCollection, TopoGeometry, Topology } from "./types.ts";

export function collection<P extends GeoJsonProperties>(topo: Topology, object: GeometryCollection): FeatureCollection<Geometry, P> {
  return feature(topo, object) as FeatureCollection<Geometry, P>;
}
export function single(topo: Topology, object: TopoGeometry): Feature<Geometry, null> {
  return feature(topo, object) as Feature<Geometry, null>;
}
