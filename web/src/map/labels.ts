// State names as HTML markers (STACK.md: the browser shapes every script; ≤ 60 labels per view),
// with our own collision pass. Bigger states place first. A label that would cover a capital dot
// moves just above or below it; a label that still collides, or is much bigger than its state on
// screen, hides.
import * as maplibregl from "maplibre-gl";
import type { Dot } from "./atlas.ts";
import type { Border, State } from "./types.ts";
import { place } from "./collide.ts";

interface Label {
  marker: maplibregl.Marker;
  el: HTMLDivElement;
  size: "l" | "m" | "s";
  area: number;
  lngLat: [number, number];
  w: number;
  h: number;
  hidden: boolean;
  dy: number;
}

export class Labels {
  private labels = new Map<number, Label>();
  private dots: Dot[] = [];

  constructor(private map: maplibregl.Map, private states: State[], private fadeMs = 300) {
    map.on("moveend", () => this.collide());
  }

  /** Show one label per border in force, at its label point. */
  update(borders: Border[], capitals: Dot[], animate: boolean): void {
    this.dots = capitals;
    const seen = new Set<number>();
    const toMeasure: Label[] = [];
    for (const b of borders) {
      seen.add(b.state);
      const size = b.km2 > 1e6 ? "l" : b.km2 > 2e5 ? "m" : "s";
      let L = this.labels.get(b.state);
      if (!L) {
        // MapLibre writes its own inline opacity on the marker element, so fades go on an inner one
        const wrap = document.createElement("div");
        const el = document.createElement("div");
        wrap.appendChild(el);
        const state = this.states[b.state]!;
        el.className = `lbl ${size} gone`;
        el.textContent = state.short_name;
        el.title = state.name;
        const marker = new maplibregl.Marker({ element: wrap, anchor: "center" }).setLngLat(b.at).addTo(this.map);
        L = { marker, el, size, area: b.km2, lngLat: b.at, w: 0, h: 0, hidden: false, dy: 0 };
        this.labels.set(b.state, L);
        toMeasure.push(L);
        const el2 = el;
        requestAnimationFrame(() => el2.classList.remove("gone"));
      } else {
        L.el.classList.remove("gone");
        if (L.size !== size) {
          L.el.classList.replace(L.size, size);
          L.size = size;
          toMeasure.push(L);
        }
        L.marker.setLngLat(b.at);
      }
      L.area = b.km2;
      L.lngLat = b.at;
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
      const p = this.map.project(L.lngLat);
      // metres per pixel at this latitude (512 px tiles)
      const mpp = (40075016.686 * Math.cos((L.lngLat[1] * Math.PI) / 180)) / (512 * 2 ** z);
      return { x: p.x, y: p.y, w: L.w, h: L.h, areaPx: (L.area * 1e6) / (mpp * mpp) };
    });
    const dots = this.dots.filter((c) => c.zoom <= z).map((c) => this.map.project(c.coordinates));
    const dys = place(at, dots);
    list.forEach((L, i) => {
      const dy = dys[i];
      const hidden = dy == null;
      if (L.hidden !== hidden) {
        L.hidden = hidden;
        L.el.classList.toggle("hidden", hidden);
      }
      if (!hidden && dy !== L.dy) {
        L.dy = dy;
        L.marker.setOffset([0, dy]);
      }
    });
  }

  /** For checks: how many labels are showing. */
  shown(): number {
    return [...this.labels.values()].filter((L) => !L.hidden).length;
  }
}
