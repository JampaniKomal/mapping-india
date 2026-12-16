// Spike 2: can contributors edit borders in the browser with Terra Draw on MapLibre 6?
// Shows the e0 states active in one year. Pick one, drag its vertices (they snap to the
// neighbours' borders), add/delete vertices, undo/redo, or draw a new polygon. "Save" turns
// the result back into our per-state JSON file (what the issue form / PR would carry).
import * as maplibregl from "/node_modules/maplibre-gl/dist/maplibre-gl.mjs";
import {
  TerraDraw, TerraDrawSelectMode, TerraDrawPolygonMode, TerraDrawRenderMode,
  TerraDrawSessionUndoRedo, TerraDrawModeUndoRedo, TerraDrawUndoRedoKeyboardShortcuts,
} from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";

const PREC = 4; // decimals kept in saved files (~11 m)
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const [atlas, land] = await Promise.all([
  fetch("/site/data/atlas-e0.json").then((r) => r.json()),
  fetch("/data/basemap/land.geojson").then((r) => r.json()),
]);
const P = Object.fromEntries(atlas.polities.map((p) => [p.id, p]));
// Edit the SOURCE files (unclipped, what contributors change), not the land-clipped build output,
// which has MultiPolygons that Terra Draw cannot edit.
const docs = await Promise.all(atlas.polities.map((p) => fetch(`/data/staging/e0/${p.id}.json`).then((r) => r.json())));
const T = []; // feature id = "t" + index into this array
for (const d of docs) for (const t of d.territories) {
  // a MultiPolygon would be split into one editable feature per part (none in e0 today)
  if (t.geometry.type === "Polygon") T.push({ ...t, polity: d.id });
  else for (const [k, c] of t.geometry.coordinates.entries()) T.push({ ...t, polity: d.id, part: k, geometry: { type: "Polygon", coordinates: c } });
}
const geom = new Map(); // id -> edited geometry (overrides the atlas)
let year = Number(params.get("year")) || 600;
let editId = null; // territory currently in edit mode
let newCount = 0;

const tid = (i) => `t${i}`;
const idx = (id) => Number(id.slice(1));
const activeIds = () => T.map((t, i) => (t.from <= year && year < t.to ? tid(i) : null)).filter(Boolean);
const geometryOf = (id) => geom.get(id) || T[idx(id)].geometry;
const featureOf = (id, mode) => ({
  type: "Feature", id, geometry: structuredClone(geometryOf(id)),
  properties: { mode, polity: T[idx(id)].polity },
});

const map = new maplibregl.Map({
  container: "map",
  bounds: innerWidth / innerHeight < 0.8 ? [[70, 6], [90, 35]] : [[61, 5], [97, 36.5]],
  fitBoundsOptions: { padding: 20 },
  renderWorldCopies: false,
  style: {
    version: 8,
    sources: { land: { type: "geojson", data: land }, pick: { type: "geojson", data: { type: "FeatureCollection", features: [] } } },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": "#c9d8de" } },
      { id: "land", type: "fill", source: "land", paint: { "fill-color": "#efe8d8" } },
      { id: "coast", type: "line", source: "land", paint: { "line-color": "#93a9b1", "line-width": 0.7 } },
      { id: "pick", type: "fill", source: "pick", paint: { "fill-opacity": 0 } }, // invisible, for clicking
    ],
  },
});
await new Promise((r) => map.on("load", r));

const color = (f) => P[f.properties.polity]?.color || "#888888";
const draw = new TerraDraw({
  adapter: new TerraDrawMapLibreGLAdapter({ map, coordinatePrecision: 9 }),
  idStrategy: { isValidId: (id) => typeof id === "string", getId: () => `n${++newCount}` },
  modes: [
    new TerraDrawRenderMode({
      modeName: "neighbours",
      styles: { polygonFillColor: color, polygonFillOpacity: 0.45, polygonOutlineColor: "#5a4a3a", polygonOutlineWidth: 1, zIndex: 1 },
    }),
    new TerraDrawSelectMode({
      // How close (px) the pointer must be to grab a vertex or midpoint. Terra Draw's default is 40,
      // and on drag-start a vertex within that range always wins over a midpoint, so on short edges
      // you could never add a vertex. Smaller for a mouse; a bit larger for fingers.
      pointerDistance: matchMedia("(pointer: coarse)").matches ? 24 : 12,
      flags: {
        polygon: {
          feature: {
            draggable: false,
            coordinates: {
              draggable: true, deletable: true, midpoints: { draggable: true }, // drag a midpoint to add a vertex
              // snap the dragged vertex onto any neighbour's vertex or edge
              snappable: { toFeature: { filter: (f) => f.id !== editId, toLine: true, toCoordinate: true }, showSnappingPoint: true },
            },
          },
        },
      },
      styles: { selectedPolygonColor: "#c0392b", selectedPolygonFillOpacity: 0.35, selectedPolygonOutlineColor: "#7b1d14", selectedPolygonOutlineWidth: 2 },
    }),
    new TerraDrawPolygonMode({
      snapping: { toFeature: { filter: () => true, toLine: true, toCoordinate: true }, showSnappingPoint: true },
      styles: { fillColor: "#c0392b", fillOpacity: 0.3, outlineColor: "#7b1d14", outlineWidth: 2 },
    }),
  ],
  undoRedo: {
    modeLevel: new TerraDrawModeUndoRedo(),
    sessionLevel: new TerraDrawSessionUndoRedo(),
    keyboardShortcuts: new TerraDrawUndoRedoKeyboardShortcuts(),
  },
});
draw.start();

