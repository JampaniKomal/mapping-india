// Validation rules for the atlas data, fast enough to run on every pull request.
// Returns { errors: string[], warnings: string[] }. Errors fail the PR; warnings are shown only.

import { readFileSync, readdirSync } from "node:fs";
import { join, basename } from "node:path";
import { KEY_ORDER } from "./format.mjs";
import { districtAt, expand, near, readRegions, sides } from "./regions.mjs";

export const CONFIDENCE = ["high", "medium", "low"];
export const STATUS = ["draft", "reviewed"];
// How sure a snapshot's years are (date_precision): one value for both, or { "from": ..., "to": ... }.
export const PRECISION = ["exact", "circa", "decade", "century"];
// Why a snapshot begins or ends (begin_change / end_change), after China Historical GIS.
export const CHANGE = ["founding", "conquest", "treaty", "succession", "annexation", "independence", "collapse", "unknown"];
// A state under another (D7): drawn as its own state, with a strip of the overlord's colour.
export const RELATION = ["vassal", "tributary"];
const SHORT_NAME_MAX = 20; // map labels must stay short ("Gupta", not "Gupta Empire")
const SUMMARY_MAX = 160;
const LONG = 250; // years; see checkNote
const EVENT_MAX = 100; // one line of the caption on a wide screen
const ID_MAX = 60;
// The map runs from 1 to 1947 CE. A border holds until the year before its "to", so the last "to" is 1948.
export const FIRST_YEAR = 1;
export const LAST_YEAR = 1947;
// Rough South Asia window. Shapes far outside it are probably a lat/lon swap.
const BBOX = { west: 55, east: 100, south: 0, north: 42 };

const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const QID_RE = /^Q[1-9][0-9]*$/;
const NOT_ON_WINDOWS = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/; // names no file may have there

/** Reads everything under data/. A file that is not valid JSON keeps its place, with the parser's message. */
export function loadData(root) {
  const read = (...path) => {
    const file = join("data", ...path);
    try {
      return { file, data: JSON.parse(readFileSync(join(root, file), "utf8")) };
    } catch (e) {
      return { file, parseError: e.message };
    }
  };
  const sources = read("sources.json"), events = read("events.json"), regions = read("regions", "regions.topo.json"), names = read("regions", "names.json");
  if (regions.parseError) throw new Error(`${regions.file}: ${regions.parseError}. A script makes this file (docs/REGIONS.md); never edit it by hand`);
  return {
    polities: readdirSync(join(root, "data", "polities")).filter((f) => f.endsWith(".json")).sort().map((f) => read("polities", f)),
    sources: sources.data ?? {},
    events: events.data ?? [],
    regions: readRegions(regions.data),
    names: names.data ?? {}, // the names of today, for the search
    broken: [sources, events, names].filter((f) => f.parseError),
  };
}

const isInt = (n) => Number.isInteger(n);
const isStr = (s) => typeof s === "string" && s.trim().length > 0;
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// Signs nobody sees, or that turn the direction of the text: they come along when a name is copied from a page.
const HIDDEN_RE = /[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/;
/** Every text in a file, however deep. */
function checkHidden(v, w, errors) {
  if (typeof v === "string") { if (HIDDEN_RE.test(v)) errors.push(`${w}: a hidden sign in "${v.slice(0, 40)}"; type the text again instead of copying it`); }
  else if (v && typeof v === "object") for (const x of Object.values(v)) checkHidden(x, w, errors);
}
/** Names on the map are written in plain letters (docs/POLICY.md, "Names and words"). */
const plainName = (s) => /^[\x20-\x7e]+$/.test(s);
/** The year in which a source was printed, from its key: "smith1914", "iyb1947"; null if the key does not say. */
const printed = (key) => Number(/^[a-z]+(\d{4})$/.exec(key)?.[1]) || null;

/** A field nobody knows is a slip of the pen, and what it says would be lost without a word. */
function checkFields(obj, known, w, errors) {
  for (const k of Object.keys(obj)) {
    if (known.includes(k)) continue;
    const [best] = near(k, known);
    errors.push(`${w}: unknown field "${k}"${best ? ` (did you mean "${best}"?)` : ""}`);
  }
}

function checkYears(obj, where, errors) {
  if (!isInt(obj.from) || !isInt(obj.to)) {
    errors.push(`${where}: "from" and "to" must be whole years`);
    return false;
  }
  if (obj.from >= obj.to) errors.push(`${where}: "from" (${obj.from}) must be before "to" (${obj.to})`);
  if (obj.from < FIRST_YEAR || obj.to > LAST_YEAR + 1) errors.push(`${where}: the map runs from ${FIRST_YEAR} to ${LAST_YEAR}, so "from" is ${FIRST_YEAR} or later and "to" is ${LAST_YEAR + 1} at most`);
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
    const swapped = lat >= BBOX.west && lat <= BBOX.east && lon >= BBOX.south && lon <= BBOX.north;
    if (swapped) errors.push(`${where}: longitude and latitude are swapped; write [${lat}, ${lon}]`);
    else warnings.push(`${where}: point [${lon}, ${lat}] is outside South Asia`);
  }
  return true;
}

