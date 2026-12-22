// The map, without any UI framework. The Svelte app calls createAtlas() once, then setYear() as the
// year changes and select()/hover() as the reader points at states.
//
// The map of districts goes to the graphics card once. Changing the year only fades feature-state
// values (atlas.ts), so any year is one step away from any other and nothing loads on the way.
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre 6 runs its worker from a file of its own, which it looks for next to its main file. The
// bundler renames and moves both, so ship the worker as a plain asset and say where it is.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { feature } from "topojson-client";
import type { RegionsTopology } from "../../../scripts/lib/regions.mjs";
import { boxOfBorder, decode, edgesOf, frameAt, stage, targets, type Atlas as Data, type Frame, type StateValues } from "./atlas.ts";
import { Fader } from "./fade.ts";
import type { Box as ScreenBox } from "./collide.ts";
import { Labels } from "./labels.ts";
import type { AtlasFile, Border, Notes } from "./types.ts";

maplibregl.setWorkerUrl(workerUrl);

export const FADE_MS = 300;

/** Where the map looks: [west, south, east, north], as in `?view=`. */
export type View = [number, number, number, number];

/** What the map shows in the current year. */
export interface Now {
  year: number;
  /** the borders in force, biggest first */
  borders: Border[];
  /** the state (by number) that holds each district, or null */
  holder: (Border | null)[];
}

/** What the reader clicked: a district, and the state that holds it this year. Both null at sea. */
export interface Pick {
  district: number | null;
  state: number | null;
}

/** Room in px the panels cover, from each side of the map's box. */
export interface Padding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface Atlas {
  map: maplibregl.Map;
  data: Data;
  /** the text about borders and their sources; it loads after the map has drawn */
  notes: Promise<Notes>;
  setYear(year: number, animate?: boolean): void;
  now(): Now;
  /** Outline a state (the selected one) and a district (the place clicked), or none. */
  select(state: number | null, district?: number | null): void;
  /** A lighter outline for the state under the pointer, or none. */
  hover(state: number | null): void;
  /** Edit mode: show every district's edge, this draft land, and as empty the land it gave up (`before`
   * is the border the draft started from); null leaves it. */
  edit(draft: { set: Set<number>; before: number[]; color: string } | null): void;
  /** The district under the pointer, for the editor's hint. */
  onHover(fn: (district: number | null) => void): void;
  /** Bring a state's land in the current year into view (room left for a panel on the right). */
  fit(state: number, padRight?: number): void;
  /** The start view: the subcontinent fitted into the map's box less this padding (the panels). */
  home(padding: Padding, animate?: boolean): void;
  view(): View;
  /** The panels over the map, in px from its corner: big states' names keep out from under them. */
  cover(panels: ScreenBox[]): void;
  onPick(fn: (pick: Pick) => void): void;
  /** For checks and the share pages: which map is on screen, and how much is on it. */
  debug(): { stage: number; labels: number; states: number };
}

const HOVER = 0.55;

