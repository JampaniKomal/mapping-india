// Spike 1: MapLibre GL 6 + TopoJSON slices + cross-fade + shared-border mesh + HTML labels with collision.
// URL options: ?year=400  ?scripts=1 (adds native-script test names under labels)
import * as maplibregl from "/node_modules/maplibre-gl/dist/maplibre-gl.mjs";
import { feature, mesh } from "/node_modules/topojson-client/src/index.js";

const params = new URLSearchParams(location.search);
const FADE = 300;
const ALPHA = { high: 0.62, medium: 0.5, low: 0.34 };

// Native-script test names (spike only: checks that the browser shapes every script correctly).
const NATIVE = {
  gupta: "गुप्त साम्राज्य", licchavi: "लिच्छवि", vakataka: "वाकाटक", maukhari: "मौखरि",
  chola: "சோழர்", pandya: "பாண்டியர்", chera: "சேரர்", pallava: "பல்லவர்",
  gauda: "গৌড়", kamarupa: "কামৰূপ", satavahana: "శాతవాహన", vishnukundina: "విష్ణుకుండిన",
  "western-ganga": "ಗಂಗ", kadamba: "ಕದಂಬ", maitraka: "મૈત્રક", anuradhapura: "අනුරාධපුර",
};

const [topo, land] = await Promise.all([
  fetch("./e0.topo.json").then((r) => r.json()),
  fetch("/data/basemap/land.geojson").then((r) => r.json()),
]);
const stats = { lastCollideMs: 0, jsMs: 0, swaps: 0 };
const P = topo.polities;
const slices = topo.slices;

const hexA = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

// ---- slice data (TopoJSON -> GeoJSON, mesh), cached ----
const cache = new Map();
function sliceData(i) {
  if (cache.has(i)) return cache.get(i);
  const obj = topo.objects[slices[i].object];
  const fc = feature(topo, obj);
  for (const f of fc.features) {
    f.properties.kind = "area";
    f.properties.fill = hexA(P[f.properties.p].color, ALPHA[f.properties.c] ?? 0.5);
  }
  const inner = mesh(topo, obj, (a, b) => a !== b && a.properties.p !== b.properties.p);
  const outer = mesh(topo, obj, (a, b) => a === b);
  fc.features.push({ type: "Feature", properties: { kind: "inner" }, geometry: inner });
  fc.features.push({ type: "Feature", properties: { kind: "outer" }, geometry: outer });
  const out = { fc, items: fc.features.filter((f) => f.properties.kind === "area") };
  cache.set(i, out);
  return out;
}
const sliceAt = (y) => {
  let lo = 0, hi = slices.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (slices[mid].from <= y) lo = mid; else hi = mid - 1;
  }
  return lo;
};

