// Validation rules for the atlas data, fast enough to run on every pull request.
// Returns { errors: string[], warnings: string[] }. Errors fail the PR; warnings are shown only.

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, basename } from "node:path";
import { districtAt, expand, readRegions } from "./regions.mjs";

export const CONFIDENCE = ["high", "medium", "low"];
export const STATUS = ["draft", "reviewed"];
// How sure a snapshot's years are (date_precision): one value for both, or { "from": ..., "to": ... }.
export const PRECISION = ["exact", "circa", "decade", "century"];
// Why a snapshot begins or ends (begin_change / end_change), after China Historical GIS.
// "era-edge" = cut only because an era folder ends there, not a real change.
export const CHANGE = ["founding", "conquest", "treaty", "succession", "annexation", "independence", "collapse", "era-edge", "unknown"];
// A state under another (D7): drawn as its own state, with a strip of the overlord's colour.
export const RELATION = ["vassal", "tributary"];
const SHORT_NAME_MAX = 20; // map labels must stay short ("Gupta", not "Gupta Empire")
const SUMMARY_MAX = 160;
export const YEAR_MIN = -3000;
export const YEAR_MAX = 2100;
// Rough South Asia window. Shapes far outside it are probably a lat/lon swap.
const BBOX = { west: 55, east: 100, south: 0, north: 42 };

const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const QID_RE = /^Q[1-9][0-9]*$/;

function readPolityDir(root, rel) {
  const dir = join(root, rel);
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json") && f !== "sources.json" && f !== "events.json")
    .sort()
    .map((f) => {
      const file = join(rel, f);
      try {
        return { file, data: JSON.parse(readFileSync(join(dir, f), "utf8")) };
      } catch (e) {
        return { file, parseError: e.message };
      }
    });
}

// staging: also read data/staging/<era>/ folders (used while eras are drafted in parallel).
//   true = every era folder; an array like ["e1","e2"] = only those.
// A staged file with the same id as an existing polity adds its territories, capitals and overlords to it.
// data/staging/eras.json gives each era's [from, to) window; staged years must stay inside it.
export function loadData(root, { staging = false } = {}) {
  const polities = readPolityDir(root, join("data", "polities"));
  const sources = JSON.parse(readFileSync(join(root, "data", "sources.json"), "utf8"));
  const events = JSON.parse(readFileSync(join(root, "data", "events.json"), "utf8"));
  const regions = readRegions(JSON.parse(readFileSync(join(root, "data", "regions", "regions.topo.json"), "utf8")));
  const stageRoot = join(root, "data", "staging");
  if (staging && existsSync(stageRoot)) {
    const erasFile = join(stageRoot, "eras.json");
    const windows = existsSync(erasFile) ? JSON.parse(readFileSync(erasFile, "utf8")) : {};
    const byId = new Map(polities.filter((p) => p.data).map((p) => [p.data.id, p]));
    for (const era of readdirSync(stageRoot).sort()) {
      const rel = join("data", "staging", era);
      if (!statSync(join(root, rel)).isDirectory()) continue;
      if (Array.isArray(staging) && !staging.includes(era)) continue;
      for (const p of readPolityDir(root, rel)) {
        if (windows[era]) p.eraWindow = windows[era];
        const prev = p.data && byId.get(p.data.id);
        if (p.data && windows[era]) checkEraWindow(p, windows[era]);
        if (prev && prev.data) {
          prev.data = {
            ...prev.data,
            capitals: [...(prev.data.capitals || []), ...(p.data.capitals || [])],
            territories: [...(prev.data.territories || []), ...(p.data.territories || [])],
          };
          if (prev.data.overlords || p.data.overlords) {
            prev.data.overlords = [...(prev.data.overlords || []), ...(p.data.overlords || [])];
          }
          prev.mergedFrom = [...(prev.mergedFrom || []), p.file];
          prev.eraErrors = [...(prev.eraErrors || []), ...(p.eraErrors || [])];
        } else {
          polities.push(p);
          if (p.data) byId.set(p.data.id, p);
        }
      }
      const s = join(root, rel, "sources.json");
      if (existsSync(s)) Object.assign(sources, JSON.parse(readFileSync(s, "utf8")));
      const e = join(root, rel, "events.json");
      if (existsSync(e)) events.push(...JSON.parse(readFileSync(e, "utf8")));
    }
  }
  return { polities, sources, events, regions };
}

