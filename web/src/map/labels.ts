// State names, as HTML over the map: the browser shapes every script (docs/SITE.md). The page holds only
// the names that show, and they are measured without asking the browser to lay the page out, so a
// year costs a cheap phone little. Bigger states place first. A name that would cover a capital's dot
// moves just above or below it; one that still collides, or is much bigger than its state on screen,
// stays away. Big states' names keep out from under the panels (collide.ts).
import type { Map as GLMap } from "maplibre-gl";
import type { Dot } from "./atlas.ts";
import type { Border, State } from "./types.ts";
import { place, type Box } from "./collide.ts";

type Size = "l" | "m" | "s";
/** A state's name this year. */
interface Name {
  state: number;
  text: string;
  size: Size;
  km2: number;
  /** where it may hang, the best place first */
  spots: [number, number][];
  w: number;
  h: number;
}
/** A name on screen. */
interface Label {
  el: HTMLDivElement;
  name: Name;
  at: [number, number];
  dx: number;
  dy: number;
}

export class Labels {
  private map: GLMap;
  private states: State[];
  private fadeMs: number;
  private box: HTMLDivElement;
  private measure: (text: string, size: Size) => [number, number];
  private names: Name[] = [];
  private shown = new Map<number, Label>();
  private dots: Dot[] = [];
  private panels: Box[] = [];
  private screen: Box = [0, 0, 0, 0];

  constructor(map: GLMap, states: State[], fadeMs = 300) {
    this.map = map;
    this.states = states;
    this.fadeMs = fadeMs;
    this.box = document.createElement("div");
    this.box.className = "lbls";
    this.box.ariaHidden = "true"; // the same names stand as buttons in the panel
    map.getCanvasContainer().append(this.box);
    this.measure = ruler(this.box);
    const resize = () => {
      const { clientWidth, clientHeight } = map.getContainer();
      this.screen = [0, 0, clientWidth, clientHeight];
    };
    resize();
    map.on("resize", resize);
    map.on("move", () => this.shown.forEach((L) => this.hang(L, false)));
    map.on("moveend", () => this.collide());
  }

  /** The panels over the map, in px from its corner, for names to keep out from under. */
  cover(panels: Box[]): void {
    this.panels = panels;
    this.collide();
  }

  /** One name per border in force, at its label point. */
  update(borders: Border[], capitals: Dot[]): void {
    this.dots = capitals;
    this.names = borders.map((b) => {
      const text = b.short_name ?? this.states[b.state]!.short_name;
      const size = b.km2 > 1e6 ? "l" : b.km2 > 2e5 ? "m" : "s";
      const [w, h] = this.measure(text, size);
      return { state: b.state, text, size, km2: b.km2, spots: b.also ? [b.at, ...b.also] : [b.at], w, h };
    });
    this.collide();
  }

  /** Decide which names show, and where. */
  collide(): void {
    const { map, names, shown } = this;
    const z = map.getZoom();
    const at = names.map((n) => {
      // metres per pixel at this latitude (512 px tiles)
      const mpp = (40075016.686 * Math.cos((n.spots[0]![1] * Math.PI) / 180)) / (512 * 2 ** z);
      return { spots: n.spots.map((s) => map.project(s)), w: n.w, h: n.h, areaPx: (n.km2 * 1e6) / (mpp * mpp) };
    });
    const dots = this.dots.filter((c) => c.zoom <= z).map((c) => map.project(c.coordinates));
    const places = place(at, dots, this.screen, this.panels);
    const gone = new Set(shown.keys());
    names.forEach((name, i) => {
      const p = places[i];
      if (!p) return;
      gone.delete(name.state);
      const L = shown.get(name.state) ?? this.add(name);
      if (L.name.text !== name.text) L.el.textContent = name.text;
      if (L.name.size !== name.size) L.el.className = `lbl ${name.size}`;
      L.name = name;
      L.at = name.spots[p.spot]!;
      L.dx = p.dx;
      L.dy = p.dy;
      this.hang(L);
    });
    for (const state of gone) {
      const { el } = shown.get(state)!;
      shown.delete(state);
      el.classList.add("gone");
      setTimeout(() => el.remove(), this.fadeMs);
    }
  }

  private add(name: Name): Label {
    const el = document.createElement("div");
    el.className = `lbl ${name.size} gone`;
    el.textContent = name.text;
    this.box.append(el);
    requestAnimationFrame(() => this.shown.get(name.state)?.el === el && el.classList.remove("gone"));
    const L: Label = { el, name, at: name.spots[0]!, dx: 0, dy: 0 };
    this.shown.set(name.state, L);
    return L;
  }

  /** Put a name in its place on screen: on whole pixels, sharp, unless the map is moving. */
  private hang({ el, name, at, dx, dy }: Label, still = true): void {
    const p = this.map.project(at);
    let x = p.x + dx - name.w / 2,
      y = p.y + dy - name.h / 2;
    if (still) [x, y] = [Math.round(x), Math.round(y)];
    el.style.transform = `translate(${x}px,${y}px)`;
  }

  /** For checks: how many names are showing. */
  count(): number {
    return this.shown.size;
  }
}

/** Measures names in px from their font alone, as app.css sets it for each size. */
function ruler(box: HTMLElement): (text: string, size: Size) => [number, number] {
  const pen = document.createElement("canvas").getContext("2d")!;
  const fonts = Object.fromEntries(
    (["l", "m", "s"] as const).map((size) => {
      const el = document.createElement("div");
      el.className = `lbl ${size}`;
      box.append(el);
      const { fontStyle, fontWeight, fontSize, fontFamily, letterSpacing, lineHeight, textTransform } = getComputedStyle(el);
      const font = { css: `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`, gap: parseFloat(letterSpacing) || 0, high: parseFloat(lineHeight), caps: textTransform === "uppercase" };
      el.remove();
      return [size, font];
    }),
  );
  const known = new Map<string, [number, number]>();
  return (text, size) => {
    const key = size + text;
    let wh = known.get(key);
    if (!wh) {
      const { css, gap, high, caps } = fonts[size]!;
      pen.font = css;
      wh = [Math.round(pen.measureText(caps ? text.toUpperCase() : text).width + gap * text.length), Math.round(high)];
      known.set(key, wh);
    }
    return wh;
  };
}
