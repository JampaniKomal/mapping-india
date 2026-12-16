// Spike 4 (PLAN step 1.3): clean the borders of every time slice with mapshaper, on the e0 drafts.
//   node spikes/cleanup/run.mjs [--gap 10] [--only 615]
//   --gap: gap width in km (default 10); --only: run just the slice holding that year, as a trial;
//   --densify: add a point every N km along the drawn borders first (default half the gap width; 0 = off)
//
// Reads data/staging/e0 and never changes it. Writes into spikes/cleanup/:
//   results.json  pass or fail for each check
//   REPORT.md     every overlap and gap, and what the cleanup did with it
//   out/          the cleaned slices as GeoJSON and a before/after SVG per slice (git-ignored)
//
// A slice is a span of years in which the same borders are in force. For each one:
//   1. every border is clipped to land (done once for all slices);
//   2. mapshaper -mosaic cuts the slice into pieces, and lists every piece two or more states claim;
//   3. mapshaper -sort puts the states in priority order, then -clean overlap-rule=max-id gives each
//      overlap to the state that comes last, fills gaps narrower than the gap width, and
//      (close-outer-gaps) first shuts thin cracks that open onto the sea or onto unclaimed land;
//   4. turf checks the result without mapshaper: no overlaps left, no thin gaps left, and every
//      change to every state is explained by a line in the report.
//
// The priority rule: a reviewed border beats a draft; then higher confidence wins; then the smaller
// state wins, so that a big state's loose outline does not swallow a small neighbour.
import mapshaper from "mapshaper";
import * as turf from "@turf/turf";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { loadData, validate } from "../../scripts/lib/validate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const args = process.argv.slice(2);
const GAP_KM = args.includes("--gap") ? Number(args[args.indexOf("--gap") + 1]) : 10;
const LARGE_KM2 = 1500; // AUTHORING_BRIEF.md: no overlap above this; bigger ones need a border redrawn
const DUST_KM2 = 1; // smaller pieces are rounding noise, not fixes
// close-outer-gaps only starts where two borders have points within the gap width of each other.
// Drafts have a point every 100+ km inland, so add points along the straight lines the map draws
// (rhumb lines are straight on the web map), which changes no shape.
const DENSIFY_KM = args.includes("--densify") ? Number(args[args.indexOf("--densify") + 1]) : GAP_KM / 2;
mkdirSync(join(here, "out"), { recursive: true });

const results = {};
const ok = (name, pass, info = "") => {
  results[name] = { pass, info };
  console.log(`${pass ? "PASS" : "FAIL"}  ${name}  ${info}`);
};
const km2 = (f) => turf.area(f) / 1e6;
const fmt = (n) => Math.round(n).toLocaleString("en-US");
const where = (f) => turf.centroid(f).geometry.coordinates.map((n) => n.toFixed(1)).join(", ");
const overlapsBox = (a, b) => !(a[0] > b[2] || a[2] < b[0] || a[1] > b[3] || a[3] < b[1]);
const inter = (a, b) => (overlapsBox(turf.bbox(a), turf.bbox(b)) ? turf.intersect(turf.featureCollection([a, b])) : null);

// Run mapshaper in memory: named GeoJSON inputs in, parsed outputs back.
async function ms(cmd, files) {
  const out = await mapshaper.applyCommands(`${cmd} -quiet`, files);
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, k.endsWith(".json") ? JSON.parse(v) : String(v)]));
}

// --- The priority rule -------------------------------------------------------------------------
const CONF = { low: 1, medium: 2, high: 3 };
const rank = (p) => (p.status === "reviewed" ? 10 : 0) + CONF[p.confidence];
const sortKey = (p) => rank(p) * 1e8 - p.area_km2; // ascending sort: the last feature wins
const ruleWinner = (cands) => cands.reduce((a, b) => (sortKey(b) > sortKey(a) ? b : a));
function why(w, cands) {
  const others = cands.filter((c) => c !== w);
  if (others.every((o) => w.status === "reviewed" && o.status !== "reviewed")) return "reviewed beats draft";
  if (others.every((o) => rank(w) > rank(o))) return `${w.confidence} confidence beats ${others.map((o) => o.confidence).join(", ")}`;
  return "same confidence; the smaller state wins";
}

