// npm run build — checks the data, then writes what the site reads into site/data/atlas/:
//   regions.topo.json   the map of districts, the same for every year (data/regions/, docs/REGIONS.md)
//   land.topo.json      the land and coastline under it
//   borders.json          the states, each border's years and districts, and the events: the whole
//                       timeline, so moving through the years loads nothing more
//   notes.json          the text about each border and its sources, loaded after the map has drawn
//
// Flag:
//   --out <name>     write to site/data/<name>/ instead of atlas/, e.g. --out try;
//                    open it with http://localhost:5175/?data=try
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { quantize } from "topojson-client";
import { topology } from "topojson-server";
import { loadData, validate } from "./lib/validate.mjs";
import { compress, expand, km2Of, outline } from "./lib/regions.mjs";
import { labelPoint, sparePoints } from "./lib/label.mjs";
import { isMain } from "./lib/main.mjs";

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

/** The two data files, from loaded and checked data. */
export function buildAtlas({ polities, events, sources, regions: R }) {
  const list = polities.map((p) => p).sort((a, b) => (a.data.id < b.data.id ? -1 : 1));
  const borders = list.flatMap(({ data: p }, state) => p.territories.map((t) => ({ state, t, set: expand(t.regions, R).set })));
  borders.sort((a, b) => a.t.from - b.t.from || a.state - b.state);
  const labels = new Map(); // the same land often comes back; its label points are worked out once
  const last = new Map(); // where each state's name hung last
  const labelOf = (state, set) => {
    const key = `${state} ${compress(set, R)} ${last.get(state) ?? ""}`;
    if (!labels.has(key)) {
      const whole = outline(set, R), at = labelPoint(whole, last.get(state));
      const also = km2Of(set, R) > 2e5 ? sparePoints(whole, at) : [];
      labels.set(key, { at, ...(also.length ? { also } : {}) });
    }
    last.set(state, labels.get(key).at);
    return labels.get(key);
  };
  const atlas = {
    states: list.map(({ data: p }) => ({
      ...pick(p, ["id", "name", "short_name", "color"]),
      from: Math.min(...p.territories.map((t) => t.from)),
      to: Math.max(...p.territories.map((t) => t.to)),
      capitals: p.capitals.map((c) => pick(c, ["name", "coordinates", "from", "to"])),
      ...(p.overlords?.length ? { overlords: p.overlords.map((o) => pick(o, ["overlord", "relation", "from", "to"])) } : {}),
    })),
    borders: borders.map(({ state, t, set }) => ({ state, ...pick(t, ["from", "to", "name", "short_name", "confidence"]), km2: km2Of(set, R), ...labelOf(state, set), districts: set })),
    events: [...events].sort((a, b) => a.year - b.year),
  };
  const notes = {
    states: list.map(({ data: p, file }) => ({
      ...pick(p, ["wikipedia", "wikidata", "summary"]),
      file: file.split("\\").join("/"), // what "Edit this border" opens
      ...(p.overlords?.length ? { overlords: p.overlords.map((o) => pick(o, ["note", "sources"])) } : {}),
    })),
    borders: borders.map(({ t }) => pick(t, ["note", "method", "sources", "status", "date_precision", "begin_change", "end_change"])),
    sources,
  };
  return { atlas, notes };
}

if (isMain(import.meta.url)) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const args = process.argv.slice(2);
  const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
  const out = opt("--out") ?? "atlas";
  if (!/^[\w-]+$/.test(out)) {
    console.error("--out needs a folder name: letters, digits, - and _");
    process.exit(1);
  }
  const t0 = performance.now();
  const data = loadData(root);
  const { errors, warnings } = validate(data);
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`ERROR: ${e}`);
    console.error(`Build stopped: ${errors.length} error(s) in the data.`);
    process.exit(1);
  }
  const { atlas, notes } = buildAtlas(data);
  // the names of today go along with each piece of land, for the search
  for (const [id, today] of Object.entries(data.names)) data.regions.topo.objects.regions.geometries[data.regions.index.get(id)].properties.today = today;
  const land = JSON.parse(readFileSync(join(root, "data", "basemap", "land.geojson"), "utf8"));
  // Borders name pieces of land by number, and notes go by the borders' order: these two marks let the
  // site notice files that come from two different builds.
  const generated = new Date().toISOString();
  const fit = createHash("sha256").update(data.regions.districts.map((d) => d.id).join()).digest("hex").slice(0, 8);
  const files = {
    "regions.topo.json": { ...quantize(data.regions.topo, 5e4), groups: data.regions.topo.groups, fit },
    "land.topo.json": topology({ land }, 1e5),
    "borders.json": { generated, fit, ...atlas },
    "notes.json": { generated, ...notes },
  };
  const dir = join(root, "site", "data", out);
  rmSync(dir, { recursive: true, force: true }); // no stale files left behind
  mkdirSync(dir, { recursive: true });
  const sizes = Object.entries(files).map(([name, value]) => {
    const json = JSON.stringify(value);
    writeFileSync(join(dir, name), json);
    return `${name} ${(gzipSync(json).length / 1024).toFixed(0)} KB`;
  });
  const years = atlas.borders.length ? `${atlas.borders[0].from} to ${Math.max(...atlas.borders.map((b) => b.to)) - 1}` : "none yet";
  console.log(`${atlas.states.length} states, ${atlas.borders.length} borders, years ${years}`);
  console.log(`Built site/data/${out}/ in ${((performance.now() - t0) / 1000).toFixed(1)} s (gzipped: ${sizes.join(", ")})`);
}
