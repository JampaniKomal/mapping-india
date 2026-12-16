// Spike 3: our own relief basemap. Layers, bottom to top:
//   sea (background) → land → state fills → relief shading (transparent WebP tiles, z3–6,
//   stretched to z8) → lakes → rivers → coast → state outlines.
// The relief sits above the state fills so mountains show through every state's colour.
// ?base=esri shows today's Esri tiles instead, for comparing the look (local only, never shipped).
import * as maplibregl from "/node_modules/maplibre-gl/dist/maplibre-gl.mjs";

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const [atlas, land] = await Promise.all([
  fetch("/site/data/atlas-e0.json").then((r) => r.json()),
  fetch("/data/basemap/land.geojson").then((r) => r.json()),
]);
const colour = Object.fromEntries(atlas.polities.map((p) => [p.id, p.color]));
let year = Number(params.get("year")) || 400;
const statesFor = (y) => ({
  type: "FeatureCollection",
  features: atlas.territories.filter((t) => t.from <= y && y < t.to)
    .map((t) => ({ type: "Feature", geometry: t.geometry, properties: { polity: t.polity, color: colour[t.polity] || "#888" } })),
});

const tilesUrl = new URL("tiles/relief/{z}/{x}/{y}.webp", location.href).href.replace(/%7B/g, "{").replace(/%7D/g, "}");
const map = new maplibregl.Map({
  container: "map",
  bounds: innerWidth / innerHeight < 0.8 ? [[70, 6], [90, 35]] : [[61, 5], [97, 36.5]],
  fitBoundsOptions: { padding: 20 },
  maxZoom: 8,
  minZoom: 3,
  renderWorldCopies: false,
  attributionControl: { compact: true },
  style: {
    version: 8,
    sources: {
      land: { type: "geojson", data: land },
      states: { type: "geojson", data: statesFor(year) },
      relief: { type: "raster", tiles: [tilesUrl], tileSize: 256, minzoom: 3, maxzoom: 6, bounds: [50, -2, 105, 45],
        attribution: "Relief, rivers, coast: Natural Earth (public domain)" },
      lakes: { type: "geojson", data: "data/lakes.geojson" },
      rivers: { type: "geojson", data: "data/rivers.geojson" },
      esri: { type: "raster", tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256, maxzoom: 8, attribution: "Esri (comparison only)" },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": "#c9d8de" } },
      { id: "land", type: "fill", source: "land", paint: { "fill-color": "#efe8d8" } },
      { id: "esri", type: "raster", source: "esri", layout: { visibility: "none" } },
      { id: "state-fill", type: "fill", source: "states", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.42 } },
      { id: "relief", type: "raster", source: "relief", paint: { "raster-fade-duration": 0 } },
      { id: "lakes", type: "fill", source: "lakes", paint: { "fill-color": "#b9ccd3", "fill-outline-color": "#93a9b1" } },
      { id: "rivers", type: "line", source: "rivers",
        // big rivers (low scalerank) from the start, smaller ones as you zoom in
        filter: ["<=", ["get", "scalerank"], ["step", ["zoom"], 5, 4.5, 7, 5.5, 9, 6.5, 12]],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#7c9fb0",
          "line-width": ["interpolate", ["linear"], ["zoom"], 3, ["max", 0.4, ["-", 1.6, ["*", 0.15, ["get", "scalerank"]]]],
                                                              8, ["max", 0.8, ["-", 3.2, ["*", 0.25, ["get", "scalerank"]]]]] } },
      { id: "coast", type: "line", source: "land", paint: { "line-color": "#93a9b1", "line-width": 0.7 } },
      { id: "state-line", type: "line", source: "states", paint: { "line-color": "#5a4a3a", "line-width": 1, "line-opacity": 0.7 } },
    ],
  },
});
await new Promise((r) => map.on("load", r));

const setBase = (b) => {
  const esri = b === "esri";
  for (const id of ["relief", "lakes", "rivers"]) map.setLayoutProperty(id, "visibility", esri ? "none" : "visible");
  map.setLayoutProperty("esri", "visibility", esri ? "visible" : "none");
  $("ne").setAttribute("aria-pressed", String(!esri));
  $("esri").setAttribute("aria-pressed", String(esri));
};
const setStates = (on) => {
  for (const id of ["state-fill", "state-line"]) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  $("states").setAttribute("aria-pressed", String(on));
};
$("ne").onclick = () => setBase("ne");
$("esri").onclick = () => setBase("esri");
$("states").onclick = () => setStates($("states").getAttribute("aria-pressed") !== "true");
$("year").value = year;
$("year").onchange = (e) => { year = Number(e.target.value) || 400; map.getSource("states").setData(statesFor(year)); };
setBase(params.get("base") || "ne");
setStates(params.get("states") !== "0");
window.spike = { map, setBase, setStates };
