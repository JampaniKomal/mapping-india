<script lang="ts">
  // The app shell: the map, the title with the disclaimer, the side panel (states, a state's
  // details, a place through time, events), the About dialog, the event caption, and the timeline.
  import { onMount, tick } from "svelte";
  import { createAtlas, type Atlas, type Now } from "./map/index.ts";
  import Tape from "./Tape.svelte";
  import Panel from "./Panel.svelte";
  import About from "./About.svelte";
  import Editor from "./Editor.svelte";
  import { draftFrom, paint, type Draft } from "./edit.ts";
  import { keyYear, ticks } from "./timeline.ts";
  import { formatView, parseView, recentEvent } from "./panels.ts";
  import type { Border, Notes } from "./map/types.ts";

  const params = new URLSearchParams(location.search);
  // The data sits beside the page: site/index.html reads site/data/atlas/. `?data=` picks another
  // folder in data/, one an author built with `npm run build -- --out <name>` (AUTHORING_BRIEF).
  const dataUrl = new URL("data/", document.baseURI);
  const folder = /^[\w-]+$/.test(params.get("data") ?? "") ? params.get("data")! : "atlas";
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
  let notes = $state.raw<Notes | null>(null); // the borders' notes and sources, loaded a moment later
  // states and districts go by number inside the site, and by id in the address
  let selected = $state<number | null>(null);
  let place = $state<number | null>(null);
  let hovered = $state<number | null>(null);
  // the view goes into the address only once the reader has moved the map
  let view = $state<string | null>(params.get("view") && formatView(parseView(params.get("view"))!));
  // open from the start where it leaves the map room beside it (not on phones or portrait tablets)
  let panelOpen = $state(innerWidth >= 1000 || params.has("state") || params.has("place"));
  let tab = $state<"states" | "events">("states");
  let aboutOpen = $state(false);
  // the border editor: the draft, the border it started from, its earlier versions, the paint mode
  let draft = $state<Draft | null>(null);
  let before = $state.raw<Border | null>(null);
  let steps = $state.raw<Set<number>[]>([]);
  let whole = $state(false);
  let under = $state<number | null>(null); // the district under the pointer
  // how much of the bottom the timeline covers (measured once it is drawn)
  let dockH = $state(130);
  // Until the reader moves the map, it keeps the subcontinent centred in the space the panels leave,
  // whatever the window's size; a shared view counts as moved.
  let userMoved = !!params.get("view");

  const data = $derived(atlas?.data);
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
    if (container) atlas.home(freePadding(), animate); // gone when the page is being replaced
  }

  /** Tell the map where the panels lie, so that big states' names keep out from under them. */
  function cover() {
    if (!container) return;
    const m = container.getBoundingClientRect();
    const boxes = [...document.querySelectorAll(".chrome > *, .dockwrap")].map((e) => e.getBoundingClientRect());
    atlas?.cover(boxes.map((r) => [r.left - m.left, r.top - m.top, r.right - m.left, r.bottom - m.top]));
  }

  const fail = (e: unknown) => (error = e instanceof Error ? e.message : String(e));

  onMount(() => {
    // The poster (a picture of this page's map, PLAN 3.7) shows while the code and the map load. It
    // moves into the map's box, under the title and panels, and fades once the map has drawn.
    const poster = document.querySelector<HTMLElement>(".poster");
    if (poster) container.append(poster);
    createAtlas(container, dataUrl, year, parseView(params.get("view")) ?? undefined, folder)
      .then((a) => {
        atlas = a;
        year = Math.max(a.data.first, Math.min(a.data.last, year));
        selected = a.data.byId.get(params.get("state") ?? "") ?? null;
        place = a.data.regions.index.get(params.get("place") ?? "") ?? null;
        now = a.now();
        a.notes.then((n) => (notes = n)).catch(fail);
        a.onHover((d) => (under = d));
        a.onPick((p) => {
          if (draft) {
            if (p.district === null) return;
            steps = [...steps, draft.set];
            draft = { ...draft, set: paint(draft.set, p.district, a.data.regions, whole) };
            return;
          }
          selected = p.state;
          place = p.district;
          if (p.district !== null) {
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
        new ResizeObserver(() => {
          cover();
          home();
        }).observe(container);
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
    atlas.setYear(year);
    now = atlas.now();
  });
  $effect(() => atlas?.select(draft ? null : selected, draft ? null : place));
  $effect(() => atlas?.edit(draft && { set: draft.set, before: before?.districts ?? [], color: draft.state === null ? "#9c3d1c" : atlas.data.states[draft.state]!.color }));
  // the panel opening or closing, or the timeline changing height, re-centres the map
  $effect(() => {
    void panelOpen;
    void dockH;
    home(true);
  });
  $effect(() => atlas?.hover(hovered));
  // the panels open, close, grow with their list, or give way to the editor
  const editing = $derived(!!draft);
  $effect(() => {
    if (!atlas || !now) return;
    void editing;
    const watch = new ResizeObserver(cover);
    for (const e of document.querySelectorAll(".chrome > *, .dockwrap")) watch.observe(e);
    return () => watch.disconnect();
  });

  // Picking a state from the list flies to it; picking on the map does not (it is already in view).
  function choose(state: number | null) {
    selected = state;
    place = null;
    if (state !== null && atlas) {
      userMoved = true; // the reader asked to look at this state: a resize should not jump back
      atlas.fit(state, innerWidth >= NARROW ? 340 : 0);
    }
  }
  /** Open the editor on a state's border this year, or on an empty map for a state that is missing. */
  function edit(state: number | null) {
    if (!atlas || !now) return;
    playing = false;
    before = state === null ? null : (now.borders.find((b) => b.state === state) ?? null);
    draft = { ...draftFrom(atlas.data, before, year), state };
    steps = [];
    panelOpen = true;
  }
  function go(y: number) {
    playing = false;
    year = y;
  }

  // Keep ?year=&view=&state=&place= in the address so links share what is on screen, at most every
  // 400 ms: Play changes the year 25 times a second, and browsers refuse too many address changes.
  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const y = year,
      v = view,
      s = selected !== null ? data?.states[selected]?.id : null,
      p = place !== null ? data?.regions.districts[place]?.id : null;
    if (!data) return; // the state and place in the address have not been read yet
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
      for (const [k, id] of [["state", s], ["place", p]] as const) {
        if (id) url.searchParams.set(k, id);
        else url.searchParams.delete(k);
      }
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
    if (e.key === "Escape" && draft) return void (draft = null);
    const t = e.target as HTMLElement;
    if (t.closest("input, textarea, select, [contenteditable]")) return; // typing a year in the year box
    if (e.key === "Escape" && (selected !== null || place !== null)) {
      selected = place = null;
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
    e.preventDefault(); // the page would also scroll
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
    {#if draft}
      <aside class="card editor" aria-label="Border editor">
        <Editor
          {data}
          bind:draft
          {before}
          bind:whole
          canUndo={steps.length > 0}
          onundo={() => {
            const last = steps.at(-1);
            if (draft && last) draft = { ...draft, set: last };
            steps = steps.slice(0, -1);
          }}
          onclose={() => (draft = null)}
        />
      </aside>
    {:else}
    <Panel
      {data}
      {now}
      {notes}
      {selected}
      {place}
      bind:open={panelOpen}
      bind:tab
      onselect={choose}
      onhover={(state) => (hovered = state)}
      onleave={() => (place = null)}
      onedit={edit}
      ongo={go}
    />
    {/if}
  </div>

  {#if draft && under !== null}
    {@const d = data.regions.districts[under]!}
    <p class="caption" style:bottom="calc({dockH + 12}px + env(safe-area-inset-bottom))">
      <b>{d.name}</b>
      {data.regions.groups.get(d.group)!.name}
    </p>
  {:else if caption && !draft}
    <p class="caption" aria-live="polite" style:bottom="calc({dockH + 12}px + env(safe-area-inset-bottom))">
      <b>{caption.year}</b>
      {caption.text}
    </p>
  {/if}

  <div class="dockwrap" bind:clientHeight={dockH}>
    <Tape bind:year bind:playing min={data.first} max={data.last} ticks={eventTicks} />
  </div>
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
  .editor {
    width: 320px;
    max-height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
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
    .editor {
      width: auto;
      min-height: 0;
      max-height: min(100%, 52dvh);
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
