// npm run build — validates the data, then writes site/data/eras/ for the site (PLAN 2.2): each era
// cut into slices, every slice cleaned (no overlaps, thin gaps and cracks closed), one TopoJSON file
// per era, plus polities.json, events.json, sources.json, index.json and land.topo.json (the land and
// coastline, drawn under the relief tiles in site/basemap/). What the cleanup changed, and any border
// a person should redraw, goes into out/build-report.md.
// Contributors can draw borders loosely past the coast; the build trims them to land. Each border is
// clipped twice, once with turf (for the areas and label points) and once with mapshaper inside the
// era cleanup, and the two must agree.
//
// Flags:
//   --staging        also include every data/staging/<era>/ draft folder
//   --era e1[,e2]    include only these staging folders
//   --out <name>     write the era files to site/data/<name>/ instead of eras/, e.g. --out e3-draft;
//                    open them with http://localhost:5173/?data=e3-draft
//   --workers <n>    clean this many slices at once (default: CPU cores - 1, at most 8; 1 = no threads)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import * as turf from "@turf/turf";
import { loadData, validate } from "./lib/validate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const staging = args.includes("--era") ? args[args.indexOf("--era") + 1].split(",") : args.includes("--staging");
const outName = args.includes("--out") ? args[args.indexOf("--out") + 1] : "eras";
if (!/^[\w-]+$/.test(outName)) {
  console.error("--out needs a folder name: letters, digits, - and _");
  process.exit(1);
}

const data = loadData(root, { staging });
const { errors } = validate(data);
if (errors.length) {
  for (const e of errors) console.error(`ERROR: ${e}`);
  console.error(`Build stopped: run \`node scripts/validate.mjs${staging ? " --staging" : ""}\` for details.`);
  process.exit(1);
}

const land = JSON.parse(readFileSync(join(root, "data", "basemap", "land.geojson"), "utf8"));
const landFeatures = land.features;

// Clip to land: intersect with each land piece whose bbox touches the shape, then union the pieces.
function clipToLand(geometry) {
  const f = turf.feature(geometry);
  const bb = turf.bbox(f);
  const parts = [];
  for (const lf of landFeatures) {
    const lb = lf.bbox || (lf.bbox = turf.bbox(lf));
    if (lb[0] > bb[2] || lb[2] < bb[0] || lb[1] > bb[3] || lb[3] < bb[1]) continue;
    const hit = turf.intersect(turf.featureCollection([f, lf]));
    if (hit) parts.push(hit);
  }
  if (!parts.length) return null;
  if (parts.length === 1) return parts[0];
  return turf.union(turf.featureCollection(parts));
}

const polities = [];
const territories = [];
let minYear = Infinity, maxYear = -Infinity;

for (const { data: p, file, mergedFrom = [] } of data.polities) {
  const { territories: ts, ...meta } = p;
  // `files`: every data file this state comes from (one per era folder while in staging), so the
  // site's "Edit this border" opens the right one. `from`/`to`: its first and last year on the map.
  polities.push({
    ...meta,
    files: [file, ...mergedFrom].map((f) => f.split("\\").join("/")),
    from: Math.min(...ts.map((t) => t.from)),
    to: Math.max(...ts.map((t) => t.to)),
  });
  for (const t of ts) {
    const clipped = clipToLand(t.geometry);
    if (!clipped) {
      console.warn(`warning: ${p.id} ${t.from}..${t.to} lies entirely at sea; skipped`);
      continue;
    }
    const { geometry, ...rest } = t;
    territories.push({
      polity: p.id,
      ...rest,
      area_km2: Math.round(turf.area(clipped) / 1e6),
    });
    minYear = Math.min(minYear, t.from);
    maxYear = Math.max(maxYear, t.to);
  }
}

const generated = new Date().toISOString();
const events = [...data.events].sort((a, b) => a.year - b.year);

