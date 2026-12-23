// State names as HTML markers (STACK.md: the browser shapes every script; ≤ 60 labels per view),
// with our own collision pass. Bigger states place first. A label that would cover a capital dot
// moves just above or below it; a label that still collides, or is much bigger than its state on
// screen, hides. Big states' names keep out from under the panels (collide.ts).
import * as maplibregl from "maplibre-gl";
import type { Dot } from "./atlas.ts";
import type { Border, State } from "./types.ts";
import { place, type Box } from "./collide.ts";

interface Label {
  marker: maplibregl.Marker;
  el: HTMLDivElement;
  size: "l" | "m" | "s";
  area: number;
  /** where it may hang, the best place first, and where it hangs now */
  spots: [number, number][];
  at: [number, number];
  w: number;
  h: number;
  hidden: boolean;
  dx: number;
  dy: number;
}

export class Labels {
  private labels = new Map<number, Label>();
  private dots: Dot[] = [];
  private panels: Box[] = [];

  constructor(private map: maplibregl.Map, private states: State[], private fadeMs = 300) {
    map.on("moveend", () => this.collide());
  }

  /** The panels over the map, in px from its corner, for labels to keep out from under. */
  cover(panels: Box[]): void {
    this.panels = panels;
    this.collide();
  }

  /** Show one label per border in force, at its label point. */
  update(borders: Border[], capitals: Dot[], animate: boolean): void {
    this.dots = capitals;
    const seen = new Set<number>();
    const toMeasure: Label[] = [];
    for (const b of borders) {
      seen.add(b.state);
      const state = this.states[b.state]!;
      const text = b.short_name ?? state.short_name;
      const size = b.km2 > 1e6 ? "l" : b.km2 > 2e5 ? "m" : "s";
      let L = this.labels.get(b.state);
      if (!L) {
        // MapLibre writes its own inline opacity on the marker element, so fades go on an inner one
        const wrap = document.createElement("div");
        const el = document.createElement("div");
        wrap.appendChild(el);
        el.className = `lbl ${size} gone`;
        el.textContent = text;
        el.title = state.name;
        const marker = new maplibregl.Marker({ element: wrap, anchor: "center" }).setLngLat(b.at).addTo(this.map);
        L = { marker, el, size, area: b.km2, spots: [b.at], at: b.at, w: 0, h: 0, hidden: false, dx: 0, dy: 0 };
        this.labels.set(b.state, L);
        toMeasure.push(L);
        const el2 = el;
        requestAnimationFrame(() => el2.classList.remove("gone"));
      } else {
        L.el.classList.remove("gone");
        if (L.size !== size || L.el.textContent !== text) {
          L.el.classList.replace(L.size, size);
          L.size = size;
          L.el.textContent = text;
          toMeasure.push(L);
        }
      }
      L.area = b.km2;
      L.spots = b.also ? [b.at, ...b.also] : [b.at];
    }
    // read every size after all the writes: one layout, not one per label
    for (const L of toMeasure) {
      L.w = L.el.offsetWidth;
      L.h = L.el.offsetHeight;
    }
    for (const [id, L] of this.labels) {
      if (seen.has(id)) continue;
      this.labels.delete(id);
      L.el.classList.add("gone");
      setTimeout(() => L.marker.remove(), animate ? this.fadeMs : 0);
    }
    this.collide();
  }

  collide(): void {
    const z = this.map.getZoom();
    const list = [...this.labels.values()];
    const at = list.map((L) => {
      // metres per pixel at this latitude (512 px tiles)
      const mpp = (40075016.686 * Math.cos((L.spots[0]![1] * Math.PI) / 180)) / (512 * 2 ** z);
      return { spots: L.spots.map((s) => this.map.project(s)), w: L.w, h: L.h, areaPx: (L.area * 1e6) / (mpp * mpp) };
    });
    const dots = this.dots.filter((c) => c.zoom <= z).map((c) => this.map.project(c.coordinates));
    const { clientWidth: w, clientHeight: h } = this.map.getContainer();
    const places = place(at, dots, [0, 0, w, h], this.panels);
    list.forEach((L, i) => {
      const p = places[i];
      if (L.hidden !== !p) {
        L.hidden = !p;
        L.el.classList.toggle("hidden", !p);
      }
      if (!p) return;
      const spot = L.spots[p.spot]!;
      if (spot[0] !== L.at[0] || spot[1] !== L.at[1]) {
        L.at = spot;
        L.marker.setLngLat(spot);
      }
      if (p.dx !== L.dx || p.dy !== L.dy) {
        L.dx = p.dx;
        L.dy = p.dy;
        L.marker.setOffset([p.dx, p.dy]);
      }
    });
  }

  /** For checks: how many labels are showing. */
  shown(): number {
    return [...this.labels.values()].filter((L) => !L.hidden).length;
  }
}