// --- Check 1: does overlap-rule=max-id follow the sorted order? ---------------------------------
// Two overlapping squares, fed in both orders, with each square ranked higher in turn.
{
  const sq = (x0, y0, x1, y1, polity, key) => turf.polygon([[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]], { polity, key });
  const winner = async (feats) => {
    const { "out.json": out } = await ms("-i in.json -sort key ascending -clean overlap-rule=max-id -o out.json", { "in.json": turf.featureCollection(feats) });
    return out.features.filter((f) => turf.booleanPointInPolygon([72.5, 12.5], f)).map((f) => f.properties.polity).join("+");
  };
  const rows = [];
  for (const [ka, kb] of [[2, 1], [1, 2]]) {
    const a = sq(70, 10, 73, 13, "a", ka), b = sq(72, 12, 74, 14, "b", kb); // a is the bigger square
    rows.push({ want: ka > kb ? "a" : "b", got: [await winner([a, b]), await winner([b, a])] });
  }
  ok("overlap-rule=max-id follows the sorted order", rows.every((r) => r.got.every((g) => g === r.want)),
    rows.map((r) => `${r.want} ranked higher: ${r.got.join(" and ")} won (both input orders)`).join("; "));
}

// --- Load e0 and clip every border to land ----------------------------------------------------
const data = loadData(root, { staging: ["e0"] });
const { errors } = validate(data);
if (errors.length) {
  for (const e of errors) console.error(`ERROR: ${e}`);
  process.exit(1);
}
const land = JSON.parse(readFileSync(join(root, "data", "basemap", "land.geojson"), "utf8"));
for (const l of land.features) l.bbox = turf.bbox(l);
const polity = new Map(data.polities.map(({ data: p }) => [p.id, p]));
const drawn = [];
for (const p of polity.values()) {
  for (const t of p.territories) {
    drawn.push(turf.feature(t.geometry, { polity: p.id, from: t.from, to: t.to, confidence: t.confidence, status: t.status, color: p.color }));
  }
}
const { "out.json": clippedFC } = await ms(`-i drawn.json ${DENSIFY_KM > 0 ? `-densify interval=${DENSIFY_KM}km rhumb` : ""} -clip land.json -o out.json`, { "drawn.json": turf.featureCollection(drawn), "land.json": land });
const clipped = clippedFC.features.filter((f) => f.geometry);
if (clipped.length !== drawn.length) console.warn(`warning: ${drawn.length - clipped.length} border(s) lie entirely at sea`);
for (const f of clipped) {
  f.properties.area_km2 = km2(f);
  f.properties.key = sortKey(f.properties);
}

const years = [...new Set(clipped.flatMap((f) => [f.properties.from, f.properties.to]))].sort((a, b) => a - b);
const only = args.includes("--only") ? Number(args[args.indexOf("--only") + 1]) : null; // one slice, for a quick trial
const slices = years.slice(0, -1).map((from, i) => ({ from, to: years[i + 1] })).filter((s) => only == null || (s.from <= only && only < s.to));

// The nearest capital to a point, among the states claiming it (a second opinion on each overlap).
function nearestCapital(ids, pt, year) {
  let best = null;
  for (const id of ids) {
    for (const c of polity.get(id).capitals || []) {
      if (!(c.from <= year && year < c.to)) continue;
      const d = turf.distance(pt, c.coordinates);
      if (!best || d < best.km) best = { id, km: d };
    }
  }
  return best;
}

// Land that no state covers but that lies in a crack narrower than the gap width: grow the covered
// area by half the width, shrink it back, and keep what was added (a "closing"). Pieces shorter than
// the gap width are the corners of the outline, not cracks, so they are left out.
function thinCracks(U) {
  const r = GAP_KM / 2;
  const s = turf.simplify(U, { tolerance: 0.003 }); // ~300 m, only to make the buffers fast
  const closed = turf.buffer(turf.buffer(s, r, { units: "kilometers" }), -r, { units: "kilometers" });
  const added = closed && turf.difference(turf.featureCollection([closed, s]));
  if (!added) return [];
  const out = [];
  for (const l of land.features) {
    const x = inter(added, l);
    if (!x) continue;
    for (const part of turf.flatten(x).features) {
      const lengthKm = turf.length(turf.polygonToLine(part)) / 2;
      if (km2(part) >= DUST_KM2 && lengthKm >= GAP_KM) out.push(part);
    }
  }
  return out;
}