const problems = []; // features Terra Draw refused (invalid geometry in our data)
function loadYear() {
  draw.clear();
  const feats = activeIds().map((id) => featureOf(id, id === editId ? "polygon" : "neighbours"));
  for (const v of draw.addFeatures(feats)) if (!v.valid) problems.push(`${v.id}: ${v.reason}`);
  draw.clearUndoRedoHistory();
  map.getSource("pick").setData({ type: "FeatureCollection", features: feats.map((f) => ({ ...f, properties: { id: f.id } })) });
  const pick = $("pick");
  pick.innerHTML = `<option value="">— state —</option>` + activeIds()
    .map((id) => `<option value="${id}">${P[T[idx(id)].polity].name} (${T[idx(id)].from}–${T[idx(id)].to})</option>`).join("");
  if (editId) pick.value = editId;
  status(problems.length ? `Refused by Terra Draw: ${problems.join("; ")}` : `${activeIds().length} states in ${year} CE.`);
}

function status(s) { $("status").textContent = s; }
function pressed(id, on) { $(id).setAttribute("aria-pressed", String(on)); }

function startEdit(id) {
  if (!activeIds().includes(id)) return;
  stopEdit();
  editId = id;
  draw.removeFeatures([id]);
  draw.addFeatures([featureOf(id, "polygon")]);
  draw.clearUndoRedoHistory();
  draw.setMode("select");
  draw.selectFeature(id);
  pressed("edit", true);
  status(`Editing ${P[T[idx(id)].polity].name}: drag a vertex (it snaps to neighbours), drag a midpoint to add one, right-click a vertex to delete.`);
}

function stopEdit() {
  if (!editId) return;
  const f = draw.getSnapshotFeature(editId);
  if (f) geom.set(editId, f.geometry);
  const id = editId;
  editId = null;
  draw.setMode("neighbours");
  draw.removeFeatures([id]);
  draw.addFeatures([featureOf(id, "neighbours")]);
  pressed("edit", false);
}

$("pick").onchange = (e) => { if (e.target.value) startEdit(e.target.value); };
$("edit").onclick = () => (editId ? stopEdit() : $("pick").value && startEdit($("pick").value));
$("draw").onclick = () => {
  const on = draw.getMode() !== "polygon";
  stopEdit();
  draw.setMode(on ? "polygon" : "neighbours");
  pressed("draw", on);
  status(on ? "Click to add points (they snap to existing borders); click the first point to close." : "");
};
$("year").onchange = (e) => { stopEdit(); year = Math.max(1, Math.min(649, Number(e.target.value) || 600)); loadYear(); };
$("undo").onclick = () => draw.undo();
$("redo").onclick = () => draw.redo();
map.on("click", "pick", (e) => {
  if (draw.getMode() === "neighbours" && e.features?.[0]) { $("pick").value = e.features[0].properties.id; startEdit(e.features[0].properties.id); }
});
// "change" fires before the history entry exists; "history" fires after it, so update the buttons there
const syncUndo = () => { $("undo").disabled = !draw.canUndo(); $("redo").disabled = !draw.canRedo(); };
draw.on("history", syncUndo);
draw.on("change", syncUndo);
// Terra Draw 1.40 drops the vertex and midpoint handles on undo/redo (buttons or Ctrl+Z), so
// you could no longer add a vertex until you picked the state again. Select it again to rebuild them.
draw.on("history", (e) => {
  if ((e.cause === "undo" || e.cause === "redo") && editId && draw.getMode() === "select") {
    queueMicrotask(() => {
      if (!editId || !draw.getSnapshotFeature(editId)) return;
      draw.deselectFeature(editId);
      draw.selectFeature(editId);
    });
  }
});

// ---- Save: back to our per-state file format -------------------------------------------
const round = (c) => c.map((ring) => ring.map(([x, y]) => [+x.toFixed(PREC), +y.toFixed(PREC)]));
// Same layout as the hand-written files: 2-space JSON, but each coordinates array on one line.
function formatState(doc) {
  const coords = [];
  const text = JSON.stringify(doc, (k, v) => (k === "coordinates" && Array.isArray(v) ? `@@${coords.push(v) - 1}@@` : v), 2);
  return text.replace(/"@@(\d+)@@"/g, (_, i) => JSON.stringify(coords[i]).replace(/,/g, ", ").replace(/\[\s/g, "["));
}

async function save() {
  stopEdit();
  const out = [];
  for (const [id, g] of geom) {
    const t = T[idx(id)];
    const doc = await fetch(`/data/staging/e0/${t.polity}.json`).then((r) => r.json());
    const target = doc.territories.find((x) => x.from === t.from && x.to === t.to);
    target.geometry = { type: "Polygon", coordinates: round(g.coordinates) };
    out.push({ file: `data/staging/e0/${t.polity}.json`, text: formatState(doc) + "\n" });
  }
  for (const f of draw.getSnapshot().filter((f) => f.properties.mode === "polygon" && String(f.id).startsWith("n"))) {
    out.push({ file: "(new territory)", text: formatState({ from: year, to: year + 1, confidence: "low", status: "draft",
      note: "", sources: [], geometry: { type: "Polygon", coordinates: round(f.geometry.coordinates) } }) });
  }
  $("out").style.display = out.length ? "block" : "none";
  $("out").textContent = out.map((o) => `// ${o.file}\n${o.text}`).join("\n");
  return out;
}
$("save").onclick = save;

window.spike = { formatState, map, draw, save, startEdit, stopEdit, problems, get editId() { return editId; }, T, P, activeIds, loadYear, setYear: (y) => { year = y; loadYear(); } };
loadYear();
// ?edit=<polity id> opens that state's territory for the chosen year
const want = activeIds().find((id) => T[idx(id)].polity === params.get("edit"));
if (want) startEdit(want);