function checkEraWindow(p, [lo, hi]) {
  const bad = [];
  (p.data.territories || []).forEach((t, k) => {
    if (t.from < lo || t.to > hi) bad.push(`${p.file} territory ${k} (${t.from}..${t.to}) is outside this era's window ${lo}..${hi}; cut it at the era edge`);
  });
  (p.data.capitals || []).forEach((c, k) => {
    if (c.from < lo || c.to > hi) bad.push(`${p.file} capital ${k} (${c.from}..${c.to}) is outside this era's window ${lo}..${hi}`);
  });
  (Array.isArray(p.data.overlords) ? p.data.overlords : []).forEach((o, k) => {
    if (o.from < lo || o.to > hi) bad.push(`${p.file} overlord ${k} (${o.from}..${o.to}) is outside this era's window ${lo}..${hi}; cut it at the era edge`);
  });
  p.eraErrors = bad;
}

const isInt = (n) => Number.isInteger(n);
const isStr = (s) => typeof s === "string" && s.trim().length > 0;

function checkYears(obj, where, errors) {
  if (!isInt(obj.from) || !isInt(obj.to)) {
    errors.push(`${where}: "from" and "to" must be whole years (negative = BCE)`);
    return false;
  }
  if (obj.from >= obj.to) errors.push(`${where}: "from" (${obj.from}) must be before "to" (${obj.to})`);
  if (obj.from < YEAR_MIN || obj.to > YEAR_MAX) errors.push(`${where}: years must be between ${YEAR_MIN} and ${YEAR_MAX}`);
  return true;
}

function checkPosition(p, where, errors, warnings) {
  if (!Array.isArray(p) || p.length !== 2 || !p.every((n) => typeof n === "number" && Number.isFinite(n))) {
    errors.push(`${where}: each point must be [longitude, latitude]`);
    return false;
  }
  const [lon, lat] = p;
  if (lon < -180 || lon > 180 || lat < -90 || lat > 90) {
    errors.push(`${where}: point [${lon}, ${lat}] is not a valid [longitude, latitude]`);
    return false;
  }
  if (lon < BBOX.west || lon > BBOX.east || lat < BBOX.south || lat > BBOX.north) {
    warnings.push(`${where}: point [${lon}, ${lat}] is outside South Asia. Are longitude and latitude swapped?`);
  }
  return true;
}

function checkSources(list, sources, w, missing, errors) {
  if (!Array.isArray(list) || list.length === 0) return errors.push(`${w}: ${missing}`);
  list.forEach((s) => { if (!sources[s]) errors.push(`${w}: unknown source "${s}" (add it to data/sources.json)`); });
}

function checkPrecision(v, w, errors) {
  if (v == null) return;
  const bad = `${w}: "date_precision" must be one of ${PRECISION.join(", ")}, or { "from": ..., "to": ... } when they differ`;
  if (typeof v === "string") { if (!PRECISION.includes(v)) errors.push(bad); return; }
  if (!v || typeof v !== "object" || Array.isArray(v)) return errors.push(bad);
  const keys = Object.keys(v);
  if (keys.length === 0 || keys.some((k) => (k !== "from" && k !== "to") || !PRECISION.includes(v[k]))) errors.push(bad);
}

// Every district belongs to one state at a time. `held`: one list per district of { id, from, to, w }.
// Reports each clash once per pair of borders, with the districts and the years both claim.
function checkOverlaps(held, R, errors) {
  const clashes = new Map();
  held.forEach((list, d) => {
    list.sort((a, b) => a.from - b.from);
    list.forEach((a, i) => {
      for (let j = i + 1; j < list.length && list[j].from < a.to; j++) {
        const b = list[j];
        if (a.id === b.id) continue; // the same state twice in one year: reported as an overlap in time
        const key = `${a.w} and ${b.w}`;
        if (!clashes.has(key)) clashes.set(key, { a, b, from: b.from, to: Math.min(a.to, b.to), ds: [] });
        clashes.get(key).ds.push(R.districts[d].id);
      }
    });
  });
  for (const { a, b, from, to, ds } of clashes.values()) {
    errors.push(`${a.id} and ${b.id} both hold ${ds.slice(0, 12).join(", ")}${ds.length > 12 ? ` and ${ds.length - 12} more` : ""} in ${from}..${to} (${a.w}; ${b.w})`);
  }
}