// --- Clean each slice -------------------------------------------------------------------------
const report = [];
let msTotal = 0;
for (const s of slices) {
  const act = clipped.filter((f) => f.properties.from <= s.from && s.from < f.properties.to);
  const byId = new Map(act.map((f) => [f.properties.polity, f.properties]));
  const t0 = performance.now();
  const out = await ms(
    `-i slice.json -mosaic calc='n=count(), ids=collect(polity)' + name=pieces -o pieces.json target=pieces ` +
      `-sort key ascending target=slice ` +
      `-clean overlap-rule=max-id gap-width=${GAP_KM}km close-outer-gaps target=slice -o clean.json target=slice`,
    { "slice.json": turf.featureCollection(act) },
  );
  const tookMs = performance.now() - t0;
  msTotal += tookMs;
  const clean = out["clean.json"].features.filter((f) => f.geometry);
  const cleanById = new Map(clean.map((f) => [f.properties.polity, f]));
  const share = (piece, id) => {
    const f = cleanById.get(id);
    const x = f && inter(piece, f);
    return x ? km2(x) : 0;
  };
  const rec = { ...s, states: act.length, ms: Math.round(tookMs), overlaps: [], gaps: [], lost: [], cracksBefore: 0, cracks: [], vanished: [], unexplained: [], overlapLeft: 0 };
  const lostKm2 = new Map(), gainedKm2 = new Map();

  // Overlaps: who did the rule pick, and who got the piece?
  for (const piece of out["pieces.json"].features.filter((f) => f.properties.n > 1)) {
    const area = km2(piece);
    const cands = piece.properties.ids.map((id) => byId.get(id));
    const want = ruleWinner(cands);
    const got = cands.map((c) => ({ id: c.polity, km2: share(piece, c.polity) })).sort((a, b) => b.km2 - a.km2);
    for (const c of cands) lostKm2.set(c.polity, (lostKm2.get(c.polity) || 0) + area - (got.find((g) => g.id === c.polity)?.km2 || 0));
    if (area < DUST_KM2) continue;
    const cap = nearestCapital(piece.properties.ids, turf.centroid(piece), s.from);
    rec.overlaps.push({
      ids: piece.properties.ids.slice().sort(), km2: area, at: where(piece), want: want.polity, why: why(want, cands),
      got: got[0].id, gotShare: got[0].km2 / area, capital: cap?.id ?? null,
    });
  }

  // Gaps: land covered after the cleanup that no state covered before.
  const Ub = turf.union(turf.featureCollection(act));
  const Ua = clean.length > 1 ? turf.union(turf.featureCollection(clean)) : clean[0];
  const gained = turf.difference(turf.featureCollection([Ua, Ub]));
  for (const g of gained ? turf.flatten(gained).features : []) {
    const owners = clean.map((f) => ({ id: f.properties.polity, km2: share(g, f.properties.polity) })).filter((o) => o.km2 > 0).sort((a, b) => b.km2 - a.km2);
    for (const o of owners) gainedKm2.set(o.id, (gainedKm2.get(o.id) || 0) + o.km2);
    const area = km2(g);
    if (area >= DUST_KM2) rec.gaps.push({ km2: area, at: where(g), owners });
  }
  // Land covered before but not after (should only happen if a state vanished).
  const lost = turf.difference(turf.featureCollection([Ub, Ua]));
  for (const l of lost ? turf.flatten(lost).features : []) if (km2(l) >= DUST_KM2) rec.lost.push({ km2: km2(l), at: where(l) });

  // Independent checks with turf.
  rec.vanished = act.map((f) => f.properties.polity).filter((id) => !cleanById.has(id));
  for (let i = 0; i < clean.length; i++) {
    for (let j = i + 1; j < clean.length; j++) {
      const x = inter(clean[i], clean[j]);
      if (x) rec.overlapLeft += km2(x);
    }
  }
  rec.cracksBefore = thinCracks(Ub).reduce((n, c) => n + km2(c), 0);
  const crackPolys = thinCracks(Ua);
  rec.cracks = crackPolys.map((c) => ({
    km2: km2(c), at: where(c),
    next: clean.filter((f) => inter(turf.buffer(c, 1, { units: "kilometers" }), f)).map((f) => f.properties.polity),
  }));
  // Every state's change in area must be explained by the overlaps it lost and the gaps it gained.
  for (const f of act) {
    const id = f.properties.polity;
    const after = cleanById.has(id) ? km2(cleanById.get(id)) : 0;
    const expected = f.properties.area_km2 - (lostKm2.get(id) || 0) + (gainedKm2.get(id) || 0);
    const diff = after - expected;
    if (Math.abs(diff) > Math.max(DUST_KM2, f.properties.area_km2 * 1e-4)) rec.unexplained.push({ id, km2: diff });
  }
  writeFileSync(join(here, "out", `${s.from}-${s.to}.json`), JSON.stringify(out["clean.json"]));
  writeFileSync(join(here, "out", `${s.from}-${s.to}.before.json`), JSON.stringify(turf.featureCollection(act)));
  writeFileSync(join(here, "out", `${s.from}-${s.to}.cracks.json`), JSON.stringify(turf.featureCollection(crackPolys)));

  // Before/after picture: drawn borders with overlaps in red and filled gaps in black, then the
  // result, with the thin cracks still open in magenta.
  const pieces = turf.featureCollection(out["pieces.json"].features.filter((f) => f.properties.n > 1));
  const filled = turf.featureCollection(gained ? turf.flatten(gained).features : []);
  const box = turf.bbox(turf.buffer(Ub, 50, { units: "kilometers" }));
  const svg = await ms(
    `-i land.json before.json pieces.json filled.json after.json cracks.json combine-files ` +
      `-clip bbox=${box.join(",")} target=land -proj merc target=* ` +
      `-style fill='#e8e4dc' stroke='#b8b2a6' target=land ` +
      `-style fill=color fill-opacity=0.45 stroke=color stroke-width=0.6 target=before ` +
      `-style fill='#d22' fill-opacity=0.8 stroke='#d22' stroke-width=0.4 target=pieces ` +
      `-style fill='#111' stroke='#111' stroke-width=0.4 target=filled ` +
      `-style fill='none' stroke='#222' stroke-width=0.5 target=after ` +
      `-style fill='#e0f' stroke='#e0f' stroke-width=0.8 target=cracks ` +
      `-o out.svg target=land,before,pieces,filled,after,cracks width=900`,
    { "land.json": land, "before.json": turf.featureCollection(act), "pieces.json": pieces, "filled.json": filled, "after.json": out["clean.json"], "cracks.json": turf.featureCollection(crackPolys) },
  );
  writeFileSync(join(here, "out", `${s.from}-${s.to}.svg`), svg["out.svg"]);

  report.push(rec);
  console.log(`${s.from}..${s.to}: ${act.length} states, ${rec.overlaps.length} overlaps, ${rec.gaps.length} gaps filled, ` +
    `thin cracks ${fmt(rec.cracksBefore)} -> ${fmt(rec.cracks.reduce((n, c) => n + c.km2, 0))} km2, ${rec.ms} ms`);
}

