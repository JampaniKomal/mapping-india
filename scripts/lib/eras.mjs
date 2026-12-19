// The per-era map files (PLAN 2.2). One TopoJSON file per era, read by the new MapLibre site.
//
// An era (data/staging/eras.json) is cut into slices: spans of years in which the same border
// snapshots are in force. Each slice is cleaned (cleanup.mjs) and stored as one object of the
// topology, so a border that stays the same across slices, or that two neighbours share, is stored
// once as a shared arc.
//
// The file is a TopoJSON Topology with these extra members:
//   era, from, to     the era's id and its [from, to) window
//   slices            [{ from, to, object, inner, outer }], in order and covering the whole window.
//                     `object` names the slice's GeometryCollection in `objects`. `inner` and
//                     `outer` list the arcs to draw in that slice: an inner border is shared by two
//                     states, an outer edge has a state on one side only. Arcs in neither list are
//                     hidden (for example an arc between two pieces of the same state).
//   territories       the border snapshots, without their geometry: polity, from, to, confidence,
//                     status and the optional name, note, method, sources, date_precision,
//                     begin_change and end_change. Years are the snapshot's own, not cut to the era.
// Each geometry in a slice has properties { t, a, l }: t indexes `territories`, a is the area in
// km² after cleanup, l is a [lon, lat] point inside it for the label. Its `id` is the same in
// every slice where the same snapshot has the same cleaned shape, so the site can upload each shape
// once and only switch it on and off while the year changes.
//
// Capitals (PLAN 2.3) are one more object, `capitals`: a GeometryCollection of Points with
// properties { polity, name, from, to } (the capital's own years). The site puts them in the same
// source as the shapes and switches them on and off with feature-state as well, from their own
// years (a capital can move in the middle of a slice). Their ids follow on after the shape ids, so
// every feature in the file has its own id. The file has no `capitals` object if the era has none.
import { Worker } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { topology } from "topojson-server";
import * as turf from "@turf/turf";
import { cleanSlice, clipToLand, km2, GAP_KM } from "./cleanup.mjs";

// About 50 m steps across South Asia: plenty for a map read at zoom 3–8, and it snaps the
// last floating-point noise between neighbours' shared borders.
export const QUANTIZATION = 1e5;

// Cut [from, to) at every year a span starts or ends. Each slice lists the spans in force in it
// (by index); spans and slices are [from, to), like the data's years.
export function cutSlices(spans, from, to) {
  const cuts = new Set([from, to]);
  for (const s of spans) for (const y of [s.from, s.to]) if (from < y && y < to) cuts.add(y);
  const ys = [...cuts].sort((a, b) => a - b);
  return ys.slice(0, -1).map((y, i) => ({
    from: y,
    to: ys[i + 1],
    active: spans.flatMap((s, k) => (s.from <= y && y < s.to ? [k] : [])),
  }));
}

// Which arcs of one slice object are inner borders and which are outer edges. An arc used by two
// different states is inner; an arc used once is outer; anything else (the same state on both
// sides) is hidden. `polityOf(geometry)` says which state a geometry belongs to.
export function arcKinds(topo, objectName, polityOf) {
  const users = new Map();
  for (const g of topo.objects[objectName].geometries || []) {
    const rings = g.type === "Polygon" ? g.arcs : g.type === "MultiPolygon" ? g.arcs.flat() : [];
    for (const ring of rings) {
      for (const a of ring) {
        const k = a < 0 ? ~a : a;
        if (!users.has(k)) users.set(k, []);
        users.get(k).push(polityOf(g));
      }
    }
  }
  const inner = [], outer = [];
  for (const [k, ps] of users) {
    if (ps.length === 1) outer.push(k);
    else if (new Set(ps).size > 1) inner.push(k);
  }
  return { inner: inner.sort((a, b) => a - b), outer: outer.sort((a, b) => a - b) };
}

// A point inside the shape to hang its label on: the centre of mass of its biggest piece if that
// falls inside, else a point that is sure to.
export function labelPoint(feature) {
  let target = feature;
  if (feature.geometry.type === "MultiPolygon") {
    const pieces = feature.geometry.coordinates.map((c) => turf.polygon(c));
    target = pieces.reduce((a, b) => (turf.area(b) > turf.area(a) ? b : a));
  }
  const c = turf.centerOfMass(target);
  const p = turf.booleanPointInPolygon(c, target) ? c : turf.pointOnFeature(target);
  return p.geometry.coordinates.map((n) => Math.round(n * 1000) / 1000);
}

