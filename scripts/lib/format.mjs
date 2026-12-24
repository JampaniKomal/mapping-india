// One layout for every data file, so that an edit (by hand or by the editor) changes only the lines
// it touches, and two people's edits to one file merge cleanly.
//   - 2-space JSON, LF line endings, one newline at the end;
//   - any array of plain numbers on one line: [73.6, 15.8];
//   - a border's districts in the map's order, whole regions by name: "malwa nimar -mandu";
//   - keys in a fixed order for each kind of object (KEY_ORDER); keys we don't know keep their own
//     order, after the known ones;
//   - other values are never changed: numbers print as JavaScript prints them (74, not 74.0).
// No Node imports, so the editor in the site can use it too.
import { compress, expand } from "./regions.mjs";

export const KEY_ORDER = {
  polity: ["id", "name", "short_name", "color", "wikipedia", "wikidata", "summary", "overlords", "capitals", "territories"],
  capital: ["name", "coordinates", "from", "to"],
  overlord: ["overlord", "relation", "from", "to", "note", "sources"],
  territory: ["from", "to", "date_precision", "begin_change", "end_change", "name", "short_name", "confidence", "note", "method", "sources", "status", "regions"],
  event: ["year", "date_precision", "text", "polities"],
  source: ["citation", "url", "volumes"],
};

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

function ordered(obj, order) {
  if (!isObj(obj)) return obj;
  const out = {};
  for (const k of order) if (k in obj) out[k] = obj[k];
  for (const k of Object.keys(obj)) if (!(k in out)) out[k] = obj[k];
  return out;
}

const each = (list, fn) => (Array.isArray(list) ? list.map(fn) : list);

// A border's districts in one fixed order and in the fewest words. Left alone if something is wrong with
// them, for the data check to report.
function tidyRegions(words, R) {
  const { set, problems } = expand(words, R);
  return problems.some((p) => !p.endsWith("is there twice")) ? words : compress(set, R);
}

// Put the keys of a known kind of file in order. kind: "polity" | "events" | "sources" | "other".
// R: the map of districts (readRegions), to put each border's districts in order too.
export function orderKeys(value, kind, R) {
  if (kind === "events") return each(value, (e) => ordered(e, KEY_ORDER.event));
  if (kind === "sources") {
    if (!isObj(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([k, s]) => [k, ordered(s, KEY_ORDER.source)]));
  }
  if (kind !== "polity" || !isObj(value)) return value;
  const p = ordered(value, KEY_ORDER.polity);
  if ("overlords" in p) p.overlords = each(p.overlords, (o) => ordered(o, KEY_ORDER.overlord));
  if ("capitals" in p) p.capitals = each(p.capitals, (c) => ordered(c, KEY_ORDER.capital));
  if ("territories" in p) {
    p.territories = each(p.territories, (t) => {
      const o = ordered(t, KEY_ORDER.territory);
      if (R && isObj(o) && typeof o.regions === "string") o.regions = tidyRegions(o.regions, R);
      return o;
    });
  }
  return p;
}

function print(v, indent) {
  if (Array.isArray(v)) {
    if (v.length === 0) return "[]";
    if (v.every((x) => typeof x === "number")) return `[${v.join(", ")}]`;
    const pad = indent + "  ";
    return `[\n${v.map((x) => pad + print(x, pad)).join(",\n")}\n${indent}]`;
  }
  if (isObj(v)) {
    const keys = Object.keys(v).filter((k) => v[k] !== undefined);
    if (keys.length === 0) return "{}";
    const pad = indent + "  ";
    return `{\n${keys.map((k) => `${pad}${JSON.stringify(k)}: ${print(v[k], pad)}`).join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(v);
}

// The text a data file should contain.
export function formatData(value, kind = "other", R = null) {
  return print(orderKeys(value, kind, R), "") + "\n";
}

// Which kind of file a repo path is (forward or back slashes).
export function kindOf(path) {
  const p = path.replace(/\\/g, "/");
  const name = p.slice(p.lastIndexOf("/") + 1);
  if (name === "events.json") return "events";
  if (name === "sources.json") return "sources";
  if (/(^|\/)data\/polities\/[^/]+\.json$/.test(p)) return "polity";
  return "other";
}
