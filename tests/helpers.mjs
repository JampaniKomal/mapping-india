// A small made-up map of districts for the tests: twelve one-degree squares near 80° E, 22° N.
//        80   81   82   83   84
//   25   +----+----+----+----+
//        | n1 | n2 | n3 | n4 |    region "north"
//   24   +----+----+----+----+
//        | m1 | m2 | m3 | m4 |    region "middle"
//   23   +----+----+----+----+
//        | s1 | s2 | s3 | s4 |    region "south"; s4 is under the frontier rule: empty from 1800,
//   22   +----+----+----+----+    and s3 may not be shown as "tibet" from 1800
import { topology } from "topojson-server";
import * as turf from "@turf/turf";
import { readRegions } from "../scripts/lib/regions.mjs";

const rows = [["n", "north", 24], ["m", "middle", 23], ["s", "south", 22]];
const RULES = { s4: { empty: 1800 }, s3: { not: { tibet: 1800 } } };

export function miniTopology() {
  const features = rows.flatMap(([letter, group, y]) => [0, 1, 2, 3].map((k) => {
    const x = 80 + k, id = `${letter}${k + 1}`;
    const f = turf.polygon([[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]], { name: id.toUpperCase(), group, ...RULES[id] }, { id });
    f.properties.km2 = Math.round(turf.area(f) / 1e6);
    return f;
  }));
  return { ...topology({ regions: turf.featureCollection(features) }), groups: { north: "The North", middle: "The Middle", south: "The South" } };
}
export const miniRegions = () => readRegions(JSON.parse(JSON.stringify(miniTopology())));

/** One state's file, good unless `over` (the state) or `terr` (its one border) breaks it. */
export const polity = (over = {}, terr = {}) => ({
  file: `data/polities/${over.id ?? "test"}.json`,
  data: {
    id: "test", name: "Test", short_name: "Test", wikidata: "Q1", color: "#123456", capitals: [],
    territories: [{ from: 100, to: 200, confidence: "low", note: "n", sources: ["s1"], status: "draft", regions: "n1 n2", ...terr }],
    ...over,
  },
});