/** `sources` is null when data/sources.json cannot be read: then nothing can be said about a key. */
function checkSources(list, sources, w, missing, errors) {
  if (!Array.isArray(list) || list.length === 0) return errors.push(`${w}: ${missing}`);
  if (sources) list.forEach((s) => { if (!Object.hasOwn(sources, s)) errors.push(`${w}: unknown source "${s}" (add it to data/sources.json)`); });
}

// How a note names a book: the author, perhaps the year, and a volume or a page, as in "Logan 1887 p.404",
// "Ray vol. 1 p.3", "Smith (1914), p. 395".
const BOOK_RE = /([A-Z][A-Za-z-]+(?: (?:and )?[A-Z][A-Za-z-]+)*)(?:,? \(?(\d{4})\)?)?,? (?:vol\. ?|pp?\. ?)\d/g;

/** The books of data/sources.json that a text names: { book, keys }. Several keys if it could be any of them. */
function namedBooks(text, sources) {
  if (!isStr(text)) return [];
  return [...text.matchAll(BOOK_RE)].flatMap(([, words, year = ""]) => {
    const book = words.replace(/^(See|In|From|For|Also|After|But|And) /, "");
    const name = book.toLowerCase().replace(/[^a-z]/g, "");
    const isIt = (key) => {
      if (book.endsWith("Imperial Gazetteer")) return key === "igi1909";
      if (book.endsWith("Indian Year Book")) return key.startsWith("iyb") && key.endsWith(year);
      const author = key.match(/^([a-z]+)\d{4}$/)?.[1];
      return author && key.endsWith(year) && (name.startsWith(author) || name.endsWith(author));
    };
    const keys = Object.keys(sources).filter(isIt);
    return keys.length ? [{ book, keys }] : [];
  });
}
/** One key for each book of data/sources.json that a text names. */
export const booksIn = (text, sources) => [...new Set(namedBooks(text, sources).map(({ keys }) => keys[0]))];

/** A book that a note names ("Logan 1887 p.404") must stand in the sources next to it ("logan1887"). */
function checkNamedBooks(note, list, sources, w, errors) {
  if (!sources || !Array.isArray(list)) return;
  for (const { book, keys } of namedBooks(note, sources)) {
    if (!keys.some((k) => list.includes(k))) errors.push(`${w}: the note names ${book}, so "sources" must list "${keys.join('" or "')}"`);
  }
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

// A capital should lie on its own state's land while it is the capital. The borders are only good to a few
// km, so a town within 0.07 degrees (about 7 km) of that land is fine too.
const AROUND = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [0.07 * Math.cos((k * Math.PI) / 4), 0.07 * Math.sin((k * Math.PI) / 4)]);
/** The text of a note without what stands in brackets, that is, without its references. */
const outside = (note) => { let s = note, was; do { was = s; s = s.replace(/\([^()]*\)/g, " "); } while (s !== was); return s.trim(); };