// A capital should lie on its own state's land while it is the capital.
function checkCapitals(p, where, held, R, warnings) {
  (Array.isArray(p.capitals) ? p.capitals : []).forEach((c, k) => {
    if (!isInt(c.from) || !isInt(c.to) || !Array.isArray(c.coordinates)) return;
    const d = districtAt(c.coordinates, R);
    if (d < 0) return warnings.push(`${where} capital ${k} (${c.name}): not on any district of the map`);
    let year = c.from; // walk through the years the state does hold the district; any left over is a problem
    for (const h of held[d].filter((h) => h.id === p.id).sort((a, b) => a.from - b.from)) if (h.from <= year) year = Math.max(year, h.to);
    if (year < c.to) warnings.push(`${where} capital ${k} (${c.name}): ${p.id} does not hold ${R.districts[d].id} in ${year}`);
  });
}

export function validate({ polities, sources, events, regions: R }) {
  const errors = [];
  const warnings = [];
  const ids = new Set();
  const held = R.districts.map(() => []);
  const spansById = new Map(); // id -> [[from, to], ...] of its territories
  const overlordLinks = []; // checked once every id is known

  for (const { file, data: p, parseError, mergedFrom, eraErrors } of polities) {
    if (parseError) { errors.push(`${file}: not valid JSON (${parseError})`); continue; }
    if (eraErrors) errors.push(...eraErrors);
    const where = mergedFrom ? `${file} (+ ${mergedFrom.join(", ")})` : file;
    if (!isStr(p.id) || !ID_RE.test(p.id)) errors.push(`${where}: "id" must be lowercase-with-dashes`);
    else {
      if (ids.has(p.id)) errors.push(`${where}: duplicate id "${p.id}"`);
      ids.add(p.id);
      if (basename(file, ".json") !== p.id) errors.push(`${where}: file name must match id ("${p.id}.json")`);
    }
    if (!isStr(p.name)) errors.push(`${where}: missing "name"`);
    if (!isStr(p.short_name)) errors.push(`${where}: missing "short_name" (the map label, e.g. "Gupta")`);
    else if (p.short_name.length > SHORT_NAME_MAX) warnings.push(`${where}: "short_name" is ${p.short_name.length} characters; map labels should be ${SHORT_NAME_MAX} or fewer`);
    if (!isStr(p.color) || !COLOR_RE.test(p.color)) errors.push(`${where}: "color" must look like #a1b2c3`);
    if (p.wikipedia != null && !/^https:\/\//.test(p.wikipedia)) errors.push(`${where}: "wikipedia" must be an https URL`);
    if (p.wikidata == null) warnings.push(`${where}: no "wikidata" id (like "Q11774"; the item of the state's Wikipedia article)`);
    else if (typeof p.wikidata !== "string" || !QID_RE.test(p.wikidata)) errors.push(`${where}: "wikidata" must look like "Q11774"`);
    if (p.summary != null) {
      if (!isStr(p.summary)) errors.push(`${where}: "summary" must be text`);
      else if (p.summary.length > SUMMARY_MAX) warnings.push(`${where}: "summary" is ${p.summary.length} characters; keep it under ${SUMMARY_MAX}`);
    }

    if (p.overlords != null) {
      if (!Array.isArray(p.overlords)) errors.push(`${where}: "overlords" must be a list`);
      else {
        const periods = [];
        p.overlords.forEach((o, k) => {
          const w = `${where} overlord ${k} (${o?.from}..${o?.to})`;
          if (!o || typeof o !== "object") return errors.push(`${w}: must be an object`);
          if (!isStr(o.overlord)) errors.push(`${w}: missing "overlord" (the overlord state's id)`);
          else if (o.overlord === p.id) errors.push(`${w}: a state cannot be its own overlord`);
          if (!RELATION.includes(o.relation)) errors.push(`${w}: "relation" must be one of ${RELATION.join(", ")}`);
          if (o.note != null && !isStr(o.note)) errors.push(`${w}: "note" must be text`);
          checkSources(o.sources, sources, w, "every overlord period needs at least one source", errors);
          if (checkYears(o, w, errors)) {
            periods.push([o.from, o.to, k]);
            if (isStr(o.overlord)) overlordLinks.push({ w, id: o.overlord, from: o.from, to: o.to });
            const own = (p.territories || []).some((t) => t.from < o.to && o.from < t.to);
            if (Array.isArray(p.territories) && !own) warnings.push(`${w}: ${p.id} has no territory in these years`);
          }
        });
        periods.sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < periods.length; i++) {
          if (periods[i][0] < periods[i - 1][1]) errors.push(`${where}: overlords ${periods[i - 1][2]} and ${periods[i][2]} overlap in time; a state has one overlord at a time`);
        }
      }
    }

    if (!Array.isArray(p.capitals)) errors.push(`${where}: "capitals" must be a list (can be empty)`);
    else p.capitals.forEach((c, k) => {
      const w = `${where} capital ${k}`;
      if (!isStr(c.name)) errors.push(`${w}: missing "name"`);
      checkPosition(c.coordinates, w, errors, warnings);
      checkYears(c, w, errors);
    });

    if (!Array.isArray(p.territories) || p.territories.length === 0) {
      errors.push(`${where}: needs at least one entry in "territories"`);
      continue;
    }
    const spans = [];
    p.territories.forEach((t, k) => {
      const w = `${where} territory ${k} (${t.from}..${t.to})`;
      if (checkYears(t, w, errors)) spans.push([t.from, t.to, k]);
      if (!CONFIDENCE.includes(t.confidence)) errors.push(`${w}: "confidence" must be one of ${CONFIDENCE.join(", ")}`);
      if (!STATUS.includes(t.status)) errors.push(`${w}: "status" must be one of ${STATUS.join(", ")}`);
      if (!isStr(t.note)) warnings.push(`${w}: no "note"; say what this snapshot shows`);
      if (t.name != null && !isStr(t.name)) errors.push(`${w}: "name" (optional display name for this snapshot) must be text`);
      if (t.method != null && !isStr(t.method)) errors.push(`${w}: "method" must be text, e.g. "drawn from located places"`);
      checkPrecision(t.date_precision, w, errors);
      for (const key of ["begin_change", "end_change"]) {
        if (t[key] != null && !CHANGE.includes(t[key])) errors.push(`${w}: "${key}" must be one of ${CHANGE.join(", ")}`);
      }
      checkSources(t.sources, sources, w, "every border needs at least one source", errors);
      if (t.geometry) errors.push(`${w}: borders are lists of districts now ("regions"), not "geometry"`);
      const { set, problems } = expand(t.regions, R);
      for (const x of problems) errors.push(`${w}: "regions": ${x}`);
      for (const i of set) {
        const d = R.districts[i];
        if (d.empty != null && t.to > d.empty) errors.push(`${w}: ${d.id} stays empty from ${d.empty} on (the frontier rule in docs/research/POLICY.md)`);
        if (d.not?.[p.id] != null && t.to > d.not[p.id]) errors.push(`${w}: ${d.id} may not be shown as ${p.id} from ${d.not[p.id]} on (the frontier rule in docs/research/POLICY.md)`);
        held[i].push({ id: p.id, from: t.from, to: t.to, w });
      }
      if (isInt(t.from) && isInt(t.to)) (spansById.get(p.id) || spansById.set(p.id, []).get(p.id)).push([t.from, t.to]);
    });
    spans.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < spans.length; i++) {
      if (spans[i][0] < spans[i - 1][1]) {
        errors.push(`${where}: territories ${spans[i - 1][2]} and ${spans[i][2]} overlap in time (${spans[i][0]} < ${spans[i - 1][1]})`);
      }
    }
  }

  checkOverlaps(held, R, errors);
  for (const { file, data: p, mergedFrom } of polities) if (p) checkCapitals(p, mergedFrom ? `${file} (+ ${mergedFrom.join(", ")})` : file, held, R, warnings);

  for (const { w, id, from, to } of overlordLinks) {
    if (!ids.has(id)) { errors.push(`${w}: unknown overlord "${id}"`); continue; }
    const onMap = (spansById.get(id) || []).some(([a, b]) => a < to && from < b);
    if (!onMap) warnings.push(`${w}: the overlord ${id} has no territory in these years`);
  }

  for (const [key, s] of Object.entries(sources)) {
    if (!isStr(s.citation)) errors.push(`data/sources.json "${key}": missing "citation"`);
    // The site turns this into a link, so only https (never javascript: or http:).
    if (s.url != null && !(isStr(s.url) && /^https:\/\//.test(s.url))) {
      errors.push(`data/sources.json "${key}": "url" must be an https URL or null`);
    }
  }

  if (!Array.isArray(events)) errors.push(`data/events.json: must be a list`);
  else events.forEach((e, k) => {
    const w = `data/events.json item ${k}`;
    if (!isInt(e.year)) errors.push(`${w}: "year" must be a whole number`);
    if (!isStr(e.text)) errors.push(`${w}: missing "text"`);
    (e.polities || []).forEach((id) => { if (!ids.has(id)) errors.push(`${w}: unknown polity "${id}"`); });
  });

  return { errors, warnings };
}