// --- Checks -----------------------------------------------------------------------------------
const all = (k) => report.flatMap((r) => r[k].map((x) => ({ ...x, from: r.from, to: r.to })));
const overlaps = all("overlaps"), gaps = all("gaps"), cracks = all("cracks"), unexplained = all("unexplained"), lostLand = all("lost");
const wrong = overlaps.filter((o) => o.got !== o.want || o.gotShare < 0.99);
ok("every overlap goes to the state the rule picks", wrong.length === 0,
  `${overlaps.length} overlap pieces in ${report.length} slices; ${wrong.length} went elsewhere`);
const cv = overlaps.filter((o) => o.ids.join() === "chalukya,vishnukundina");
ok("chalukya × vishnukundina goes to chalukya (medium confidence beats low)", cv.length > 0 && cv.every((o) => o.got === "chalukya" && o.gotShare >= 0.99),
  cv.map((o) => `${o.from}..${o.to}: ${fmt(o.km2)} km² to ${o.got} (${(o.gotShare * 100).toFixed(1)}%)`).join("; ") || "pair not found");
const maxLeft = Math.max(...report.map((r) => r.overlapLeft));
ok("no overlaps left (checked with turf)", maxLeft < 0.5, `largest total overlap left in a slice: ${maxLeft.toFixed(3)} km²`);
ok(`no gaps narrower than ${GAP_KM} km left on land (checked with turf)`, cracks.length === 0,
  `thin cracks before cleanup: ${fmt(report.reduce((n, r) => n + r.cracksBefore, 0))} km² summed over slices; after: ${cracks.length} pieces, ${fmt(cracks.reduce((n, c) => n + c.km2, 0))} km²`);
const vanished = report.filter((r) => r.vanished.length);
ok("every state is still on the map", vanished.length === 0,
  vanished.map((r) => `${r.from}..${r.to}: ${r.vanished.join(", ")}`).join("; ") || "none vanished");
ok("the report explains every change", unexplained.length === 0 && lostLand.length === 0,
  `${unexplained.length} state-slices changed by more than the report explains; ${lostLand.length} pieces of land lost`);
ok("fast enough for every build", msTotal / report.length < 1000,
  `mapshaper: ${fmt(msTotal)} ms for ${report.length} slices (${fmt(msTotal / report.length)} ms each)`);
writeFileSync(join(here, "results.json"), JSON.stringify(results, null, 2) + "\n");

