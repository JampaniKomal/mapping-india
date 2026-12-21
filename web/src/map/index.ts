// The map, without any UI framework (ported from spike 1, PLAN 3.1). The Svelte app calls
// createAtlas() once, then setYear() as the year changes and select()/hover() as the reader points
// at states.
//
// One GeoJSON source holds the whole current era (shapes, border arcs, capitals); changing the
// year inside an era only fades feature-state values. Moving into another era loads that era's
// file once (cached) and swaps the source's data.
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre 6 runs its worker from a file of its own, which it looks for next to its main file. The
// bundler renames and moves both, so ship the worker as a plain asset and say where it is.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { collection } from "./topo.ts";
import { decodeEra, eraFor, overlordAt, sliceAt, targets, type Era, type Shape } from "./era.ts";
import { Fader } from "./fade.ts";
import { Labels } from "./labels.ts";
import type { EraFile, EraIndex, HistEvent, Polity, Source, Topology } from "./types.ts";

maplibregl.setWorkerUrl(workerUrl);

export const FADE_MS = 300;

export interface AtlasData {
  index: EraIndex;
  polities: Map<string, Polity>;
  events: HistEvent[];
  sources: Record<string, Source>;
  /** first and last year that have an era file */
  first: number;
  last: number;
}

/** Where the map looks: [west, south, east, north], as in `?view=` (the old site's form too). */
export type View = [number, number, number, number];

/** What the map shows in the current year. */
export interface Now {
  year: number;
  /** the era on screen, or null for years no era file covers yet */
  era: string | null;
  /** the states shown, biggest first */
  shapes: Shape[];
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
  data: AtlasData;
  setYear(year: number, animate?: boolean): Promise<void>;
  now(): Now;
  /** Outline a state (the selected one), or none. */
  select(polity: string | null): void;
  /** A lighter outline for the state under the pointer, or none. */
  hover(polity: string | null): void;
  /** Bring a state's shape in the current year into view (room left for a panel on the right). */
  fit(polity: string, padRight?: number): void;
  /** The start view: the subcontinent fitted into the map's box less this padding (the panels). */
  home(padding: Padding, animate?: boolean): void;
  view(): View;
  /** Called with the state clicked on the map, or null for a click on no state. */
  onPick(fn: (polity: string | null) => void): void;
  /** For checks and the tests' browser runs. */
  debug(): { era: string | null; slice: number; labels: number; features: number; selected: string | null };
}

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };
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

/** `eraFolder` names the folder in data/ the era files come from: `eras` (what `npm run build` writes),
 * or another one an author built with `--out` and opens with `?data=`. */
