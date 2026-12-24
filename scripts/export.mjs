// One year of the map as GeoJSON, for QGIS and the like:  node scripts/export.mjs 1200 1200.geojson
// Without a file name it goes to the screen. (A ">" in Windows PowerShell would write UTF-16.)
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadData } from "./lib/validate.mjs";
import { expand, outline } from "./lib/regions.mjs";
import { isMain } from "./lib/main.mjs";

/** Every state's land in one year, with what the data says about it. */
export function yearAsGeoJson({ polities, regions: R }, year) {
  const features = polities.flatMap(({ data: p }) => {
    const t = p.territories.find((t) => t.from <= year && year < t.to);
    if (!t) return [];
    const o = p.overlords?.find((o) => o.from <= year && year < o.to);
    const properties = {
      name: t.name ?? p.name,
      confidence: t.confidence,
      status: t.status,
      overlord: o?.overlord ?? null,
      relation: o?.relation ?? null,
      note: t.note,
      sources: t.sources.join(" "),
      wikidata: p.wikidata ?? null,
    };
    return [{ type: "Feature", id: p.id, properties, geometry: outline(expand(t.regions, R).set, R) }];
  });
  return { type: "FeatureCollection", attribution: "Mapping India contributors, CC BY 4.0. Borders are approximate; \"draft\" ones are not yet checked by a person.", year, features };
}

if (isMain(import.meta.url)) {
  const year = Number(process.argv[2]), file = process.argv[3];
  if (!Number.isInteger(year) || year < 1 || year > 1947) {
    console.error("Give a year from 1 to 1947:  node scripts/export.mjs 1200 1200.geojson");
    process.exit(1);
  }
  const text = JSON.stringify(yearAsGeoJson(loadData(join(dirname(fileURLToPath(import.meta.url)), "..")), year));
  if (file) writeFileSync(file, `${text}\n`);
  else console.log(text);
}
