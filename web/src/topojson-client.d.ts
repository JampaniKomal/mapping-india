// topojson-client has no type package installed; web/src/map/atlas.ts gives what we use its types.
declare module "topojson-client" {
  export function feature(topology: unknown, object: unknown): unknown;
}
