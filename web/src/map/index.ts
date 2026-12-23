// The map, without any UI framework. The Svelte app calls createAtlas() once, then setYear() as the
// year changes and select()/hover() as the reader points at states.
//
// The states are drawn by our own layers (paint.ts) over MapLibre's land, relief and rivers. Changing
// the year only fades a table of colours (atlas.ts), so any year is one step away from any other and
// nothing loads on the way.
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre 6 runs its worker from a file of its own, which it looks for next to its main file. The
// bundler renames and moves both, so ship the worker as a plain asset and say where it is.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { feature } from "topojson-client";
import type { RegionsTopology } from "../../../scripts/lib/regions.mjs";
import { boxOfBorder, decode, districtUnder, edgesOf, frameAt, lookAt, stage, type Atlas as Data, type Frame } from "./atlas.ts";
import { Fader } from "./fade.ts";
import type { Box as ScreenBox } from "./collide.ts";
import { Labels } from "./labels.ts";
import { Painter, type Drafted } from "./paint.ts";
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

/** What the reader clicked: a district, and the state that holds it this year (both null at sea), and
 * where. */
export interface Pick {
  district: number | null;
  state: number | null;
  at: maplibregl.LngLat;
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
  /** read them (again) */
  readNotes(): Promise<Notes>;
  setYear(year: number, animate?: boolean): void;
  now(): Now;
  /** Outline a state (the selected one) and a district (the place clicked), or none. */
  select(state: number | null, district?: number | null): void;
  /** A lighter outline for the state under the pointer, or none. */
  hover(state: number | null): void;
  /** Edit mode: show every district's edge and this draft land; null leaves it. */
  edit(draft: Drafted | null): void;
  /** The district under the pointer, for the editor's hint. */
  onHover(fn: (district: number | null) => void): void;
  /** Bring a state's land in the current year into the map's box less this padding (the panels). */
  fit(state: number, padding: Padding, animate?: boolean): void;
  /** Move the map if this spot is not in its box less this padding. */
  show(at: { lng: number; lat: number }, padding: Padding): void;
  /** The start view: the subcontinent fitted into the map's box less this padding (the panels). */
  home(padding: Padding, animate?: boolean): void;
  view(): View;
  /** Closer in (1) or further out (-1). */
  zoom(by: number): void;
  /** The panels over the map, in px from its corner: big states' names keep out from under them. */
  cover(panels: ScreenBox[]): void;
  onPick(fn: (pick: Pick) => void): void;
  /** For checks and the share pages: which map is on screen, and how much is on it. */
  debug(): { stage: number; labels: number; states: number };
}

const HOVER = 0.55;