// --- REPORT.md --------------------------------------------------------------------------------
// The same fix often repeats over many slices; show it once, with the years it covers.
function group(rows, key) {
  const out = [];
  for (const r of rows) {
    const last = out.findLast((o) => o.k === key(r));
    if (last && last.to === r.from) last.to = r.to;
    else out.push({ ...r, k: key(r) });
  }
  return out;
}
const years_ = (r) => `${r.from}–${r.to}`;
const ov = group(overlaps, (o) => `${o.ids}|${o.got}|${o.at}|${Math.round(o.km2)}`);
const gp = group(gaps, (g) => `${g.owners.map((o) => o.id)}|${g.at}|${Math.round(g.km2)}`);
const owners = (g) => g.owners.map((o) => (g.owners.length > 1 ? `${o.id} ${Math.round((o.km2 / g.km2) * 100)}%` : o.id)).join(", ");
const capAgrees = ov.filter((o) => o.capital === o.got).length;
const lines = [
  `# Spike 4: border cleanup report (e0 drafts, gap width ${GAP_KM} km)`,
  "",
  `Made by \`node spikes/cleanup/run.mjs\` on ${new Date().toISOString().slice(0, 10)}. It reads \`data/staging/e0\` and changes nothing there.`,
  "",
  `**The rule.** Where two states claim the same land, a reviewed border beats a draft, then higher confidence wins, then the smaller state wins. Gaps narrower than ${GAP_KM} km between states are filled; the neighbour with the longest shared edge gets the gap.`,
  "",
  "## Checks",
  "",
  "| Check | Result | Detail |",
  "|---|---|---|",
  ...Object.entries(results).map(([k, v]) => `| ${k} | ${v.pass ? "PASS" : "**FAIL**"} | ${v.info} |`),
  "",
  `## For a person to fix in the data`,
  "",
  `The cleanup decides these for now, but they are too big to be drawing noise. Each needs a border redrawn (the authoring brief allows no overlap above ${fmt(LARGE_KM2)} km²).`,
  "",
  "| Years | States | Size (km²) | Around (lon, lat) | Given to | Why |",
  "|---|---|---|---|---|---|",
  ...ov.filter((o) => o.km2 >= LARGE_KM2).map((o) => `| ${years_(o)} | ${o.ids.join(" × ")} | ${fmt(o.km2)} | ${o.at} | ${o.got} | ${o.why} |`),
  "",
  ...(cracks.length ? ["Thin cracks the cleanup could not close:", "", "| Years | Size (km²) | Around (lon, lat) | Between |", "|---|---|---|---|",
    ...group(cracks, (c) => `${c.at}|${Math.round(c.km2)}`).map((c) => `| ${years_(c)} | ${fmt(c.km2)} | ${c.at} | ${c.next.join(", ")} |`), ""] : []),
  `## Every overlap (${ov.length}, repeats over consecutive slices shown once)`,
  "",
  `"Nearer capital" is a second opinion: the claimant whose capital is closest to the overlap. It agrees with the rule in ${capAgrees} of ${ov.filter((o) => o.capital).length} cases.`,
  "",
  "| Years | States | Size (km²) | Around (lon, lat) | Given to | Why | Nearer capital |",
  "|---|---|---|---|---|---|---|",
  ...ov.map((o) => `| ${years_(o)} | ${o.ids.join(" × ")} | ${fmt(o.km2)} | ${o.at} | ${o.got} | ${o.why} | ${o.capital ?? "–"} |`),
  "",
  `## Every gap filled (${gp.length}, repeats shown once)`,
  "",
  "| Years | Size (km²) | Around (lon, lat) | Given to |",
  "|---|---|---|---|",
  ...gp.map((g) => `| ${years_(g)} | ${fmt(g.km2)} | ${g.at} | ${owners(g)} |`),
  "",
  "## Slice by slice",
  "",
  `| Years | States | Overlaps (km²) | Gaps filled (km²) | Thin cracks before → after (km²) | mapshaper (ms) |`,
  "|---|---|---|---|---|---|",
  ...report.map((r) => `| ${r.from}–${r.to} | ${r.states} | ${fmt(r.overlaps.reduce((n, o) => n + o.km2, 0))} | ${fmt(r.gaps.reduce((n, g) => n + g.km2, 0))} | ${fmt(r.cracksBefore)} → ${fmt(r.cracks.reduce((n, c) => n + c.km2, 0))} | ${r.ms} |`),
  "",
];
writeFileSync(join(here, "REPORT.md"), lines.join("\n"));
console.log(`\nWrote spikes/cleanup/REPORT.md and results.json; pictures in spikes/cleanup/out/`);
