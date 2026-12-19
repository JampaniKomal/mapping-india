// The map, without any UI framework (ported from spike 1, PLAN 3.1). The Svelte app calls
// createAtlas() once and then setYear() as the year changes.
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
import { decodeEra, eraFor, sliceAt, targets, type Era } from "./era.ts";
import { Fader } from "./fade.ts";
import { Labels } from "./labels.ts";
import type { EraFile, EraIndex, HistEvent, Polity, Topology } from "./types.ts";

maplibregl.setWorkerUrl(workerUrl);

export const FADE_MS = 300;

export interface AtlasData {
  index: EraIndex;
  polities: Map<string, Polity>;
  events: HistEvent[];
  /** first and last year that have an era file */
  first: number;
  last: number;
}

export interface Atlas {
  map: maplibregl.Map;
  data: AtlasData;
  setYear(year: number, animate?: boolean): Promise<void>;
  /** For checks and the tests' browser runs. */
  debug(): { era: string | null; slice: number; labels: number; features: number };
}

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

async function getJson<T>(url: URL): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url.pathname}: ${r.status} ${r.statusText}`);
  return (await r.json()) as T;
}

/** Tall phone screens fit the north–south extent and let the far west and east crop off. */
export function startBounds(width: number, height: number): [[number, number], [number, number]] {
  return width / height < 0.8 ? [[70, 6], [90, 35]] : [[61, 5], [97, 36.5]];
}

export async function createAtlas(container: HTMLElement, dataUrl: URL, year: number): Promise<Atlas> {
  const eras = new URL("eras/", dataUrl);
  const [index, polityList, events, landTopo] = await Promise.all([
    getJson<EraIndex>(new URL("index.json", eras)),
    getJson<Polity[]>(new URL("polities.json", eras)),
    getJson<HistEvent[]>(new URL("events.json", eras)),
    getJson<Topology>(new URL("land.topo.json", eras)),
  ]);
  if (!index.eras.length) throw new Error("No era has borders yet: run `npm run build -- --staging`.");
  const polities = new Map(polityList.map((p) => [p.id, p]));
  const data: AtlasData = {
    index,
    polities,
    events,
    first: index.eras[0]!.from,
    last: index.eras[index.eras.length - 1]!.to - 1,
  };
  const land = collection(landTopo, landTopo.objects.land!);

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
  const map = new maplibregl.Map({
    container,
    bounds: startBounds(container.clientWidth || innerWidth, container.clientHeight || innerHeight),
    // the timeline and the year on its handle cover about the bottom 90 px
    fitBoundsOptions: { padding: { top: 20, left: 20, right: 20, bottom: 95 } },
    minZoom: 2.5,
    maxZoom: 9,
    renderWorldCopies: false,
    // a flat map: no rotating or tilting by accident
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false, // added top-right below, so the bottom stays free for the timeline
    style: {
      version: 8,
      sources: {
        land: { type: "geojson", data: land },
        era: { type: "geojson", data: EMPTY },
      },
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
        line("#6b5644", 0.6, 1.4, "outer"),
        line("#3b2c20", 0.9, 2.2, "inner"),
        { id: "coast", type: "line", source: "land", paint: { "line-color": "#93a9b1", "line-width": 0.7 } },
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
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "Coastline: Natural Earth" }), "top-right");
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
  let slice = -1;
  let features = 0;

  async function setYear(y: number, animate = true): Promise<void> {
    wanted = y;
    const entry = eraFor(index.eras, y);
    if (!entry) {
      if (current) {
        current = null;
        source().setData(EMPTY);
        map.removeFeatureState({ source: "era" });
        fader.reset();
        labels.update([], [], animate);
        features = 0;
      }
      return;
    }
    if (current?.id !== entry.id) {
      const era = await loadEra(entry.id, entry.file);
      if (wanted !== y) return; // the year moved on while the file loaded
      if (current?.id !== era.id) {
        current = era;
        source().setData(era.source);
        map.removeFeatureState({ source: "era" });
        fader.reset();
        animate = false;
        features = era.source.features.length;
      }
    }
    const era = current!;
    slice = sliceAt(era, y);
    fader.to(targets(era, y), animate);
    labels.update(era.shapes[slice] ?? [], era.capitals.filter((c) => c.from <= y && y < c.to), animate);
  }

  await setYear(year, false);
  return {
    map,
    data,
    setYear,
    debug: () => ({ era: current?.id ?? null, slice, labels: labels.shown(), features }),
  };
}