/** A page number, also in small Roman numerals: "p.449", "p.lxviii-lxx". */
export const PAGE = /\bpp?\.\s?(?:\d|[ivxlc]+\b)/;
/** Does the note name a page (or a law) for its border? "(for Diu: … p.449)" does not count: that page is about one town. */
export const hasPage = (note) => (note.match(/\((?:[^()]|\([^()]*\))*\)/g) ?? []).some((r) => !/^\(for /i.test(r) && (PAGE.test(r) || /\bAct \d{4}/.test(r)));

/** A note stands alone: it says something, does not break off, and names the person it is about. */
function checkNote(t, before, w, errors, warnings) {
  const said = outside(t.note);
  if (!/[a-z]/i.test(said)) errors.push(`${w}: "note" holds only a reference; say what this border shows`);
  if (/:\s*(\(|$)/.test(t.note)) errors.push(`${w}: "note" breaks off after a colon`);
  if (/^(He|His|She|Her)\b/.test(said)) warnings.push(`${w}: "note" begins with "${said.split(" ")[0]}"; name the person, every note is read alone`);
  if (before && before.note === t.note) warnings.push(`${w}: "note" is the same as that of the border before; say what changed`);
  if (t.confidence === "high" && !hasPage(t.note)) errors.push(`${w}: "high" confidence needs a page for this border in its note; "(for a town: …)" is not enough`);
  if (t.confidence !== "low" && t.to - t.from >= LONG) warnings.push(`${w}: no change in ${t.to - t.from} years usually means that nothing is recorded; mark it "low", or cut it where the sources begin`);
}

function checkCapitals(p, where, held, R, warnings) {
  (Array.isArray(p.capitals) ? p.capitals : []).forEach((c, k) => {
    if (!isObj(c) || !isInt(c.from) || !isInt(c.to) || !Array.isArray(c.coordinates)) return;
    const d = districtAt(c.coordinates, R);
    if (d < 0) return warnings.push(`${where} capital ${k} (${c.name}): not on any district of the map`);
    const heldUntil = (ds) => { // walk through the years the state does hold the land
      let year = c.from;
      for (const h of [...ds].flatMap((i) => held[i]).filter((h) => h.id === p.id).sort((a, b) => a.from - b.from)) if (h.from <= year) year = Math.max(year, h.to);
      return year;
    };
    let year = heldUntil([d]);
    if (year < c.to) {
      const [x, y] = c.coordinates;
      year = heldUntil(new Set([d, ...AROUND.map(([dx, dy]) => districtAt([x + dx, y + dy], R, 0)).filter((i) => i >= 0)]));
    }
    if (year < c.to) warnings.push(`${where} capital ${k} (${c.name}): ${p.id} does not hold ${R.districts[d].id} in ${year}`);
  });
}

// Two colours as an eye compares them: CIE L*a*b*, where about 2 is the smallest difference one can see.
const LAB = new Map();
function lab(hex) {
  if (!LAB.has(hex)) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92));
    const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089].map((v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116));
    LAB.set(hex, [116 * y - 16, 500 * (x - y), 200 * (y - z)]);
  }
  return LAB.get(hex);
}
const COLOR_MIN = 10;

/** Neighbours in the same year whose colours are hard to tell apart. */
function checkColors(held, polities, R, warnings) {
  const color = new Map(polities.filter(({ data: p }) => isObj(p) && COLOR_RE.test(p.color)).map(({ data: p }) => [p.id, lab(p.color)]));
  const { left, right } = sides(R), seen = new Set(), pairs = new Set();
  left.forEach((a, arc) => {
    const b = right[arc];
    if (a < 0 || b < 0 || a === b || seen.has(a < b ? `${a} ${b}` : `${b} ${a}`)) return;
    seen.add(a < b ? `${a} ${b}` : `${b} ${a}`);
    for (const h of held[a]) for (const g of held[b]) {
      if (h.id === g.id || h.from >= g.to || g.from >= h.to || !color.has(h.id) || !color.has(g.id)) continue;
      const pair = [h.id, g.id].sort().join(" and ");
      if (pairs.has(pair)) continue;
      pairs.add(pair);
      const d = Math.hypot(...color.get(h.id).map((v, i) => v - color.get(g.id)[i]));
      if (d < COLOR_MIN) warnings.push(`${pair} are neighbours in ${Math.max(h.from, g.from)}, and their colours look the same`);
    }
  });
}