console.log(`Clipped ${polities.length} polities, ${territories.length} territories to land, years ${minYear}..${maxYear}`);

// --- The era files --------------------------------------------------------------------------------
{
  const { buildEras, ribbon, DEFAULT_WORKERS } = await import("./lib/eras.mjs");
  const { GAP_KM } = await import("./lib/cleanup.mjs");
  const { problems, report } = await import("./lib/report.mjs");
  const { topology } = await import("topojson-server");
  const workers = args.includes("--workers") ? Number(args[args.indexOf("--workers") + 1]) : DEFAULT_WORKERS;
  if (!Number.isInteger(workers) || workers < 1) {
    console.error("--workers needs a whole number, 1 or more");
    process.exit(1);
  }
  const erasFile = join(root, "data", "staging", "eras.json");
  const windows = existsSync(erasFile) ? JSON.parse(readFileSync(erasFile, "utf8")) : {};
  const t0 = performance.now();
  const tty = process.stdout.isTTY;
  const { built, atSea, outside, landKm2 } = await buildEras(data.polities.map((p) => p.data), windows, land, {
    gapKm: GAP_KM,
    workers,
    onDone: tty ? (era, i, n) => process.stdout.write(`\rCleaning ${era}: ${i}/${n} slices`) : undefined,
  });
  if (tty) process.stdout.write("\r\x1b[K");

  const outDir = join(root, "site", "data", outName);
  rmSync(outDir, { recursive: true, force: true }); // no stale era files left behind
  mkdirSync(outDir, { recursive: true });
  const write = (name, value) => {
    const json = JSON.stringify(value);
    writeFileSync(join(outDir, name), json);
    return json;
  };
  const sizes = [];
  for (const { era, file } of built) {
    const json = write(`${era.id}.topo.json`, file);
    sizes.push(`${era.id} ${file.slices.length} slices, ${(gzipSync(json).length / 1024).toFixed(0)} KB gzip`);
  }
  write("polities.json", polities);
  write("events.json", events);
  write("sources.json", data.sources);
  write("land.topo.json", topology({ land }, 1e5));
  write("index.json", {
    generated,
    gap_km: GAP_KM,
    eras: built.map(({ era, file }) => ({ id: era.id, from: era.from, to: era.to, file: `${era.id}.topo.json`, slices: file.slices.length, ribbon: ribbon(file) })),
  });

  const { errors: buildErrors, warnings } = problems(built, { atSea, outside });
  // The era build clips with mapshaper, the step above with turf. They must agree: mapshaper once
  // dropped most of a state when it clipped overlapping states together (PLAN 2.3).
  for (const c of landKm2) {
    const t = territories.find((x) => x.polity === c.polity && x.from === c.from);
    if (t && Math.abs(c.km2 - t.area_km2) > Math.max(1, 0.01 * t.area_km2)) {
      buildErrors.push(`${c.polity} ${c.from}: ${Math.round(c.km2).toLocaleString("en-US")} km² of land after the era clip, but ${Math.round(t.area_km2).toLocaleString("en-US")} km² after the turf clip`);
    }
  }
  mkdirSync(join(root, "out"), { recursive: true });
  // each --out folder gets its own report, so authors building at the same time do not overwrite one another
  const reportFile = outName === "eras" ? "build-report.md" : `build-report-${outName}.md`;
  writeFileSync(join(root, "out", reportFile), report(built, { gapKm: GAP_KM, date: generated.slice(0, 10), errors: buildErrors, warnings }));
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  console.log(`Built site/data/${outName}/ in ${secs} s: ${sizes.join("; ") || "no era has borders yet"}`);
  console.log(`Report: out/${reportFile} (${warnings.length} border problem(s) for a person to fix)`);
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (buildErrors.length) {
    for (const e of buildErrors) console.error(`ERROR: ${e}`);
    console.error(`Build stopped: the border cleanup went wrong (see out/${reportFile}).`);
    process.exit(1);
  }
}
