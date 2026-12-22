// The second half of `python scripts/regions/make.py` (which runs it): cut the districts to the coastline
// and write data/regions/regions.topo.json.
//   node scripts/regions/clip.mjs <uncut districts.topo.json>
import mapshaper from "mapshaper";
import * as turf from "@turf/turf";
import { feature } from "topojson-client";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
const land = readFileSync(join(root, "data", "basemap", "land.geojson"));
const cut = async (cmd) => JSON.parse((await mapshaper.applyCommands(`${cmd} -quiet`, { "raw.json": JSON.stringify(raw), "land.json": land }))["out.json"]);
const topo = await cut("-i raw.json -clip land.json -filter-islands min-area=2km2 -clean -o out.json format=topojson no-quantization precision=0.0001");

const geoms = topo.objects.raw?.geometries ?? topo.objects.regions.geometries;
const byId = new Map(geoms.map((g) => [g.id, g]));
const lost = raw.objects.regions.geometries.filter((g) => !byId.get(g.id)?.arcs);
if (lost.length) {
  console.error(`These districts have no land on this map: ${lost.map((g) => g.id).join(", ")}`);
  process.exit(1);
}
const districts = raw.objects.regions.geometries.map(({ id, properties: { name, group, ...rules } }) => {
  const g = byId.get(id);
  const km2 = Math.round(turf.area(feature(topo, g)) / 1e6);
  return { type: g.type, id, properties: { name, group, km2, ...rules }, arcs: g.arcs };
});

// One district and one edge per line, so a change to the map of districts can be read in a diff.
const lines = (list) => list.map((x) => JSON.stringify(x)).join(",\n");
const out = join(root, "data", "regions", "regions.topo.json");
const text = `{"type":"Topology",\n"groups":${JSON.stringify(raw.groups)},\n"objects":{"regions":{"type":"GeometryCollection","geometries":[\n${lines(districts)}\n]}},\n"arcs":[\n${lines(topo.arcs)}\n]}\n`;
writeFileSync(out, text);
const points = topo.arcs.reduce((n, a) => n + a.length, 0);
console.log(`wrote data/regions/regions.topo.json: ${districts.length} districts, ${topo.arcs.length} edges, ${points} points, ${(text.length / 1024).toFixed(0)} KB`);
