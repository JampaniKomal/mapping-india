<script lang="ts">
  // The app shell: the map, the title with the disclaimer, the side panel (states, a state's
  // details, events), the About dialog, the event caption, and the timeline with Play.
  import { onMount, tick } from "svelte";
  import { createAtlas, type Atlas, type Now } from "./map/index.ts";
  import Tape from "./Tape.svelte";
  import Lab from "./Lab.svelte";
  import Panel from "./Panel.svelte";
  import About from "./About.svelte";
  import { keyYear, segments, ticks } from "./timeline.ts";
  import { formatView, parseView, recentEvent } from "./panels.ts";

  const params = new URLSearchParams(location.search);
  // The data sits beside the page: site/index.html reads site/data/. `?data=` picks another era
  // folder in data/, one an author built with `npm run build -- --out <name>` (AUTHORING_BRIEF).
  const dataUrl = new URL("data/", document.baseURI);
  const eraFolder = /^[\w-]+$/.test(params.get("data") ?? "") ? params.get("data")! : "eras";
  const NARROW = 720;
  // `npm run build:share` (PLAN 3.8) writes a page per decade, e.g. 400/ for 400–409 CE, so a shared
  // link previews the right map. Those pages carry their year, and the address moves between them.
  const meta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;
  const pageYear = Number(meta("share-year")) || 1;
  const sharePages = meta("share-pages") === "decades";
  const siteRoot = new URL("./", document.baseURI);

  let container: HTMLDivElement;
  let atlas = $state.raw<Atlas | null>(null); // raw: the map and its data need no deep proxy
  let error = $state<string | null>(null);
  let year = $state(Number(params.get("year")) || pageYear);
  let playing = $state(false);
  let now = $state.raw<Now | null>(null);
  let selected = $state<string | null>(params.get("state"));
  let hovered = $state<string | null>(null);
  // the view goes into the address only once the reader has moved the map
  let view = $state<string | null>(params.get("view") && formatView(parseView(params.get("view"))!));
  // phones start with the panel folded, so the map shows
  // open from the start where it leaves the map room beside it (not on phones or portrait tablets)
  let panelOpen = $state(innerWidth >= 1000 || !!params.get("state"));
  let tab = $state<"states" | "events">("states");
  let aboutOpen = $state(false);
  // how much of the bottom the timeline covers (measured once it is drawn)
  let dockH = $state(130);
  // "Try options" (?lab): timeline designs side by side, until one is chosen
  const lab = params.has("lab");
  type Variant = "thermo" | "tube" | "both" | "fine";
  // The timeline design. "tube" chosen 21 Dec 2026; the others are kept and can be put back here.
  const TIMELINE: Variant = "tube";
  let variant = $state<Variant>((lab && (localStorage.getItem("lab-timeline") as Variant)) || TIMELINE);
  // Until the reader moves the map, it keeps the subcontinent centred in the space the panels leave,
  // whatever the window's size; a shared view counts as moved.
  let userMoved = !!params.get("view");

  const data = $derived(atlas?.data);
  const ribbon = $derived(data ? segments(data.index) : []);
  const eventTicks = $derived(data ? ticks(data.events, data.first, data.last) : []);
  const caption = $derived(data && now ? recentEvent(data.events, now.year) : null);

  /** The map's box less what the title, the panel, the event caption and the timeline cover. */
  function freePadding() {
    const W = container.clientWidth,
      H = container.clientHeight;
    const pad = { top: 20, left: 20, right: 20, bottom: dockH + 44 };
    const panel = document.querySelector(".chrome .panel")?.getBoundingClientRect();
    if (W >= NARROW) {
      if (panel && panelOpen) pad.right = W - panel.left + 12;
    } else {
      // phones: the title and the folded panel sit across the top
      const tops = [...document.querySelectorAll(".chrome > *")].map((e) => e.getBoundingClientRect().bottom);
      pad.top = Math.max(20, ...tops) + 8;
    }
    pad.bottom = Math.min(pad.bottom, H * 0.45);
    return pad;
  }
  async function home(animate = false) {
    if (!atlas || userMoved) return;
    await tick();
    atlas.home(freePadding(), animate);
  }

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : String(e));

  onMount(() => {
    // The poster (a picture of this page's map, PLAN 3.7) shows while the code and the map load. It
    // moves into the map's box, under the title and panels, and fades once the map has drawn.
    const poster = document.querySelector<HTMLElement>(".poster");
    if (poster) container.append(poster);
    createAtlas(container, dataUrl, year, parseView(params.get("view")) ?? undefined, eraFolder)
      .then((a) => {
        atlas = a;
        year = Math.max(a.data.first, Math.min(a.data.last, year));
        if (selected && !a.data.polities.has(selected)) selected = null;
        now = a.now();
        a.onPick((p) => {
          selected = p;
          if (p) {
            tab = "states";
            panelOpen = true;
          }
        });
        // a move the reader made (drag, wheel, pinch, keys) has an originalEvent; ours do not
        a.map.on("movestart", (e) => {
          if ((e as { originalEvent?: Event }).originalEvent) userMoved = true;
        });
        a.map.on("moveend", () => {
          if (userMoved) view = formatView(a.view());
        });
        new ResizeObserver(() => home()).observe(container);
        home();
        (window as unknown as { atlas: Atlas }).atlas = a; // for checks from the browser console
        if (poster)
          a.map.once("idle", () => {
            poster.classList.add("gone");
            setTimeout(() => poster.remove(), 400);
          });
      })
      .catch(fail);
  });

  // Every year change moves the map, then the panels read what it shows.
  $effect(() => {
    if (!atlas) return;
    const a = atlas;
    a.setYear(year)
      .then(() => (now = a.now()))
      .catch(fail);
  });
  $effect(() => atlas?.select(selected));
  // the panel opening or closing, or the timeline changing height, re-centres the map
  $effect(() => {
    void panelOpen;
    void dockH;
    home(true);
  });
  $effect(() => atlas?.hover(hovered));

  // Picking a state from the list flies to it; picking on the map does not (it is already in view).
  function choose(id: string | null) {
    selected = id;
    if (id && atlas) {
      userMoved = true; // the reader asked to look at this state: a resize should not jump back
      atlas.fit(id, innerWidth >= NARROW ? 340 : 0);
    }
  }
  function go(y: number) {
    playing = false;
    year = y;
  }

  // Keep ?year=&view=&state= in the address so links share what is on screen, at most every
  // 400 ms: Play changes the year 25 times a second, and browsers refuse too many address changes.
  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const y = year,
      v = view,
      s = selected;
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const url = new URL(location.href);
      if (sharePages) {
        const decade = Math.floor(y / 10) * 10;
        url.pathname = new URL(decade ? `${decade}/` : "./", siteRoot).pathname;
        // the same title the decade's page has (scripts/share.mjs), so tabs and bookmarks match
        document.title = decade ? `South Asia in ${Math.max(decade, data?.first ?? 1)}–${decade + 9} CE · Mapping India` : "Mapping India";
      }
      url.searchParams.set("year", String(y));
      if (v) url.searchParams.set("view", v);
      if (s) url.searchParams.set("state", s);
      else url.searchParams.delete("state");
      url.search = url.search.replaceAll("%2C", ","); // view=72.10,8.00,… reads better than %2C
      history.replaceState(null, "", url);
    }, 400);
  });

  // Keys: ← → a year (Shift: ten), Home / End, Space to play or pause, Escape to close a state's
  // details. Not while typing in a field or with a dialog open, and Space on a button is left to the
  // button. Caught on the way down (capture), so a focused map does not also pan with the arrows;
  // it keeps + and − for zoom.
  function onkeydown(e: KeyboardEvent) {
    if (!data || aboutOpen || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement;
    if (t.closest("textarea, select, [contenteditable]") || (t instanceof HTMLInputElement && t.type !== "range")) return;
    if (e.key === "Escape" && selected) {
      selected = null;
      return;
    }
    if (e.code === "Space") {
      if (t.closest("button, a")) return;
      e.preventDefault();
      e.stopPropagation();
      playing = !playing;
      return;
    }
    const y = keyYear(e.key, e.shiftKey, year, data.first, data.last);
    if (y == null) return;
    e.preventDefault(); // the slider would also move by its own step
    e.stopPropagation(); // and the map would pan
    playing = false;
    year = y;
  }
</script>

<svelte:window onkeydowncapture={onkeydown} />

<div class="map" bind:this={container} aria-label="Map of South Asia"></div>
<div class="grain" aria-hidden="true"></div>

{#if error}
  <p class="note" role="alert">The map could not load: {error}</p>
{:else if !atlas || !data || !now}
  <p class="note">Loading the map…</p>
{:else}
  <div class="chrome" style:bottom="calc({dockH + 40}px + env(safe-area-inset-bottom))">
    <header class="card title">
      <div class="row">
        <h1>Mapping India</h1>
        <button class="about-btn" onclick={() => (aboutOpen = true)} aria-label="About this map" title="About this map">i</button>
      </div>
      <!-- POLICY C.1: always on screen -->
      <p class="disclaimer">
        Historical borders are approximate and drawn from cited sources. Not official boundaries. No present-day claim.
      </p>
    </header>
    <Panel
      {data}
      {now}
      {selected}
      bind:open={panelOpen}
      bind:tab
      onselect={choose}
      onhover={(id) => (hovered = id)}
      ongo={go}
    />
  </div>

  {#if caption}
    <p class="caption" aria-live="polite" style:bottom="calc({dockH + 12}px + env(safe-area-inset-bottom))">
      <b>{caption.year}</b>
      {caption.text}
    </p>
  {/if}

  <div class="dockwrap" bind:clientHeight={dockH}>
    <Tape bind:year bind:playing min={data.first} max={data.last} segments={ribbon} ticks={eventTicks} polities={data.polities} {variant} />
  </div>
  {#if lab}<Lab bind:variant />{/if}
  <About bind:open={aboutOpen} />
{/if}

<style>
  .map {
    position: absolute;
    inset: 0;
    z-index: 0; /* the poster's z-index stays inside the map's box, under the panels */
  }
  .dockwrap {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 2;
  }
  /* Paper grain: fine fibres and a faint blotchiness, multiplied over the map (no image file). */
  .grain {
    position: absolute;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    mix-blend-mode: multiply;
    opacity: 0.55;
    background-image: var(--grain), var(--blotches);
  }
  .note {
    position: absolute;
    top: 12px;
    left: 12px;
    margin: 0;
    padding: 8px 12px;
    border-radius: 8px;
    background: rgba(255, 252, 245, 0.95);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.15);
  }
  /* The title and the panel share the space above the caption and the timeline: side by side on
     wide screens, stacked on phones. Clicks pass through the gaps to the map. */
  .chrome {
    position: absolute;
    top: env(safe-area-inset-top);
    left: 0;
    right: 0;
    padding: 16px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    pointer-events: none;
  }
  .title {
    padding: 10px 14px 10px 16px;
    max-width: 300px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  h1 {
    margin: 0;
    font-size: 26px;
    line-height: 1.05;
    letter-spacing: -0.01em;
  }
  .about-btn {
    all: unset;
    flex: none;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 1px solid var(--line);
    background: var(--paper);
    color: var(--muted);
    font: italic 700 15px/26px var(--serif);
    text-align: center;
    cursor: pointer;
  }
  .about-btn:hover {
    background: var(--paper-2);
    color: var(--ink);
  }
  .about-btn:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .disclaimer {
    margin: 6px 0 0;
    font: 11.5px/1.35 var(--sans);
    color: var(--muted);
  }
  .caption {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    z-index: 1;
    width: max-content;
    max-width: min(600px, calc(100vw - 32px));
    box-sizing: border-box;
    margin: 0;
    padding: 6px 12px;
    border-radius: 10px;
    background: rgba(43, 33, 24, 0.88);
    color: var(--paper);
    text-align: center;
    font-size: 13.5px;
    pointer-events: none;
  }
  .caption b {
    margin-right: 4px;
  }
  @media (max-width: 719px) {
    .chrome {
      flex-direction: column;
      justify-content: flex-start;
      align-items: stretch;
      gap: 8px;
      padding: 10px;
    }
    .title {
      max-width: none;
      padding: 8px 12px;
    }
    h1 {
      font-size: 21px;
    }
    .disclaimer {
      margin-top: 4px;
    }
  }
</style>
