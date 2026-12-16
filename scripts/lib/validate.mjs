// Validation rules for the atlas data. No dependencies, so CI can run it on any PR fast.
// Returns { errors: string[], warnings: string[] }. Errors fail the PR; warnings are shown only.

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, basename } from "node:path";

export const CONFIDENCE = ["high", "medium", "low"];
export const STATUS = ["draft", "reviewed"];
export const YEAR_MIN = -3000;
export const YEAR_MAX = 2100;
// Rough South Asia window. Shapes far outside it are probably a lat/lon swap.
const BBOX = { west: 55, east: 100, south: 0, north: 42 };

const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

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
// A staged file with the same id as an existing polity adds its territories and capitals to it.
// data/staging/eras.json gives each era's [from, to) window; staged years must stay inside it.
export function loadData(root, { staging = false } = {}) {
  const polities = readPolityDir(root, join("data", "polities"));
  const sources = JSON.parse(readFileSync(join(root, "data", "sources.json"), "utf8"));
  const events = JSON.parse(readFileSync(join(root, "data", "events.json"), "utf8"));
  const stageRoot = join(root, "data", "staging");
  const eraWindows = {};
  if (staging && existsSync(stageRoot)) {
    const erasFile = join(stageRoot, "eras.json");
    const windows = existsSync(erasFile) ? JSON.parse(readFileSync(erasFile, "utf8")) : {};
    const byId = new Map(polities.filter((p) => p.data).map((p) => [p.data.id, p]));
    for (const era of readdirSync(stageRoot).sort()) {
      const rel = join("data", "staging", era);
      if (!statSync(join(root, rel)).isDirectory()) continue;
      if (Array.isArray(staging) && !staging.includes(era)) continue;
      if (windows[era]) eraWindows[rel] = windows[era];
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
  return { polities, sources, events };
}

function checkEraWindow(p, [lo, hi]) {
  const bad = [];
  (p.data.territories || []).forEach((t, k) => {
    if (t.from < lo || t.to > hi) bad.push(`${p.file} territory ${k} (${t.from}..${t.to}) is outside this era's window ${lo}..${hi}; cut it at the era edge`);
  });
  (p.data.capitals || []).forEach((c, k) => {
    if (c.from < lo || c.to > hi) bad.push(`${p.file} capital ${k} (${c.from}..${c.to}) is outside this era's window ${lo}..${hi}`);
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

// Proper segment crossing (shared endpoints of neighbouring segments don't count).
function segmentsCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const o1 = o(a, b, c), o2 = o(a, b, d), o3 = o(c, d, a), o4 = o(c, d, b);
  return o1 !== o2 && o3 !== o4 && o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0;
}

export function ringSelfIntersects(ring) {
  const n = ring.length - 1; // last point repeats the first
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // first and last segments share a point
      if (segmentsCross(ring[i], ring[i + 1], ring[j], ring[j + 1])) return [i, j];
    }
  }
  return null;
}

function checkRing(ring, where, errors, warnings) {
  if (!Array.isArray(ring) || ring.length < 4) {
    errors.push(`${where}: a ring needs at least 4 points (3 corners + the first point repeated at the end)`);
    return;
  }
  if (!ring.every((p, k) => checkPosition(p, `${where}, point ${k}`, errors, warnings))) return;
  const first = ring[0], last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    errors.push(`${where}: ring is not closed; the last point must equal the first`);
    return;
  }
  const hit = ringSelfIntersects(ring);
  if (hit) errors.push(`${where}: border crosses itself (segments ${hit[0]} and ${hit[1]})`);
}

function checkGeometry(g, where, errors, warnings) {
  if (!g || typeof g !== "object") return errors.push(`${where}: missing "geometry"`);
  if (g.type === "Polygon") {
    if (!Array.isArray(g.coordinates) || g.coordinates.length === 0) return errors.push(`${where}: Polygon has no rings`);
    g.coordinates.forEach((r, k) => checkRing(r, `${where}, ring ${k}`, errors, warnings));
  } else if (g.type === "MultiPolygon") {
    if (!Array.isArray(g.coordinates) || g.coordinates.length === 0) return errors.push(`${where}: MultiPolygon has no polygons`);
    g.coordinates.forEach((poly, m) =>
      (poly || []).forEach((r, k) => checkRing(r, `${where}, polygon ${m} ring ${k}`, errors, warnings)));
  } else {
    errors.push(`${where}: geometry type must be "Polygon" or "MultiPolygon" (got ${JSON.stringify(g.type)})`);
  }
}

export function validate({ polities, sources, events }) {
  const errors = [];
  const warnings = [];
  const ids = new Set();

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
    if (!isStr(p.color) || !COLOR_RE.test(p.color)) errors.push(`${where}: "color" must look like #a1b2c3`);
    if (p.wikipedia != null && !/^https:\/\//.test(p.wikipedia)) errors.push(`${where}: "wikipedia" must be an https URL`);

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
      if (!Array.isArray(t.sources) || t.sources.length === 0) errors.push(`${w}: every border needs at least one source`);
      else t.sources.forEach((s) => { if (!sources[s]) errors.push(`${w}: unknown source "${s}" (add it to data/sources.json)`); });
      checkGeometry(t.geometry, w, errors, warnings);
    });
    spans.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < spans.length; i++) {
      if (spans[i][0] < spans[i - 1][1]) {
        errors.push(`${where}: territories ${spans[i - 1][2]} and ${spans[i][2]} overlap in time (${spans[i][0]} < ${spans[i - 1][1]})`);
      }
    }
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