// Turn cleaned slices into one topology. `slices`: [{ from, to, states: [Feature with properties
// { t, polity }] }]. `territories`: the era's snapshot table (see the top of this file).
export function eraTopology(era, slices, territories, capitals = []) {
  const objects = {};
  slices.forEach((s, i) => {
    objects[`s${i}`] = {
      type: "FeatureCollection",
      features: s.states.map((f) => ({
        type: "Feature",
        properties: { t: f.properties.t, a: Math.round(km2(f)), l: labelPoint(f) },
        geometry: f.geometry,
      })),
    };
  });
  if (capitals.length) {
    objects.capitals = {
      type: "FeatureCollection",
      features: capitals.map((c) => ({
        type: "Feature",
        properties: { polity: c.polity, name: c.name, from: c.from, to: c.to },
        geometry: { type: "Point", coordinates: c.coordinates },
      })),
    };
  }
  const topo = topology(objects, QUANTIZATION);
  // The same snapshot with the same arcs is the same shape: give it the same id in every slice.
  const ids = new Map();
  for (const name of Object.keys(objects).filter((n) => n !== "capitals")) {
    for (const g of topo.objects[name].geometries || []) {
      const key = `${g.properties.t}|${JSON.stringify(g.arcs)}`;
      if (!ids.has(key)) ids.set(key, ids.size);
      g.id = ids.get(key);
    }
  }
  let next = ids.size;
  for (const g of topo.objects.capitals?.geometries || []) g.id = next++;
  const polityOf = (g) => territories[g.properties.t].polity;
  return {
    ...topo,
    era: era.id,
    from: era.from,
    to: era.to,
    slices: slices.map((s, i) => ({ from: s.from, to: s.to, object: `s${i}`, ...arcKinds(topo, `s${i}`, polityOf) })),
    territories,
  };
}

// Is each capital inside its own state's cleaned land while it is the capital? Checked slice by
// slice. A capital within COAST_KM of its own land counts as inside: the coastline is simplified,
// so a port can fall just off it. Returns one row per capital and slice that fails:
// { polity, name, from, to, problem }, with from/to the years the capital and the slice share.
export const COAST_KM = 5;
export function capitalProblems(capitals, slices) {
  const rows = [];
  for (const c of capitals) {
    const pt = turf.point(c.coordinates);
    for (const s of slices) {
      const from = Math.max(c.from, s.from), to = Math.min(c.to, s.to);
      if (from >= to) continue;
      const own = s.states.filter((f) => f.properties.polity === c.polity);
      let problem;
      if (!own.length) problem = `${c.polity} has no border in force`;
      else if (!own.some((f) => turf.booleanPointInPolygon(pt, f))) {
        const km = Math.min(...own.map((f) => turf.pointToPolygonDistance(pt, f, { units: "kilometers" })));
        if (km <= COAST_KM) continue;
        const holder = s.states.find((f) => turf.booleanPointInPolygon(pt, f))?.properties.polity;
        problem = `${Math.round(km)} km outside ${c.polity}'s land, ${holder ? `in ${holder}'s` : "on no state's land"}`;
      }
      if (problem) rows.push({ polity: c.polity, name: c.name, from, to, problem });
    }
  }
  return rows;
}

// The snapshot fields the site needs, in the data's own key order, without the geometry.
const KEEP = ["from", "to", "date_precision", "begin_change", "end_change", "name", "confidence", "note", "method", "sources", "status"];
function snapshotMeta(polity, t) {
  const out = { polity };
  for (const k of KEEP) if (t[k] !== undefined) out[k] = t[k];
  return out;
}