// ---- map ----
const empty = { type: "FeatureCollection", features: [] };
const bufLayers = (b) => [
  { id: `${b}-fill`, type: "fill", source: b, filter: ["==", ["get", "kind"], "area"],
    paint: { "fill-color": ["get", "fill"], "fill-opacity": 0, "fill-opacity-transition": { duration: FADE, delay: 0 } } },
  { id: `${b}-outer`, type: "line", source: b, filter: ["==", ["get", "kind"], "outer"],
    layout: { "line-join": "round" },
    paint: { "line-color": "#6b5644", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 7, 1.4],
             "line-opacity": 0, "line-opacity-transition": { duration: FADE, delay: 0 } } },
  { id: `${b}-inner`, type: "line", source: b, filter: ["==", ["get", "kind"], "inner"],
    layout: { "line-join": "round" },
    paint: { "line-color": "#3b2c20", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.9, 7, 2.2],
             "line-opacity": 0, "line-opacity-transition": { duration: FADE, delay: 0 } } },
];
// ---- "state" mode (?mode=state): the whole era goes to the GPU once; a year change only flips
// per-feature values (feature-state), so MapLibre never re-processes geometry while scrubbing.
const MODE = params.get("mode") === "state" ? "state" : "swap";
const ARC_ID = 100000;
let era = null;
if (MODE === "state") {
  const areas = new Map(), inSlice = new Map(), arcKind = new Map();
  slices.forEach((s, si) => {
    for (const f of sliceData(si).items) {
      if (!areas.has(f.id)) { areas.set(f.id, f); inSlice.set(f.id, new Set()); }
      inSlice.get(f.id).add(si);
    }
    // which polities use each arc in this slice: 1 polity = outer edge, 2+ different = shared border
    const users = new Map();
    for (const g of topo.objects[s.object].geometries) {
      const rings = g.type === "Polygon" ? g.arcs : g.type === "MultiPolygon" ? g.arcs.flat() : [];
      for (const ring of rings) for (const a of ring) {
        const k = a < 0 ? ~a : a;
        if (!users.has(k)) users.set(k, []);
        users.get(k).push(g.properties.p);
      }
    }
    for (const [k, ps] of users) {
      const kind = ps.length === 1 ? 1 : new Set(ps).size > 1 ? 2 : 0;
      if (!kind) continue;
      if (!arcKind.has(k)) arcKind.set(k, new Int8Array(slices.length));
      arcKind.get(k)[si] = kind;
    }
  });
  const features = [...areas.values()];
  for (const [k] of arcKind)
    features.push({ type: "Feature", id: ARC_ID + k, properties: { kind: "arc" }, geometry: feature(topo, { type: "LineString", arcs: [k] }).geometry });
  era = { fc: { type: "FeatureCollection", features }, inSlice, arcKind, values: new Map() };
}
const eraLayers = [
  { id: "era-fill", type: "fill", source: "era", filter: ["==", ["get", "kind"], "area"],
    paint: { "fill-color": ["get", "fill"], "fill-opacity": ["coalesce", ["feature-state", "o"], 0] } },
  { id: "era-outer", type: "line", source: "era", filter: ["==", ["get", "kind"], "arc"], layout: { "line-join": "round" },
    paint: { "line-color": "#6b5644", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 7, 1.4],
             "line-opacity": ["coalesce", ["feature-state", "outer"], 0] } },
  { id: "era-inner", type: "line", source: "era", filter: ["==", ["get", "kind"], "arc"], layout: { "line-join": "round" },
    paint: { "line-color": "#3b2c20", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.9, 7, 2.2],
             "line-opacity": ["coalesce", ["feature-state", "inner"], 0] } },
];

const capitals = { type: "FeatureCollection", features: [] };
for (const [id, p] of Object.entries(P)) for (const c of p.capitals)
  capitals.features.push({ type: "Feature", properties: { p: id, from: c.from, to: c.to }, geometry: { type: "Point", coordinates: c.coordinates } });

const map = new maplibregl.Map({
  container: "map",
  // tall phone screens: fit the north-south extent and let the far west/east crop off
  bounds: innerWidth / innerHeight < 0.8 ? [[70, 6], [90, 35]] : [[61, 5], [97, 36.5]],
  fitBoundsOptions: { padding: 20 },
  minZoom: 2.5, maxZoom: 9,
  renderWorldCopies: false,
  attributionControl: false, // added top-right below, so the bottom stays free for the timeline
  style: {
    version: 8,
    sources: { land: { type: "geojson", data: land }, caps: { type: "geojson", data: capitals },
               ...(MODE === "state" ? { era: { type: "geojson", data: era.fc } }
                                    : { a: { type: "geojson", data: empty }, b: { type: "geojson", data: empty } }) },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": "#c9d8de" } },
      { id: "land", type: "fill", source: "land", paint: { "fill-color": "#efe8d8" } },
      ...(MODE === "state" ? eraLayers : [...bufLayers("a"), ...bufLayers("b")]),
      { id: "coast", type: "line", source: "land", paint: { "line-color": "#93a9b1", "line-width": 0.7 } },
      { id: "caps", type: "circle", source: "caps", filter: ["all", ["<=", ["get", "from"], 1], [">", ["get", "to"], 1]],
        paint: { "circle-radius": 3.2, "circle-color": "#2b2118", "circle-stroke-color": "#fffaf0", "circle-stroke-width": 1.4 } },
    ],
  },
});
window.map = map;
map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "Land: Natural Earth · Spike build" }), "top-right");
await new Promise((r) => map.once("load", r));