export async function createAtlas(container: HTMLElement, dataUrl: URL, year: number, view?: View, eraFolder = "eras"): Promise<Atlas> {
  const eras = new URL(`${eraFolder}/`, dataUrl);
  const [index, polityList, events, sources, landTopo] = await Promise.all([
    getJson<EraIndex>(new URL("index.json", eras)),
    getJson<Polity[]>(new URL("polities.json", eras)),
    getJson<HistEvent[]>(new URL("events.json", eras)),
    getJson<Record<string, Source>>(new URL("sources.json", eras)),
    getJson<Topology>(new URL("land.topo.json", eras)),
  ]);
  if (!index.eras.length) throw new Error("No era has borders yet: run `npm run build -- --staging`.");
  const polities = new Map(polityList.map((p) => [p.id, p]));
  const data: AtlasData = {
    index,
    polities,
    events,
    sources,
    first: index.eras[0]!.from,
    last: index.eras[index.eras.length - 1]!.to - 1,
  };
  const land = collection(landTopo, landTopo.objects.land!);
  // The basemap folder sits beside the data folder (site/basemap/README.md). MapLibre needs the
  // tile template's braces as they are, not escaped by URL.
  const basemap = new URL("../basemap/", dataUrl);
  const reliefTiles = new URL("relief/{z}/{x}/{y}.webp", basemap).href.replace(/%7B/g, "{").replace(/%7D/g, "}");

  const line = (color: string, w3: number, w7: number, state: string): maplibregl.LayerSpecification => ({
    id: `era-${state}`,
    type: "line",
    source: "era",
    filter: ["==", ["get", "kind"], "arc"],
    layout: { "line-join": "round" },
    paint: {
      "line-color": color,
      "line-width": ["interpolate", ["linear"], ["zoom"], 3, w3, 7, w7],
      "line-opacity": ["coalesce", ["feature-state", state], 0],
    },
  });
  const overlordStrip = (state: "ov" | "ot", dash?: number[]): maplibregl.LayerSpecification => ({
    id: state === "ov" ? "era-overlord-vassal" : "era-overlord-tributary",
    type: "line",
    source: "era",
    filter: ["==", ["get", "kind"], "area"],
    layout: { "line-join": "round" },
    paint: {
      "line-color": ["coalesce", ["feature-state", "ovc"], "#000000"],
      "line-width": ["interpolate", ["linear"], ["zoom"], 3, 2.8, 7, 5.2],
      // For polygon sources MapLibre defines positive line-offset as an inset (inside the border).
      "line-offset": ["interpolate", ["linear"], ["zoom"], 3, 1.4, 7, 2.6],
      "line-opacity": ["*", 0.9, ["coalesce", ["feature-state", state], 0], ["coalesce", ["feature-state", "o"], 0]],
      ...(dash ? { "line-dasharray": dash } : {}),
    },
  });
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
        era: { type: "geojson", data: EMPTY },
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
          id: "era-fill",
          type: "fill",
          source: "era",
          filter: ["==", ["get", "kind"], "area"],
          paint: { "fill-color": ["get", "fill"], "fill-opacity": ["coalesce", ["feature-state", "o"], 0] },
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
        overlordStrip("ov"),
        overlordStrip("ot", [2.2, 1.6]),
        line("#6b5644", 0.6, 1.4, "outer"),
        line("#3b2c20", 0.9, 2.2, "inner"),
        { id: "coast", type: "line", source: "land", paint: { "line-color": "#93a9b1", "line-width": 0.7 } },
        {
          // the selected state's outline (hl = 1), and a lighter one under the pointer
          id: "era-highlight",
          type: "line",
          source: "era",
          filter: ["==", ["get", "kind"], "area"],
          layout: { "line-join": "round" },
          paint: {
            "line-color": "#2b2118",
            "line-width": ["interpolate", ["linear"], ["zoom"], 3, 2.2, 7, 3.4],
            "line-opacity": ["*", ["coalesce", ["feature-state", "hl"], 0], ["coalesce", ["feature-state", "o"], 0]],
          },
        },
        {
          id: "era-capitals",
          type: "circle",
          source: "era",
          filter: ["==", ["get", "kind"], "capital"],
          paint: {
            "circle-radius": 3.2,
            "circle-color": "#2b2118",
            "circle-stroke-color": "#fffaf0",
            "circle-stroke-width": 1.4,
            "circle-opacity": ["coalesce", ["feature-state", "o"], 0],
            "circle-stroke-opacity": ["coalesce", ["feature-state", "o"], 0],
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

  const source = () => map.getSource("era") as maplibregl.GeoJSONSource;
  const fader = new Fader((id, values) => map.setFeatureState({ source: "era", id }, values), FADE_MS);
  const labels = new Labels(map, polities, FADE_MS);
  const cache = new Map<string, Promise<Era>>();
  const loadEra = (id: string, file: string) => {
    let p = cache.get(id);
    if (!p) {
      p = getJson<EraFile>(new URL(file, eras)).then((f) => decodeEra(f, polities));
      p.catch(() => cache.delete(id)); // let a later year try again
      cache.set(id, p);
    }
    return p;
  };

  let current: Era | null = null;
  let wanted = year;
  let shownYear = year;
  let slice = -1;
  let features = 0;
  let selected: string | null = null;
  let hovered: string | null = null;
  // the highlight and overlord-colour values set on the map, so only changes are sent
  let lit = new Map<number, number>();
  let ovColors = new Map<number, string>();

  const shown = (): Shape[] => (current && slice >= 0 ? (current.shapes[slice] ?? []) : []);

  function paintHighlight() {
    const want = new Map<number, number>();
    for (const s of shown()) {
      if (s.polity === selected) want.set(s.id, 1);
      else if (s.polity === hovered) want.set(s.id, HOVER);
    }
    for (const [id, v] of lit) if (!want.has(id) && v) map.setFeatureState({ source: "era", id }, { hl: 0 });
    for (const [id, v] of want) if (lit.get(id) !== v) map.setFeatureState({ source: "era", id }, { hl: v });
    lit = want;
  }

  function paintOverlords(y: number) {
    for (const s of shown()) {
      const o = overlordAt(polities.get(s.polity), y);
      const color = o ? polities.get(o.overlord)?.color : undefined;
      if (color && ovColors.get(s.id) !== color) {
        map.setFeatureState({ source: "era", id: s.id }, { ovc: color });
        ovColors.set(s.id, color);
      }
    }
  }

  function clearEra() {
    map.removeFeatureState({ source: "era" });
    fader.reset();
    lit = new Map();
    ovColors = new Map();
  }

  async function setYear(y: number, animate = true): Promise<void> {
    wanted = y;
    const entry = eraFor(index.eras, y);
    if (!entry) {
      if (current) {
        current = null;
        source().setData(EMPTY);
        clearEra();
        labels.update([], [], animate);
        features = 0;
      }
      slice = -1;
      shownYear = y;
      return;
    }
    if (current?.id !== entry.id) {
      const era = await loadEra(entry.id, entry.file);
      if (wanted !== y) return; // the year moved on while the file loaded
      if (current?.id !== era.id) {
        current = era;
        source().setData(era.source);
        clearEra();
        animate = false;
        features = era.source.features.length;
      }
    }
    const era = current!;
    slice = sliceAt(era, y);
    shownYear = y;
    paintOverlords(y);
    fader.to(targets(era, y), animate);
    labels.update(shown(), era.capitals.filter((c) => c.from <= y && y < c.to), animate);
    paintHighlight();
  }

  // The state under a point, among those shown this year (faded-out shapes are still in the source).
  function polityAt(point: maplibregl.PointLike): string | null {
    const ids = new Map(shown().map((s) => [s.id, s.polity]));
    for (const f of map.queryRenderedFeatures(point, { layers: ["era-fill"] })) {
      const p = ids.get(Number(f.id));
      if (p) return p;
    }
    return null;
  }

  const pickers: ((polity: string | null) => void)[] = [];
  map.on("click", (e) => {
    const p = polityAt(e.point);
    for (const fn of pickers) fn(p);
  });
  map.on("mousemove", (e) => {
    const p = polityAt(e.point);
    map.getCanvas().style.cursor = p ? "pointer" : "";
    if (p !== hovered) {
      hovered = p;
      paintHighlight();
    }
  });
  map.on("mouseout", () => {
    hovered = null;
    paintHighlight();
  });

  await setYear(year, false);
  return {
    map,
    data,
    setYear,
    now: () => ({
      year: shownYear,
      era: current?.id ?? null,
      shapes: [...shown()].sort((a, b) => b.area - a.area),
    }),
    select(polity) {
      selected = polity;
      paintHighlight();
    },
    hover(polity) {
      hovered = polity;
      paintHighlight();
    },
    fit(polity, padRight = 0) {
      const s = shown().find((x) => x.polity === polity);
      if (!s) return;
      const [w, so, e, n] = s.bbox;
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
    onPick: (fn) => void pickers.push(fn),
    debug: () => ({ era: current?.id ?? null, slice, labels: labels.shown(), features, selected }),
  };
}