async function getJson<T>(url: URL): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url.pathname}: ${r.status} ${r.statusText}`);
  return (await r.json()) as T;
}

/** The box the land, rivers and relief cover (scripts/prepare-land.mjs), west-south and east-north:
 * wide enough that India sits in the middle of a 21:9 screen with the panel open. */
const MAP_BOX: [[number, number], [number, number]] = [[25, -15], [145, 55]];

/** The subcontinent, which the start view fits into the space the panels leave free. Tall phone
 * screens fit the north–south extent and let the far west and east crop off. */
export function startBounds(width: number, height: number): [[number, number], [number, number]] {
  return width / height < 0.8 ? [[67, 6], [93, 35.5]] : [[61, 5], [97, 36.5]];
}

/** `folder` names the folder in data/ to read: `atlas` (what `npm run build` writes), or another one an
 * author built with `--out` and opens with `?data=`. */
export async function createAtlas(container: HTMLElement, dataUrl: URL, year: number, view?: View, folder = "atlas"): Promise<Atlas> {
  const from = new URL(`${folder}/`, dataUrl);
  const [topo, file, landTopo] = await Promise.all([
    getJson<RegionsTopology>(new URL("regions.topo.json", from)),
    getJson<AtlasFile>(new URL("borders.json", from)),
    getJson<{ objects: { land: object } }>(new URL("land.topo.json", from)),
  ]);
  if (!file.borders.length) throw new Error("No borders yet: run `npm run build`.");
  const data = decode(topo, file);
  const D = data.regions.districts.length;
  const land = feature(landTopo, landTopo.objects.land) as GeoJSON.FeatureCollection;
  // The basemap folder sits beside the data folder (site/basemap/README.md). MapLibre needs the
  // tile template's braces as they are, not escaped by URL.
  const basemap = new URL("../basemap/", dataUrl);
  const reliefTiles = new URL("relief/{z}/{x}/{y}.webp", basemap).href.replace(/%7B/g, "{").replace(/%7D/g, "}");

  type Value = maplibregl.ExpressionSpecification;
  const value = (name: string): Value => ["coalesce", ["feature-state", name], 0];
  const edge = (id: string, width: Value, paint: maplibregl.LineLayerSpecification["paint"]): maplibregl.LineLayerSpecification => ({
    id,
    type: "line",
    source: "atlas",
    filter: ["==", ["get", "kind"], "edge"],
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-width": width, ...paint },
  });
  // a capital's dot below the zoom it shows from (atlas.ts) has no size
  const shownFrom = (zoom: number, size: number): Value => ["case", ["<=", ["get", "zoom"], zoom], size, 0];
  const byZoom = (z3: number, z7: number): Value => ["interpolate", ["linear"], ["zoom"], 3, z3, 7, z7];
  // A vassal's or tributary's own colour, with a strip of its overlord's colour just inside its border.
  // An edge has a strip on its left, on its right, or on both sides; tributaries' strips are dashed.
  const strip = (side: "l" | "r", kind: "v" | "t") => {
    const s = side === "l" ? -1 : 1;
    // thin when zoomed out, or it would cover a small state's own colour
    const width = (k: number): Value => ["interpolate", ["linear"], ["zoom"], 3, 1.3 * k, 4.5, 2.2 * k, 7, 5.2 * k];
    return edge(`strip-${side}${kind}`, width(1), {
      "line-color": ["to-color", ["coalesce", ["feature-state", `${side}c`], "#000000"]],
      "line-offset": width(s / 2),
      "line-opacity": ["*", 0.9, value(`${side}${kind}`)],
      ...(kind === "t" ? { "line-dasharray": [2.2, 1.6] } : {}),
    });
  };
  const map = new maplibregl.Map({
    container,
    ...(view
      ? // a shared view: the same box, whatever the screen
        { bounds: [[view[0], view[1]], [view[2], view[3]]] as [[number, number], [number, number]] }
      : {
          bounds: startBounds(container.clientWidth || innerWidth, container.clientHeight || innerHeight),
          // The timeline and the year on its handle cover about the bottom 90 px; on phones the
          // title and the folded panel sit across the top (about 140 px).
          fitBoundsOptions: { padding: { top: (container.clientWidth || innerWidth) < 720 ? 140 : 20, left: 20, right: 20, bottom: 95 } },
        }),
    // The land, rivers and relief stop at this box, so the map never shows past it.
    maxBounds: MAP_BOX,
    minZoom: 2.5,
    maxZoom: 9,
    renderWorldCopies: false,
    // a flat map: no rotating or tilting by accident
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    // Natural Earth (public domain) needs no credit on the map; the About dialog gives every credit.
    attributionControl: false,
    style: {
      version: 8,
      sources: {
        land: { type: "geojson", data: land },
        // tolerance 0: neighbours keep exactly the same points on their shared edge at every zoom
        atlas: { type: "geojson", data: data.source, tolerance: 0 },
        // transparent shading tiles, z3-6 (MapLibre stretches z6 when you zoom in further)
        relief: { type: "raster", tiles: [reliefTiles], tileSize: 256, minzoom: 3, maxzoom: 6, bounds: [...MAP_BOX[0], ...MAP_BOX[1]] },
        lakes: { type: "geojson", data: new URL("lakes.json", basemap).href },
        rivers: { type: "geojson", data: new URL("rivers.json", basemap).href },
      },
      // Bottom to top: sea, land, state fills, relief, lakes, rivers, borders, coast, the
      // selected outline, capitals. The relief lies over the fills so mountains show through
      // every state's colour; borders lie over the relief so the shading never dims them.
      layers: [
        { id: "sea", type: "background", paint: { "background-color": "#c9d8de" } },
        { id: "land", type: "fill", source: "land", paint: { "fill-color": "#efe8d8" } },
        {
          id: "districts",
          type: "fill",
          source: "atlas",
          filter: ["==", ["get", "kind"], "district"],
          // no antialiasing: it would draw a faint line between two districts of one state. The
          // border lines cover the jagged edges between states.
          paint: { "fill-color": ["to-color", ["coalesce", ["feature-state", "c"], "rgba(0,0,0,0)"]], "fill-antialias": false },
        },
        { id: "relief", type: "raster", source: "relief", paint: { "raster-fade-duration": 0 } },
        { id: "lakes", type: "fill", source: "lakes", paint: { "fill-color": "#b9ccd3", "fill-outline-color": "#93a9b1" } },
        {
          id: "rivers",
          type: "line",
          source: "rivers",
          // the big rivers (low scalerank) from the start, smaller ones as you zoom in
          filter: ["<=", ["get", "scalerank"], ["step", ["zoom"], 5, 4.5, 7, 5.5, 9, 6.5, 12]],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#7c9fb0",
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              3,
              ["max", 0.4, ["-", 1.6, ["*", 0.15, ["get", "scalerank"]]]],
              8,
              ["max", 0.8, ["-", 3.2, ["*", 0.25, ["get", "scalerank"]]]],
            ],
          },
        },
        strip("l", "v"),
        strip("r", "v"),
        strip("l", "t"),
        strip("r", "t"),
        edge("outer", byZoom(0.6, 1.4), { "line-color": "#6b5644", "line-opacity": value("outer") }),
        edge("inner", byZoom(0.9, 2.2), { "line-color": "#3b2c20", "line-opacity": value("inner") }),
        { id: "coast", type: "line", source: "land", paint: { "line-color": "#93a9b1", "line-width": 0.7 } },
        // the border editor: the land in the draft, and every district's edge
        {
          id: "draft",
          type: "fill",
          source: "atlas",
          filter: ["==", ["get", "kind"], "district"],
          layout: { visibility: "none" },
          paint: { "fill-color": "#9c3d1c", "fill-opacity": ["*", 0.55, value("in")], "fill-antialias": false },
        },
        {
          id: "given-up",
          type: "fill",
          source: "atlas",
          filter: ["==", ["get", "kind"], "district"],
          layout: { visibility: "none" },
          paint: { "fill-color": "#efe8d8", "fill-opacity": ["*", 0.85, value("out")], "fill-antialias": false },
        },
        {
          id: "mesh",
          type: "line",
          source: "atlas",
          filter: ["==", ["get", "kind"], "edge"],
          layout: { visibility: "none", "line-join": "round" },
          paint: { "line-color": "#5b4a3a", "line-width": byZoom(0.5, 1), "line-opacity": 0.55 },
        },
        // the district the reader clicked (dashed), and the selected state's outline (1) or a lighter
        // one for the state under the pointer
        edge("place", byZoom(1, 1.6), { "line-color": "#2b2118", "line-opacity": ["*", 0.75, value("here")], "line-dasharray": [2, 2] }),
        edge("highlight", byZoom(2.2, 3.4), { "line-color": "#2b2118", "line-opacity": value("hl") }),
        {
          id: "capitals",
          type: "circle",
          source: "atlas",
          filter: ["==", ["get", "kind"], "capital"],
          paint: {
            "circle-radius": ["step", ["zoom"], shownFrom(0, 3.2), 4.6, shownFrom(4.6, 3.2), 5.4, 3.2],
            "circle-color": "#2b2118",
            "circle-stroke-color": "#fffaf0",
            "circle-stroke-width": ["step", ["zoom"], shownFrom(0, 1.4), 4.6, shownFrom(4.6, 1.4), 5.4, 1.4],
            "circle-opacity": value("o"),
            "circle-stroke-opacity": value("o"),
          },
        },
      ],
    },
  });
  map.touchZoomRotate.disableRotation();
  await new Promise<void>((resolve, reject) => {
    map.once("load", () => resolve());
    map.once("error", (e) => reject((e as unknown as { error: Error }).error));
  });

  const setState = (id: number, values: object) => map.setFeatureState({ source: "atlas", id }, values);
  const byte = (n: number) => Math.round(n);
  const fader = new Fader((id, v: StateValues) => {
    setState(id, id < D ? { c: `rgba(${byte(v.r!)},${byte(v.g!)},${byte(v.b!)},${v.a!.toFixed(3)})` } : v);
  }, FADE_MS);
  const labels = new Labels(map, data.states, FADE_MS);

  let frame: Frame = frameAt(data, year);
  let shownYear = year;
  let shownStage = -1;
  let selected: number | null = null;
  let place: number | null = null;
  let hovered: number | null = null;
  let hoveredDistrict: number | null = null;
  // the outline values set on the edges, so only changes are sent
  let lit = new Map<number, number>();
  let around = new Set<number>();

  function paintHighlight() {
    const want = new Map<number, number>();
    if (hovered !== null) for (const id of edgesOf(data, frame, hovered)) want.set(id, HOVER);
    if (selected !== null) for (const id of edgesOf(data, frame, selected)) want.set(id, 1);
    for (const id of lit.keys()) if (!want.has(id)) setState(id, { hl: 0 });
    for (const [id, v] of want) if (lit.get(id) !== v) setState(id, { hl: v });
    lit = want;
  }
  function paintPlace() {
    const want = new Set<number>();
    if (place !== null) data.left.forEach((l, k) => (l === place) !== (data.right[k] === place) && want.add(D + k));
    for (const id of around) if (!want.has(id)) setState(id, { here: 0 });
    for (const id of want) if (!around.has(id)) setState(id, { here: 1 });
    around = want;
  }

  let drafted = new Map<number, 1 | 2>(); // 1 in the draft, 2 given up
  function edit(draft: { set: Set<number>; before: number[]; color: string } | null): void {
    for (const id of ["draft", "given-up", "mesh"]) map.setLayoutProperty(id, "visibility", draft ? "visible" : "none");
    if (draft) map.setPaintProperty("draft", "fill-color", draft.color);
    const want = new Map<number, 1 | 2>();
    for (const id of draft?.before ?? []) want.set(id, 2);
    for (const id of draft?.set ?? []) want.set(id, 1);
    for (const id of drafted.keys()) if (!want.has(id)) setState(id, { in: 0, out: 0 });
    for (const [id, v] of want) if (drafted.get(id) !== v) setState(id, { in: v === 1 ? 1 : 0, out: v === 2 ? 1 : 0 });
    drafted = want;
  }

  function setYear(y: number, animate = true): void {
    shownYear = y;
    const at = stage(data, y);
    if (at === shownStage) return; // nothing changed between the two years
    shownStage = at;
    frame = frameAt(data, y);
    const { values, strips } = targets(data, frame, y);
    for (const [id, colors] of strips) setState(id, colors);
    fader.to(values, animate);
    labels.update(frame.borders, data.dots.filter((c) => values.get(c.id)!.o), animate);
    paintHighlight();
  }

  const districtAt = (point: maplibregl.PointLike): number | null => {
    const f = map.queryRenderedFeatures(point, { layers: ["districts"] })[0];
    return f ? Number(f.id) : null;
  };
  const stateIn = (district: number | null): number | null => (district === null ? null : (frame.holder[district]?.state ?? null));

  const pickers: ((pick: Pick) => void)[] = [];
  const hoverers: ((district: number | null) => void)[] = [];
  map.on("click", (e) => {
    const district = districtAt(e.point);
    for (const fn of pickers) fn({ district, state: stateIn(district) });
  });
  map.on("mousemove", (e) => {
    const d = districtAt(e.point);
    if (d === hoveredDistrict) return;
    hoveredDistrict = d;
    for (const fn of hoverers) fn(d);
    map.getCanvas().style.cursor = d === null ? "" : "pointer";
    const s = stateIn(d);
    if (s !== hovered) {
      hovered = s;
      paintHighlight();
    }
  });
  map.on("mouseout", () => {
    hovered = hoveredDistrict = null;
    for (const fn of hoverers) fn(null);
    paintHighlight();
  });

  setYear(year, false);
  return {
    map,
    data,
    // after the first picture, so the text does not hold the map up
    notes: new Promise((resolve) => map.once("idle", resolve)).then(() => getJson<Notes>(new URL("notes.json", from))),
    setYear,
    now: () => ({ year: shownYear, borders: frame.borders, holder: frame.holder }),
    select(state, district = null) {
      selected = state;
      place = district;
      paintHighlight();
      paintPlace();
    },
    hover(state) {
      hovered = state;
      paintHighlight();
    },
    edit,
    onHover: (fn) => void hoverers.push(fn),
    fit(state, padRight = 0) {
      const border = frame.borders.find((b) => b.state === state);
      if (!border) return;
      const [w, so, e, n] = boxOfBorder(data, border);
      const pad = { top: 70, left: 30, right: 30 + padRight, bottom: 120 };
      // Already in view: leave the map alone.
      const { width, height } = map.getCanvas().getBoundingClientRect();
      const a = map.project([w, n]);
      const b = map.project([e, so]);
      if (a.x >= pad.left && a.y >= pad.top && b.x <= width - pad.right && b.y <= height - pad.bottom) return;
      // Otherwise pan to it, zooming out if it does not fit, but never in: the reader keeps the context.
      const cam = map.cameraForBounds(
        [
          [w, so],
          [e, n],
        ],
        { padding: pad },
      );
      if (!cam) return;
      map.easeTo({ center: cam.center, zoom: Math.min(cam.zoom ?? map.getZoom(), map.getZoom()), duration: 600 });
    },
    home(padding, animate = false) {
      const { clientWidth: w, clientHeight: h } = container;
      // bounds that do not fit the free space (a tiny window) would make MapLibre give up
      if (w - padding.left - padding.right < 120 || h - padding.top - padding.bottom < 120) padding = { top: 0, left: 0, right: 0, bottom: 0 };
      map.fitBounds(startBounds(w - padding.left - padding.right, h - padding.top - padding.bottom), { padding, duration: animate ? 500 : 0 });
    },
    view: () => {
      const b = map.getBounds();
      return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    },
    cover: (panels) => labels.cover(panels),
    onPick: (fn) => void pickers.push(fn),
    debug: () => ({ stage: shownStage, labels: labels.shown(), states: frame.borders.length }),
  };
}