/** Nobody can stand under a state that stands under them, however many steps the way round takes. */
function checkCircles(links, errors) {
  const above = Map.groupBy(links, (l) => l.under);
  const climb = (path, from, to, w) => {
    for (const l of above.get(path.at(-1)) ?? []) {
      const a = Math.max(from, l.from), b = Math.min(to, l.to);
      if (a >= b) continue;
      if (l.id === path[0]) errors.push(`${w}: a circle of overlords in ${a}: ${[...path, l.id].join(" under ")}`);
      else if (l.id > path[0] && !path.includes(l.id)) climb([...path, l.id], a, b, w);
    }
  };
  // each circle once, from the first of its states in the alphabet
  for (const l of links) if (l.id > l.under) climb([l.under, l.id], l.from, l.to, l.w);
}

export function validate({ polities, sources: list, events, regions: R, names = {}, broken = [] }) {
  const errors = [];
  const warnings = [];
  const ids = new Set();
  const held = R.districts.map(() => []);
  const spansById = new Map(); // id -> [[from, to], ...] of its territories
  const overlordLinks = []; // checked once every id is known
  const unread = new Set(); // states whose file cannot be read: nothing more is said about them

  for (const { file, parseError } of broken) errors.push(`${file}: not valid JSON (${parseError})`);
  if (!isObj(list)) errors.push(`data/sources.json: must be an object, { "key": { "citation": … } }`);
  const sources = isObj(list) && !broken.some((f) => f.file.endsWith("sources.json")) ? list : null;

  for (const { file: where, data: p, parseError } of polities) {
    if (parseError) { errors.push(`${where}: not valid JSON (${parseError})`); unread.add(basename(where, ".json")); continue; }
    if (!isObj(p)) { errors.push(`${where}: must hold one state, { "id": … }`); unread.add(basename(where, ".json")); continue; }
    checkFields(p, KEY_ORDER.polity, where, errors);
    if (!isStr(p.id) || !ID_RE.test(p.id)) errors.push(`${where}: "id" must be lowercase-with-dashes`);
    else {
      if (ids.has(p.id)) errors.push(`${where}: duplicate id "${p.id}"`);
      ids.add(p.id);
      if (basename(where, ".json") !== p.id) errors.push(`${where}: file name must match id ("${p.id}.json")`);
      if (p.id.length > ID_MAX) errors.push(`${where}: "id" has ${p.id.length} letters; ${ID_MAX} is the most`);
      if (NOT_ON_WINDOWS.test(p.id)) errors.push(`${where}: a file cannot be called "${p.id}" on Windows; use another id`);
    }
    checkHidden(p, where, errors);
    for (const n of [p, ...(Array.isArray(p.territories) ? p.territories.filter(isObj) : [])].flatMap((x) => [x.name, x.short_name])) {
      if (isStr(n) && !plainName(n)) errors.push(`${where}: the name "${n}" has letters that the map does not use; write it without accents (docs/POLICY.md)`);
    }
    if (!isStr(p.name)) errors.push(`${where}: missing "name"`);
    if (!isStr(p.short_name)) errors.push(`${where}: missing "short_name" (the map label, e.g. "Gupta")`);
    else if (p.short_name.length > SHORT_NAME_MAX) warnings.push(`${where}: "short_name" is ${p.short_name.length} characters; map labels should be ${SHORT_NAME_MAX} or fewer`);
    if (!isStr(p.color) || !COLOR_RE.test(p.color)) errors.push(`${where}: "color" must look like #a1b2c3`);
    if (p.wikipedia != null && !(isStr(p.wikipedia) && /^https:\/\//.test(p.wikipedia))) errors.push(`${where}: "wikipedia" must be an https URL`);
    if (p.wikidata == null) { if (p.wikipedia) warnings.push(`${where}: no "wikidata" id (like "Q11774"; the item of the state's Wikipedia article)`); }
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
          if (!isObj(o)) return errors.push(`${w}: must be an object, { "overlord": … }`);
          checkFields(o, KEY_ORDER.overlord, w, errors);
          if (!isStr(o.overlord)) errors.push(`${w}: missing "overlord" (the overlord state's id)`);
          else if (o.overlord === p.id) errors.push(`${w}: a state cannot be its own overlord`);
          if (!RELATION.includes(o.relation)) errors.push(`${w}: "relation" must be one of ${RELATION.join(", ")}`);
          if (o.note != null && !isStr(o.note)) errors.push(`${w}: "note" must be text`);
          checkSources(o.sources, sources, w, "every overlord period needs at least one source", errors);
          checkNamedBooks(o.note, o.sources, sources, w, errors);
          if (checkYears(o, w, errors)) {
            periods.push([o.from, o.to, k]);
            if (isStr(o.overlord)) overlordLinks.push({ w, under: p.id, id: o.overlord, from: o.from, to: o.to });
            if (Array.isArray(p.territories) && !p.territories.some((t) => t?.from < o.to && o.from < t?.to)) warnings.push(`${w}: ${p.id} has no territory in these years`);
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
      if (!isObj(c)) return errors.push(`${w}: must be an object, { "name": … }`);
      checkFields(c, KEY_ORDER.capital, w, errors);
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
      if (!isObj(t)) return errors.push(`${where} territory ${k}: must be an object, { "from": … }`);
      const w = `${where} territory ${k} (${t.from}..${t.to})`;
      checkFields(t, [...KEY_ORDER.territory, "geometry"], w, errors);
      if (checkYears(t, w, errors)) spans.push([t.from, t.to, k]);
      if (!CONFIDENCE.includes(t.confidence)) errors.push(`${w}: "confidence" must be one of ${CONFIDENCE.join(", ")}`);
      if (!STATUS.includes(t.status)) errors.push(`${w}: "status" must be one of ${STATUS.join(", ")}`);
      if (!isStr(t.note)) errors.push(`${w}: missing "note" (what this border shows, and the page of the book that says so)`);
      if (t.name != null && !isStr(t.name)) errors.push(`${w}: "name" (optional: another name in these years) must be text`);
      if (t.short_name != null && !isStr(t.short_name)) errors.push(`${w}: "short_name" (optional: another map label in these years) must be text`);
      else if (t.short_name?.length > SHORT_NAME_MAX) warnings.push(`${w}: "short_name" is ${t.short_name.length} characters; map labels should be ${SHORT_NAME_MAX} or fewer`);
      if (t.method != null && !isStr(t.method)) errors.push(`${w}: "method" must be text, e.g. "drawn from located places"`);
      checkPrecision(t.date_precision, w, errors);
      for (const key of ["begin_change", "end_change"]) {
        if (t[key] != null && !CHANGE.includes(t[key])) errors.push(`${w}: "${key}" must be one of ${CHANGE.join(", ")}`);
      }
      checkSources(t.sources, sources, w, "every border needs at least one source", errors);
      checkNamedBooks(t.note, t.sources, sources, w, errors);
      if (isStr(t.note)) checkNote(t, p.territories.find((x) => x?.to === t.from), w, errors, warnings);
      if (Array.isArray(t.sources) && t.sources.length && t.confidence !== "low" && t.sources.every((s) => s === "wikipedia")) {
        errors.push(`${w}: a border that rests on Wikipedia alone is "low" confidence until a better source is added (CONTENT_POLICY.md)`);
      }
      // A book cannot tell what came after it. (An Act is printed a year or two before it takes effect.)
      const books = (Array.isArray(t.sources) ? t.sources : []).filter((s) => s !== "wikipedia").map(printed), newest = Math.max(...books);
      if (books.length && books.every(Boolean) && newest + 2 < t.from && t.confidence !== "low") errors.push(`${w}: its newest book is from ${newest}, so it cannot tell of ${t.from}; name a later source, or mark the border "low"`);
      if (t.geometry) errors.push(`${w}: borders are lists of districts now ("regions"), not "geometry"`);
      const { set, problems } = expand(t.regions, R);
      for (const x of problems) errors.push(`${w}: "regions": ${x}`);
      for (const i of set) {
        const d = R.districts[i];
        if (d.empty != null && t.to > d.empty) errors.push(`${w}: ${d.id} stays empty from ${d.empty} on (the frontier rule in docs/POLICY.md)`);
        if (d.not?.[p.id] != null && t.to > d.not[p.id]) errors.push(`${w}: ${d.id} may not be shown as ${p.id} from ${d.not[p.id]} on (the frontier rule in docs/POLICY.md)`);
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
  checkColors(held, polities, R, warnings);
  checkCircles(overlordLinks, errors);
  for (const { file, data: p } of polities) if (isObj(p)) checkCapitals(p, file, held, R, warnings);

  for (const { w, id, from, to } of overlordLinks) {
    if (unread.has(id)) continue;
    if (!ids.has(id)) { errors.push(`${w}: unknown overlord "${id}"`); continue; }
    const own = spansById.get(id) || [];
    let year = from;
    while (year < to) { const span = own.find(([a, b]) => a <= year && year < b); if (!span) break; year = span[1]; }
    if (year < to) warnings.push(`${w}: the overlord ${id} has no territory in ${year}`);
  }

  checkHidden(sources, "data/sources.json", errors);
  checkHidden(events, "data/events.json", errors);
  for (const [key, s] of Object.entries(sources ?? {})) {
    const w = `data/sources.json "${key}"`;
    if (!isObj(s)) { errors.push(`${w}: must be an object, { "citation": …, "url": … }`); continue; }
    checkFields(s, KEY_ORDER.source, w, errors);
    if (!isStr(s.citation)) errors.push(`${w}: missing "citation"`);
    // The site turns this into a link, so only https (never javascript: or http:).
    const https = (u) => isStr(u) && /^https:\/\//.test(u);
    if (s.url != null && !https(s.url)) errors.push(`${w}: "url" must be an https URL or null`);
    if (s.volumes != null && !(isObj(s.volumes) && Object.values(s.volumes).every(https))) errors.push(`${w}: "volumes" must be { "1": "https://…", "2": "https://…" }`);
  }

  for (const [id, today] of Object.entries(names)) {
    const w = `data/regions/names.json "${id}"`;
    if (!R.index.has(id)) errors.push(`${w}: no piece of land has this id`);
    if (!Array.isArray(today) || !today.length || !today.every(isStr)) errors.push(`${w}: must be a list of names, ["Mumbai"]`);
  }

  const told = new Map(); // an event's year and words -> where it stands
  if (!Array.isArray(events)) errors.push(`data/events.json: must be a list`);
  else events.forEach((e, k) => {
    const w = `data/events.json item ${k}`;
    if (!isObj(e)) return errors.push(`${w}: must be an object, { "year": …, "text": … }`);
    checkFields(e, KEY_ORDER.event, w, errors);
    if (!isInt(e.year) || e.year < FIRST_YEAR || e.year > LAST_YEAR) errors.push(`${w}: "year" must be a whole year from ${FIRST_YEAR} to ${LAST_YEAR}`);
    if (e.date_precision != null && e.date_precision !== "circa") errors.push(`${w}: "date_precision" of an event is "circa" (shown as "c. 750") or left out`);
    if (!isStr(e.text)) errors.push(`${w}: missing "text"`);
    else if (e.text.length > EVENT_MAX) warnings.push(`${w}: "text" is ${e.text.length} characters; keep it under ${EVENT_MAX}`);
    const key = `${e.year} ${e.text}`;
    if (told.has(key)) errors.push(`${w}: the same event as item ${told.get(key)}`);
    told.set(key, k);
    if (e.polities != null && !Array.isArray(e.polities)) errors.push(`${w}: "polities" must be a list of ids`);
    else (e.polities ?? []).forEach((id) => { if (!ids.has(id) && !unread.has(id)) errors.push(`${w}: unknown polity "${id}"`); });
  });

  return { errors, warnings };
}