async function getJson<T>(url: URL, cache: RequestCache = "default"): Promise<T> {
  const r = await fetch(url, { cache });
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
  const both = (cache?: RequestCache) =>
    Promise.all([getJson<RegionsTopology & { fit?: string }>(new URL("regions.topo.json", from), cache), getJson<AtlasFile>(new URL("borders.json", from), cache)]);
  let [[topo, file], landTopo] = await Promise.all([both(), getJson<{ objects: { land: object } }>(new URL("land.topo.json", from))]);
  // The borders name the pieces of land by number, so the two files must come from one build: just after
  // the site changed, a browser may still hold an older copy of one of them.
  if (topo.fit !== file.fit) [topo, file] = await both("reload");
  if (topo.fit !== file.fit) throw new Error("the site is being updated right now. Please reload the page in a minute.");
  if (!file.borders.length) throw new Error("No borders yet: run `npm run build`.");
  const data = decode(topo, file);
  const land = feature(landTopo, landTopo.objects.land) as GeoJSON.FeatureCollection;
  // The basemap folder sits beside the data folder (site/basemap/README.md). MapLibre needs the
  // tile template's braces as they are, not escaped by URL.
  const basemap = new URL("../basemap/", dataUrl);
  const reliefTiles = new URL("relief/{z}/{x}/{y}.webp", basemap).href.replace(/%7B/g, "{").replace(/%7D/g, "}");

  const map = new maplibregl.Map({
    container,
    ...(view
      ? // a shared view: the same box, whatever the screen
        { bounds: [[view[0], view[1]], [view[2], view[3]]] as [[number, number], [number, number]] }
      : {
          // before it draws, the page fits it into the space its panels leave: home()
          bounds: startBounds(container.clientWidth || innerWidth, container.clientHeight || innerHeight),
        }),
    // The land, rivers and relief stop at this box, so the map never shows past it.
    maxBounds: MAP_BOX,
    minZoom: 2, // a phone held sideways; a bigger screen stops where the box above fills it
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
        // transparent shading tiles, z3-6 (MapLibre stretches z6 when you zoom in further)
        relief: { type: "raster", tiles: [reliefTiles], tileSize: 256, minzoom: 3, maxzoom: 6, bounds: [...MAP_BOX[0], ...MAP_BOX[1]] },
        lakes: { type: "geojson", data: new URL("lakes.json", basemap).href },
        rivers: { type: "geojson", data: new URL("rivers.json", basemap).href },
      },
      // Bottom to top: sea, land, (states), relief, lakes, rivers, (borders), coast, (the selected
      // outline and the capitals). paint.ts puts those in brackets between these.
      layers: [
        { id: "sea", type: "background", paint: { "background-color": "#c9d8de" } },
        { id: "land", type: "fill", source: "land", paint: { "fill-color": "#efe8d8" } },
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
        { id: "coast", type: "line", source: "land", paint: { "line-color": "#93a9b1", "line-width": 0.7 } },
      ],
    },
  });
  map.touchZoomRotate.disableRotation();
  // not "load": that waits for the relief to arrive, and the states can show without it
  await map.once("style.load");

  const painter = new Painter(map, data);
  const fader = new Fader(new Float32Array(data.rows.mark * 4), [data.rows.outline, data.rows.left], () => painter.show(fader.now), FADE_MS);
  const labels = new Labels(map, data.states, FADE_MS);

  let frame: Frame = frameAt(data, year);
  let shownYear = year;
  let shownStage = -1;
  let selected: number | null = null;
  let place: number | null = null;
  let hovered: number | null = null;
  let hoveredDistrict: number | null = null;

  /** The outlines: the selected state's, a lighter one for the state under the pointer, and dashes
   * round the district clicked. */
  function paintMarks() {
    const lit = new Map<number, number>();
    if (hovered !== null) for (const k of edgesOf(data, frame, hovered)) lit.set(k, HOVER);
    if (selected !== null) for (const k of edgesOf(data, frame, selected)) lit.set(k, 1);
    const round: number[] = [];
    if (place !== null) data.left.forEach((l, k) => (l === place) !== (data.right[k] === place) && round.push(k));
    painter.mark(lit, round);
  }

  function setYear(y: number, animate = true): void {
    shownYear = y;
    const at = stage(data, y);
    if (at === shownStage) return; // nothing changed between the two years
    shownStage = at;
    frame = frameAt(data, y);
    const look = lookAt(data, frame, y);
    fader.to(look, animate);
    labels.update(frame.borders, data.dots.filter((_, i) => look[(data.rows.capital + i) * 4 + 3]));
    if (hoveredDistrict !== null) hovered = stateIn(hoveredDistrict); // another state may hold the land under the pointer now
    if (selected !== null || hovered !== null) paintMarks();
  }

  const stateIn = (district: number | null): number | null => (district === null ? null : (frame.holder[district]?.state ?? null));

  const pickers: ((pick: Pick) => void)[] = [];
  const hoverers: ((district: number | null) => void)[] = [];
  map.on("click", (e) => {
    const district = districtUnder(data, e.lngLat.lng, e.lngLat.lat);
    for (const fn of pickers) fn({ district, state: stateIn(district), at: e.lngLat });
  });
  map.on("mousemove", (e) => {
    const d = districtUnder(data, e.lngLat.lng, e.lngLat.lat);
    if (d === hoveredDistrict) return;
    hoveredDistrict = d;
    for (const fn of hoverers) fn(d);
    map.getCanvas().style.cursor = d === null ? "" : "pointer";
    const s = stateIn(d);
    if (s !== hovered) {
      hovered = s;
      paintMarks();
    }
  });
  map.on("mouseout", () => {
    hovered = hoveredDistrict = null;
    for (const fn of hoverers) fn(null);
    paintMarks();
  });

  /** The map's box in px less the padding: left, top, right, bottom. All of it if the padding leaves
   * next to nothing (a tiny window), where MapLibre would give up. */
  function room(p: Padding): { pad: Padding; box: ScreenBox } {
    const { clientWidth: w, clientHeight: h } = container;
    const pad = w - p.left - p.right < 60 || h - p.top - p.bottom < 60 ? { top: 0, left: 0, right: 0, bottom: 0 } : p;
    return { pad, box: [pad.left, pad.top, w - pad.right, h - pad.bottom] };
  }

  /** Go to this view, unless the map is there already. */
  function moveTo(center: maplibregl.LngLatLike, zoom: number, duration: number): void {
    const away = map.project(center).dist(map.project(map.getCenter()));
    if (away > 0.5 || Math.abs(zoom - map.getZoom()) > 0.001) map.easeTo({ center, zoom, duration });
  }

  // the notes go by the borders' numbers: an older copy is fetched again
  const readNotes = async () => {
    const url = new URL("notes.json", from),
      n = await getJson<Notes>(url);
    return n.generated === file.generated ? n : getJson<Notes>(url, "reload");
  };
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  setYear(year, false);
  return {
    map,
    data,
    // after the first picture, so the text does not hold the map up
    notes: new Promise((resolve) => map.once("idle", resolve)).then(() => readNotes().catch(() => wait(3000).then(readNotes))),
    readNotes,
    setYear,
    now: () => ({ year: shownYear, borders: frame.borders, holder: frame.holder }),
    select(state, district = null) {
      selected = state;
      place = district;
      paintMarks();
    },
    hover(state) {
      hovered = state;
      paintMarks();
    },
    edit: (draft) => painter.draft(draft),
    onHover: (fn) => void hoverers.push(fn),
    fit(state, padding, animate = true) {
      const border = frame.borders.find((b) => b.state === state);
      if (!border) return;
      const [w, so, e, n] = boxOfBorder(data, border);
      const { pad, box } = room(padding);
      // Already in view: leave the map alone.
      const a = map.project([w, n]);
      const b = map.project([e, so]);
      if (a.x >= box[0] && a.y >= box[1] && b.x <= box[2] && b.y <= box[3]) return;
      // Otherwise pan to it, zooming out if it does not fit, but never in: the reader keeps the context.
      const cam = map.cameraForBounds(
        [
          [w, so],
          [e, n],
        ],
        { padding: pad },
      );
      if (cam?.center) moveTo(cam.center, Math.min(cam.zoom ?? map.getZoom(), map.getZoom()), animate ? 600 : 0);
    },
    show(at, padding) {
      const { box } = room(padding);
      const { clientWidth: w, clientHeight: h } = container;
      const p = map.project(at);
      const x = p.x < box[0] || p.x > box[2] ? (box[0] + box[2]) / 2 : p.x;
      const y = p.y < box[1] || p.y > box[3] ? (box[1] + box[3]) / 2 : p.y;
      if (x === p.x && y === p.y) return;
      // A small screen may show the whole height of the map, which then cannot move: go closer in.
      const [a, b] = MAP_BOX.map((corner) => map.project(corner)) as [maplibregl.Point, maplibregl.Point];
      const closer = Math.max(1, x / (p.x - a.x), (w - x) / (b.x - p.x), y / (p.y - b.y), (h - y) / (a.y - p.y));
      map.easeTo({ center: at, zoom: map.getZoom() + Math.log2(closer), offset: [x - w / 2, y - h / 2], duration: 400 });
    },
    home(padding, animate = false) {
      const { pad, box } = room(padding);
      const cam = map.cameraForBounds(startBounds(box[2] - box[0], box[3] - box[1]), { padding: pad });
      if (cam?.center) moveTo(cam.center, cam.zoom ?? map.getZoom(), animate ? 500 : 0);
    },
    view: () => {
      const b = map.getBounds();
      return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
    },
    zoom: (by) => void map.easeTo({ zoom: map.getZoom() + by, duration: 250 }),
    cover: (panels) => labels.cover(panels),
    onPick: (fn) => void pickers.push(fn),
    debug: () => ({ stage: shownStage, labels: labels.count(), states: frame.borders.length }),
  };
}