// Clean many slices, in parallel worker threads (each slice takes about a second, and slices do not
// depend on each other). workers = 1 cleans them one by one in this thread, which is easier to debug.
// Results come back in the order of `jobs`.
export const DEFAULT_WORKERS = Math.max(1, Math.min(availableParallelism() - 1, 8));
async function cleanAll(jobs, land, { gapKm, workers = DEFAULT_WORKERS, onDone }) {
  const results = new Array(jobs.length);
  const todo = jobs.map((act, id) => ({ id, act })).filter((j) => j.act.length);
  const empty = { states: [], overlaps: [], gaps: [], fills: [], open: [], cracks: [], corners: [], hidden: [], lost: [], unexplained: [], misplaced: [], overlapLeftKm2: 0 };
  jobs.forEach((act, id) => { if (!act.length) results[id] = { ...empty, ms: 0 }; });
  let finished = jobs.length - todo.length;
  const n = Math.min(workers, todo.length);
  if (n <= 1) {
    for (const { id, act } of todo) {
      const t0 = performance.now();
      results[id] = { ...(await cleanSlice(act, land, { gapKm })), ms: Math.round(performance.now() - t0) };
      onDone?.(++finished, jobs.length);
    }
    return results;
  }
  const pool = Array.from({ length: n }, () => new Worker(new URL("./clean-worker.mjs", import.meta.url), { workerData: { land } }));
  try {
    await Promise.all(pool.map((w) => new Promise((resolve, reject) => {
      const next = () => {
        const job = todo.shift();
        if (!job) return resolve();
        const t0 = performance.now();
        w.once("message", (m) => {
          if (m.error) return reject(new Error(`cleaning slice ${m.id}: ${m.error}`));
          results[m.id] = { ...m.rec, ms: Math.round(performance.now() - t0) };
          onDone?.(++finished, jobs.length);
          next();
        });
        w.postMessage({ id: job.id, act: job.act, gapKm });
      };
      w.once("error", reject);
      next();
    })));
  } finally {
    await Promise.all(pool.map((w) => w.terminate()));
  }
  return results;
}

// Build every era that has at least one border snapshot.
//   polities  the loaded polity objects (loadData(...).polities[].data), already validated
//   windows   { e0: [1, 650], ... }
//   land      the coastline (data/basemap/land.geojson)
//   workers   how many slices to clean at once
//   onDone    optional progress callback (era id, slices done, slice count)
// Returns { built: [{ era, file, slices, capitals }], atSea, outside }: `file` is the topology to
// write, `slices` holds each slice's years and cleanup record for the report, and `capitals` lists
// capitals that lie outside their own state's land (capitalProblems); landKm2 is each snapshot's
// area after the clip to land, for a check against another clip; atSea and outside count the
// snapshots left out because they have no land, or lie in no era.
export async function buildEras(polities, windows, land, { gapKm = GAP_KM, workers, onDone } = {}) {
  // Clip every snapshot to land once, in one mapshaper call.
  const drawn = [], meta = [], capitals = [];
  for (const p of polities) {
    for (const c of p.capitals || []) capitals.push({ polity: p.id, name: c.name, from: c.from, to: c.to, coordinates: c.coordinates });
    for (const t of p.territories || []) {
      drawn.push(turf.feature(t.geometry, { polity: p.id, from: t.from, to: t.to, confidence: t.confidence, status: t.status, n: drawn.length }));
      meta.push(snapshotMeta(p.id, t));
    }
  }
  const clipped = await clipToLand(drawn, land);

  const eras = Object.entries(windows)
    .map(([id, [from, to]]) => ({ id, from, to }))
    .sort((a, b) => a.from - b.from);
  const built = [];
  for (const era of eras) {
    const inEra = clipped.filter((f) => f.properties.from < era.to && era.from < f.properties.to);
    if (!inEra.length) continue;
    const territories = inEra.map((f) => meta[f.properties.n]);
    const slices = cutSlices(inEra.map((f) => f.properties), era.from, era.to);
    const jobs = slices.map((s) => s.active.map((k) => ({ ...inEra[k], properties: { ...inEra[k].properties, t: k } })));
    const recs = await cleanAll(jobs, land, { gapKm, workers, onDone: onDone && ((i, n) => onDone(era.id, i, n)) });
    const cleaned = slices.map((s, i) => ({ from: s.from, to: s.to, count: s.active.length, ...recs[i] }));
    const caps = capitals.filter((c) => c.from < era.to && era.from < c.to);
    built.push({ era, file: eraTopology(era, cleaned, territories, caps), slices: cleaned, capitals: capitalProblems(caps, cleaned) });
  }
  const outside = clipped.filter((f) => !eras.some((e) => f.properties.from < e.to && e.from < f.properties.to)).length;
  const landKm2 = clipped.map((f) => ({ polity: f.properties.polity, from: f.properties.from, km2: f.properties.area_km2 }));
  return { built, atSea: drawn.length - clipped.length, outside, landKm2 };
}

// The timeline ribbon for an era: who held the most land in each span of years. Neighbouring
// slices with the same biggest state are merged; a slice with no state has polity null.
export function ribbon(file) {
  const out = [];
  for (const s of file.slices) {
    let best = null;
    for (const g of file.objects[s.object].geometries || []) {
      if (!best || g.properties.a > best.properties.a) best = g;
    }
    const polity = best ? file.territories[best.properties.t].polity : null;
    const last = out.at(-1);
    if (last && last.polity === polity && last.to === s.from) last.to = s.to;
    else out.push({ from: s.from, to: s.to, polity });
  }
  return out;
}
