// topojson-client has no type package installed; src/map/topo.ts gives the one function we use its types.
declare module "topojson-client" {
  export function feature(topology: unknown, object: unknown): unknown;
}