// ---- year switching with cross-fade ----
let front = "a", shown = -1, busy = false, wanted = -1;
function setOpacity(buf, v, animate) {
  const t = { duration: animate ? FADE : 0, delay: 0 };
  for (const [layer, prop] of [["fill", "fill-opacity"], ["outer", "line-opacity"], ["inner", "line-opacity"]]) {
    map.setPaintProperty(`${buf}-${layer}`, `${prop}-transition`, t);
    map.setPaintProperty(`${buf}-${layer}`, prop, v);
  }
}
// state mode: fade by stepping feature-state values over FADE ms
let anim = null;
function showSliceState(i, animate) {
  if (i === shown) return;
  shown = i;
  const targets = new Map();
  for (const [id, set] of era.inSlice) targets.set(id, { o: set.has(i) ? 1 : 0 });
  for (const [k, kinds] of era.arcKind) targets.set(ARC_ID + k, { outer: kinds[i] === 1 ? 1 : 0, inner: kinds[i] === 2 ? 1 : 0 });
  const changes = [];
  for (const [id, to] of targets) {
    const from = era.values.get(id) || { o: 0, outer: 0, inner: 0 };
    if (Object.keys(to).some((k) => (from[k] ?? 0) !== to[k])) changes.push({ id, from: { ...from }, to });
  }
  const t0 = performance.now();
  updateLabels(i, animate);
  stats.jsMs += performance.now() - t0;
  stats.swaps++;
  const step = (t) => {
    for (const c of changes) {
      const v = {};
      for (const k of Object.keys(c.to)) v[k] = (c.from[k] ?? 0) + (c.to[k] - (c.from[k] ?? 0)) * t;
      era.values.set(c.id, { ...(era.values.get(c.id) || {}), ...v });
      map.setFeatureState({ source: "era", id: c.id }, v);
    }
  };
  if (!animate) { step(1); anim = null; return; }
  const start = performance.now();
  const me = (anim = { changes });
  const tick = (now) => {
    if (anim !== me) return; // a newer change took over from the current values
    const t = Math.min(1, (now - start) / FADE);
    step(t);
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

async function showSlice(i, animate = true) {
  if (MODE === "state") return showSliceState(i, animate);
  wanted = i;
  if (busy) return; // the running swap picks up the latest wanted slice when done
  busy = true;
  while (wanted !== shown) {
    const target = wanted;
    const back = front === "a" ? "b" : "a";
    await map.getSource(back).setData(sliceData(target).fc);
    setOpacity(back, 1, animate);
    setOpacity(front, 0, animate);
    front = back;
    shown = target;
    const t0 = performance.now();
    updateLabels(target, animate);
    stats.jsMs += performance.now() - t0;
    stats.swaps++;
  }
  busy = false;
}

let year = Number(params.get("year")) || 1;
const yearIn = document.getElementById("year"), yearOut = document.getElementById("yearOut"), handle = document.getElementById("handle");
const Y0 = topo.range.from, Y1 = topo.range.to - 1;
yearIn.min = Y0; yearIn.max = Y1;
const pct = (y) => ((y - Y0) / (Y1 - Y0)) * 100;

// Ribbon: each slice painted in the colour of its biggest state; ticks for events.
{
  const ribbon = document.getElementById("ribbon"), ticks = document.getElementById("ticks");
  for (let i = 0; i < slices.length; i++) {
    const { items } = sliceData(i);
    const big = items.reduce((a, b) => (!a || b.properties.a > a.properties.a ? b : a), null);
    const seg = document.createElement("i");
    seg.style.flex = String(slices[i].to - slices[i].from);
    seg.style.background = big ? P[big.properties.p].color : "#e4dccb";
    seg.title = big ? `${slices[i].from}–${slices[i].to}: ${P[big.properties.p].name}` : "";
    ribbon.appendChild(seg);
  }
  for (const e of topo.events) {
    if (e.year < Y0 || e.year > Y1) continue;
    const b = document.createElement("b");
    b.style.left = `${pct(e.year)}%`;
    b.title = `${e.year} CE: ${e.text}`;
    ticks.appendChild(b);
  }
}

let lastCapKey = "";
function setYear(y, animate = true) {
  year = Math.max(Y0, Math.min(Y1, Math.round(y)));
  yearIn.value = year;
  yearOut.innerHTML = `${year}<small>CE</small>`;
  // keep the year label inside the screen near both ends
  const p = pct(year);
  handle.style.left = `${p}%`;
  yearOut.style.left = `${p}%`;
  yearOut.style.transform = `translateX(${p < 8 ? -15 : p > 92 ? -85 : -50}%)`;
  // re-filter capitals only when the visible set changes (each setFilter re-processes the layer)
  const capKey = capitals.features.map((f, i) => (f.properties.from <= year && f.properties.to > year ? i : "")).join();
  if (capKey !== lastCapKey) {
    lastCapKey = capKey;
    map.setFilter("caps", ["all", ["<=", ["get", "from"], year], [">", ["get", "to"], year]]);
  }
  const t0 = performance.now();
  showSlice(sliceAt(year), animate);
  stats.jsMs += performance.now() - t0;
}
yearIn.addEventListener("input", () => setYear(Number(yearIn.value)));

// ---- HTML labels with collision ----
const labels = new Map(); // polity -> { marker, el, area, w, h, lngLat }
const showNative = params.has("scripts");
// Map labels use a short name ("Gupta", "Chalukyas of Badami"); the full name goes in the side panel.
// Real data needs a `short_name` field: this regex is a spike stand-in.
const shortName = (n) => n.replace(/\s*\(.*?\)/g, "").replace(/\s+(Dynasty|Kingdom|Empire)$/i, "").replace(/^(Kingdom|Empire) of\s+/i, "").trim();
function updateLabels(i, animate) {
  const { items } = sliceData(i);
  const seen = new Set();
  const toMeasure = [];
  // one label per polity: its biggest piece in this slice
  const best = new Map();
  for (const f of items) {
    const cur = best.get(f.properties.p);
    if (!cur || f.properties.a > cur.properties.a) best.set(f.properties.p, f);
  }
  for (const [pid, f] of best) {
    seen.add(pid);
    const size = f.properties.a > 1e6 ? "l" : f.properties.a > 2e5 ? "m" : "s";
    let L = labels.get(pid);
    if (!L) {
      // MapLibre writes inline opacity on the marker element, so fades/hiding go on an inner element
      const wrap = document.createElement("div");
      const el = document.createElement("div");
      wrap.appendChild(el);
      el.className = `lbl ${size} gone`;
      el.title = P[pid].name;
      el.innerHTML = shortName(P[pid].name) + (showNative && NATIVE[pid] ? `<small lang="mul">${NATIVE[pid]}</small>` : "");
      const marker = new maplibregl.Marker({ element: wrap, anchor: "center" }).setLngLat(f.properties.l).addTo(map);
      L = { marker, el };
      labels.set(pid, L);
      requestAnimationFrame(() => el.classList.remove("gone"));
    } else {
      L.el.classList.remove("gone");
      if (L.size !== size) { L.el.classList.remove(L.size); L.el.classList.add(size); }
      if (L.lngLat !== f.properties.l) L.marker.setLngLat(f.properties.l);
    }
    if (L.size !== size) { L.size = size; toMeasure.push(L); }
    L.area = f.properties.a; L.lngLat = f.properties.l;
  }
  // read sizes in one pass after all writes (one layout, not one per label)
  for (const L of toMeasure) { L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
  for (const [pid, L] of labels) {
    if (seen.has(pid)) continue;
    labels.delete(pid);
    L.el.classList.add("gone");
    setTimeout(() => L.marker.remove(), animate ? FADE : 0);
  }
  collide();
}
function collide() {
  const t0 = performance.now();
  const z = map.getZoom();
  const placed = [];
  const order = [...labels.values()].sort((a, b) => b.area - a.area);
  for (const L of order) {
    const p = map.project(L.lngLat);
    const box = [p.x - L.w / 2 - 2, p.y - L.h / 2 - 1, p.x + L.w / 2 + 2, p.y + L.h / 2 + 1];
    // hide a label that is much bigger than its state on screen
    const mpp = (40075016.686 * Math.cos((L.lngLat[1] * Math.PI) / 180)) / (512 * 2 ** z);
    const statePx = (L.area * 1e6) / (mpp * mpp);
    const tooBig = statePx < L.w * L.h * 0.5;
    const hit = tooBig || placed.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
    if (L.hidden !== hit) { L.hidden = hit; L.el.classList.toggle("hidden", hit); }
    if (!hit) placed.push(box);
  }
  stats.lastCollideMs = performance.now() - t0;
}
map.on("moveend", collide);

// ---- frame stats (for the test harness) ----
const statsEl = document.getElementById("stats");
function measure(ms, step) {
  return new Promise((resolve) => {
    const deltas = [];
    let last = performance.now();
    const start = last;
    let longTasks = 0;
    const obs = "PerformanceObserver" in window ? new PerformanceObserver((l) => (longTasks += l.getEntries().length)) : null;
    try { obs?.observe({ type: "longtask", buffered: false }); } catch {}
    function tick(now) {
      deltas.push(now - last); last = now;
      step?.(now - start);
      if (now - start < ms) requestAnimationFrame(tick);
      else {
        obs?.disconnect();
        const d = deltas.slice(1).sort((a, b) => a - b);
        const q = (x) => d[Math.min(d.length - 1, Math.floor(d.length * x))];
        resolve({ frames: d.length, fps: +(1000 / (d.reduce((s, v) => s + v, 0) / d.length)).toFixed(1),
                  p50ms: +q(0.5).toFixed(1), p95ms: +q(0.95).toFixed(1), maxms: +d[d.length - 1].toFixed(1),
                  over50ms: d.filter((v) => v > 50).length, longTasks });
      }
    }
    requestAnimationFrame(tick);
  });
}
window.spike = {
  setYear,
  get year() { return year; },
  slices: slices.length,
  // scrub the timeline: `yearsPerSec` years per second, for `ms` milliseconds
  scrub: (ms = 5000, yearsPerSec = 120) => { const y0 = year; return measure(ms, (t) => setYear(y0 + ((t / 1000) * yearsPerSec) % 640)); },
  // zoom in and out around Delhi and Madurai like a pinch
  zoom: (ms = 4000) => {
    map.flyTo({ center: [77.2, 28.6], zoom: 6.5, duration: ms / 2 });
    setTimeout(() => map.flyTo({ center: [78.1, 9.9], zoom: 4, duration: ms / 2 }), ms / 2);
    return measure(ms);
  },
  idle: (ms = 2000) => measure(ms),
  collideMs: () => stats.lastCollideMs,
  js: () => { const r = { jsMs: +stats.jsMs.toFixed(1), swaps: stats.swaps }; stats.jsMs = 0; stats.swaps = 0; return r; },
  labelsShown: () => [...labels.values()].filter((L) => !L.el.classList.contains("hidden")).length,
  labelOverlaps: () => {
    const r = [...labels.values()].filter((L) => !L.el.classList.contains("hidden")).map((L) => L.el.getBoundingClientRect());
    let n = 0;
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++)
      if (r[i].left < r[j].right && r[i].right > r[j].left && r[i].top < r[j].bottom && r[i].bottom > r[j].top) n++;
    return n;
  },
  renderer: () => {
    const gl = map.painter?.context?.gl;
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
  },
};

// play: small round button beside the map, or the space bar; dragging the ribbon pauses it
let playing = false, playPos = 0;
const playBtn = document.getElementById("play");
function togglePlay(on = !playing) {
  playing = on;
  playBtn.textContent = playing ? "❚❚" : "▶";
  playBtn.setAttribute("aria-label", playing ? "Pause" : "Play through the years");
  if (!playing) return;
  if (year >= Y1) setYear(Y0);
  playPos = year;
  let last = performance.now();
  const loop = (now) => {
    if (!playing) return;
    playPos += ((now - last) / 1000) * 25; last = now;
    if (playPos >= Y1) { setYear(Y1); togglePlay(false); return; }
    setYear(playPos);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
playBtn.addEventListener("click", () => togglePlay());
yearIn.addEventListener("pointerdown", () => togglePlay(false));
addEventListener("keydown", (e) => {
  if (e.code === "Space" && e.target === document.body) { e.preventDefault(); togglePlay(); }
});

setYear(year, false);
statsEl.textContent = `MapLibre ${maplibregl.getVersion()} · ${slices.length} slices · mode ${MODE}`;
