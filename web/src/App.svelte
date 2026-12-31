<script lang="ts">
  // The app shell: the map, the title with the disclaimer, the side panel (states, a state's
  // details, a place through time, events), the About dialog, the event caption, and the timeline.
  import { onMount, tick } from "svelte";
  import { createAtlas, type Atlas, type Now } from "./map/index.ts";
  import Tape from "./Tape.svelte";
  import Panel from "./Panel.svelte";
  import Editor from "./Editor.svelte";
  import { draftFrom, paint, type Draft } from "./edit.ts";
  import { keyYear, ticks } from "./timeline.ts";
  import { formatView, parseView, parseYear, eventYear, recentEvent } from "./panels.ts";
  import { nearestYear, type Found } from "./find.ts";
  import { answer, count, decide, mayAsk } from "./count.ts";
  import type { Border, Notes } from "./map/types.ts";

  const params = new URLSearchParams(location.search);
  // The data sits beside the page: site/index.html reads site/data/atlas/. `?data=` picks another
  // folder in data/, one an author built with `npm run build -- --out <name>` (AUTHORING_BRIEF).
  const dataUrl = new URL("data/", document.baseURI);
  const folder = /^[\w-]+$/.test(params.get("data") ?? "") ? params.get("data")! : "atlas";
  // `npm run build:share` writes a page per decade, e.g. 400/ for 400–409 CE, so a shared
  // link previews the right map. Those pages carry their year, and the address moves between them.
  const meta = (name: string) => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content;
  const pageYear = Number(meta("share-year")) || 1;
  const sharePages = meta("share-pages") === "decades";
  const siteRoot = new URL("./", document.baseURI);

  let container: HTMLDivElement;
  let atlas = $state.raw<Atlas | null>(null); // raw: the map and its data need no deep proxy
  let error = $state<string | null>(null);
  let year = $state(parseYear(params.get("year")) ?? pageYear);
  let playing = $state(false);
  let now = $state.raw<Now | null>(null);
  let notes = $state.raw<Notes | null>(null); // the borders' notes and sources, loaded a moment later
  let notesFailed = $state(false);
  // states and districts go by number inside the site, and by id in the address
  let selected = $state<number | null>(null);
  let place = $state<number | null>(null);
  let hovered = $state<number | null>(null);
  // the view goes into the address only once the reader has moved the map
  const startView = parseView(params.get("view")); // null too when the link was cut or mistyped
  let view = $state<string | null>(startView && formatView(startView));
  // open from the start where it leaves the map room beside it (not on phones or portrait tablets)
  let panelOpen = $state(innerWidth >= 1000 || params.has("state") || params.has("place"));
  let tab = $state<"states" | "events">("states");
  let aboutOpen = $state(false);
  let About = $state.raw<typeof import("./About.svelte").default | null>(null); // long text: loaded once the map has drawn
  // may this browser's visits be counted? null: not said yet; undefined: not to be asked
  const saidBefore = mayAsk(location.hostname, navigator) ? answer() : undefined;
  let counted = $state(saidBefore);
  if (saidBefore) count();
  function sayCount(yes: boolean) {
    decide(yes);
    counted = yes;
  }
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
  let userMoved = $state(!!startView);

  const data = $derived(atlas?.data);
  const eventTicks = $derived(data ? ticks(data.events, data.first, data.last) : []);
  const caption = $derived(data && now ? recentEvent(data.events, now.year) : null);
  const drawn = $derived(!!atlas && !!now); // changes once: `now` itself changes every year

  /** A phone held upright: the title and the panel lie one over the other (see the @media below). */
  const stacked = () => getComputedStyle(document.querySelector(".chrome")!).flexDirection === "column";
  /** The map's box less what the title, the panel, the event caption and the timeline cover. `folded`:
   * as if the panel were folded, on an upright phone. */
  function freePadding(folded = false) {
    const box = (q: string) => document.querySelector(q)?.getBoundingClientRect();
    const title = box(".title")!,
      panel = box(".panel, .editor")!,
      H = container.clientHeight;
    const pad = { top: 20, left: 20, right: 20, bottom: H - box(".chrome")!.bottom + 4 };
    if (stacked()) {
      pad.top = ((folded && box(".head")) || panel).bottom + 8;
      if (folded) pad.bottom = dockH + 44; // the event's place, which an open panel takes
    } else {
      if (panelOpen) pad.right = container.clientWidth - panel.left + 12;
      // no gap between the two for the map to show in: it goes below them
      if (panel.left - title.right < 280) pad.top = (panelOpen ? title.bottom : Math.min(title.bottom, panel.bottom)) + 8;
    }
    pad.bottom = Math.min(pad.bottom, H * 0.45);
    return pad;
  }
  async function home(animate = false) {
    if (!atlas || userMoved) return;
    await tick();
    if (container) atlas.home(freePadding(true), animate); // gone when the page is being replaced
  }
  /** The panel that opens may cover the spot just tapped: move the map until it shows again. */
  async function uncover(at: { lng: number; lat: number }) {
    await tick();
    if (userMoved || stacked()) atlas?.show(at, freePadding()); // else home() makes room for the panel
  }

  /** Tell the map where the panels lie, so that big states' names keep out from under them. */
  function cover() {
    if (!container) return;
    const m = container.getBoundingClientRect();
    const boxes = [...document.querySelectorAll(".chrome > *, .dockwrap")].map((e) => e.getBoundingClientRect());
    atlas?.cover(boxes.map((r) => [r.left - m.left, r.top - m.top, r.right - m.left, r.bottom - m.top]));
  }

  const fail = (e: unknown) => {
    const text = e instanceof Error ? e.message : String(e);
    error = /webgl/i.test(text) ? "This browser cannot draw the map, because it has no WebGL 2. Please try another browser, or a newer one." : `The map could not load: ${text}`;
  };
  function readNotes() {
    notesFailed = false;
    atlas?.readNotes().then((n) => (notes = n)).catch(() => (notesFailed = true));
  }

  /** Load the About box: after the notes, or at once when somebody opens it before that. */
  const readAbout = () => import("./About.svelte").then((m) => (About = m.default)).catch(() => (aboutOpen = false)); // no network: the next click tries again
  $effect(() => {
    if (aboutOpen && !About) readAbout();
  });

  onMount(() => {
    // The poster (a picture of this page's map) shows while the code and the map load. It
    // moves into the map's box, under the title and panels, and fades once the map has drawn.
    const poster = document.querySelector<HTMLElement>(".poster");
    if (poster) container.append(poster);
    createAtlas(container, dataUrl, year, startView ?? undefined, folder)
      .then((a) => {
        atlas = a;
        year = Math.max(a.data.first, Math.min(a.data.last, year));
        selected = a.data.byId.get(params.get("state") ?? "") ?? null;
        place = a.data.regions.index.get(params.get("place") ?? "") ?? null;
        now = a.now();
        a.notes.then((n) => (notes = n)).catch(() => (notesFailed = true)).finally(readAbout);
        a.onHover((d) => (under = d));
        a.onPick((p) => {
          if (draft) {
            if (p.district !== null) toggle(p.district);
            return;
          }
          selected = p.state;
          place = p.district;
          if (p.district !== null) {
            tab = "states";
            panelOpen = true;
            uncover(p.at);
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
        home().then(() => selected !== null && !userMoved && a.fit(selected, freePadding(), false));
        (window as unknown as { atlas: Atlas }).atlas = a; // for checks from the browser console
        if (poster)
          a.map.once("idle", () => {
            poster.classList.add("gone");
            setTimeout(() => poster.remove(), 400);
          });
      })
      .catch((e) => {
        fail(e);
        if (poster) container.append(poster); // the picture stays, so the page is not empty
      });
  });

  // Every year change moves the map, then the panels read what it shows.
  $effect(() => {
    if (!atlas) return;
    atlas.setYear(year);
    now = atlas.now();
  });
  $effect(() => atlas?.select(draft ? null : selected, draft ? null : place));
  $effect(() => atlas?.edit(draft && { set: draft.set, before: before?.districts ?? [], color: draft.state === null ? "#9c3d1c" : atlas.data.states[draft.state]!.color }));
  // The panel opening or closing, or the timeline changing height, re-centres the map. Not when it
  // opens on an upright phone: there the map stays as it is, and only makes the spot tapped show.
  $effect(() => {
    void dockH;
    if (drawn && !(panelOpen && stacked())) home(true);
  });
  $effect(() => atlas?.hover(hovered));
  // the panels open, close, grow with their list, or give way to the editor
  const editing = $derived(!!draft);
  $effect(() => {
    if (!drawn) return;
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
      atlas.fit(state, freePadding());
    }
  }
  /** Open the editor on a state's border this year, or for a state that is missing: with nothing, or with the piece of
   * land where the reader missed it. */
  function edit(state: number | null, piece?: number) {
    if (!atlas || !now) return;
    playing = false;
    before = state === null ? null : (now.borders.find((b) => b.state === state) ?? null);
    draft = { ...draftFrom(atlas.data, before, year), state };
    if (piece !== undefined) draft.set = new Set([piece]);
    steps = [];
    panelOpen = true;
    if (state !== null) tick().then(() => atlas?.fit(state, freePadding()));
  }
  function go(y: number) {
    playing = false;
    year = y;
  }
  /** Something picked in the search: a state (in the nearest year it is on the map), or a place. */
  async function goTo(f: Found) {
    if (!atlas) return;
    tab = "states";
    if (f.kind === "place") {
      place = f.id;
      selected = atlas.now().holder[f.id]?.state ?? null;
      userMoved = true;
      const [w, s, e, n] = atlas.data.boxes[f.id]!;
      await tick();
      atlas.show({ lng: (w + e) / 2, lat: (s + n) / 2 }, freePadding());
      return;
    }
    go(nearestYear(atlas.data, f.id, f.year ?? year));
    await tick(); // the map shows that year
    choose(f.id);
  }
  /** Add a piece of land to the draft, or take it away. */
  function toggle(district: number) {
    if (!draft || !atlas) return;
    steps = [...steps, draft.set];
    draft = { ...draft, set: paint(draft.set, district, atlas.data.regions, whole) };
  }
  const touched = $derived(!!draft && !!(steps.length || draft.name.trim() || draft.source.trim() || draft.why.trim()));
  /** Leave the editor; ask first when something would be lost. */
  function leaveEditor() {
    if (!touched || confirm("Leave the editor? Your change has not been sent, and will be lost.")) draft = null;
  }
  function wholeMap() {
    userMoved = false;
    view = null;
    home(true);
  }

  // The Back button first closes what lies over the map (the editor, About, a card), as on any phone
  // app, and only then leaves the site: opening the first of them adds one step to the history.
  const over = $derived(!!draft || aboutOpen || selected !== null || place !== null);
  let step = false;
  $effect(() => {
    if (!drawn) return;
    if (over && !step) {
      history.pushState(null, "", location.href);
      step = true;
    } else if (!over && step) {
      step = false;
      history.back();
    }
  });
  function onpopstate() {
    if (step) {
      step = false;
      if (draft) leaveEditor();
      else if (aboutOpen) aboutOpen = false;
      else selected = place = null;
      if (draft || aboutOpen || selected !== null || place !== null) {
        history.pushState(null, "", location.href);
        step = true;
      }
    }
    history.replaceState(null, "", address()); // the step gone back to may hold an older year
  }

  /** The address of what is on screen: ?year=&view=&state=&place=, on the page of its decade. */
  function address(): string {
    const url = new URL(location.href);
    const decade = Math.floor(year / 10) * 10;
    if (sharePages) url.pathname = new URL(decade ? `${decade}/` : "./", siteRoot).pathname;
    const s = selected !== null ? data?.states[selected]?.id : null,
      p = place !== null ? data?.regions.districts[place]?.id : null;
    for (const [k, v] of [["year", String(year)], ["view", view], ["state", s], ["place", p]] as const) {
      if (v) url.searchParams.set(k, v);
      else url.searchParams.delete(k);
    }
    url.search = url.search.replaceAll("%2C", ","); // view=72.10,8.00,… reads better than %2C
    return url.href;
  }
  // The address bar follows, so that a copied link shows the same, at most every 400 ms: Play changes
  // the year 25 times a second, and browsers refuse too many address changes.
  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    if (!data) return; // the state and place in the address have not been read yet
    const now = address(),
      decade = Math.floor(year / 10) * 10;
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      // the same title the decade's page has (scripts/share.mjs), so tabs and bookmarks match
      if (sharePages) document.title = decade ? `South Asia in ${Math.max(decade, data?.first ?? 1)}–${decade + 9} CE · Mapping India` : "Mapping India";
      history.replaceState(null, "", now);
    }, 400);
  });

  // What a screen reader hears when the year has come to rest (the tape itself says its year only
  // while it has the focus).
  let said = $state("");
  $effect(() => {
    const text = now ? `${now.year} CE, ${now.borders.length} states on the map.` : "";
    if (playing || !text) return;
    const timer = setTimeout(() => (said = text), 900);
    return () => clearTimeout(timer);
  });

  // Keys: ← → a year (Shift: ten), Home / End, Space to play or pause, Escape to close a state's
  // details. Not while typing in a field or with a dialog open, and Space on a button is left to the
  // button. Caught on the way down (capture), so a focused map does not also pan with the arrows;
  // it keeps + and − for zoom.
  function onkeydown(e: KeyboardEvent) {
    if (!data || aboutOpen || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement;
    if (t.closest("input:not([type=checkbox]), textarea, select, [contenteditable]")) return; // typing
    if (e.key === "Escape" && draft) return leaveEditor();
    if (e.key === "Escape" && (selected !== null || place !== null)) {
      selected = place = null;
      return;
    }
    if (e.code === "Space") {
      if (t.closest("button, a, summary, input")) return; // Space is their own key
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

<svelte:window onkeydowncapture={onkeydown} {onpopstate} onbeforeunload={(e) => touched && e.preventDefault()} />

<div class="map" bind:this={container} aria-label="Map of South Asia"></div>
<div class="grain" aria-hidden="true"></div>

{#if error}
  <p class="note" role="alert">{error}</p>
{:else if !atlas || !data || !now}
  <p class="note">Loading the map…</p>
{:else}
  <p class="heard" role="status">{said}</p>
  <!-- before the panel, so that the Tab key reaches the years before the long list -->
  <div class="dockwrap" bind:clientHeight={dockH}>
    <Tape bind:year bind:playing min={data.first} max={data.last} ticks={eventTicks} />
  </div>
  <div class="chrome" class:panel-open={panelOpen} style:--dock="{dockH}px">
    <header class="card title">
      <div class="row">
        <h1>Mapping India</h1>
        <button class="about-btn" onclick={() => (aboutOpen = true)} aria-label="About this map" title="About this map">i</button>
      </div>
      <!-- docs/POLICY.md: always on screen -->
      <p class="disclaimer">
        Historical borders are approximate and drawn from cited sources. Not official boundaries. No present-day claim.
      </p>
      {#if counted === null}
        <p class="ask">
          May Google Analytics count your visit, with cookies?
          <button onclick={() => sayCount(true)}>Yes</button>
          <button onclick={() => sayCount(false)}>No</button>
          <button class="more" onclick={() => (aboutOpen = true)}>What it sees</button>
        </p>
      {/if}
    </header>
    {#if draft}
      <aside class="card editor" aria-label="Border editor">
        <Editor
          {data}
          bind:draft
          {before}
          bind:whole
          canUndo={steps.length > 0}
          onpick={toggle}
          onundo={() => {
            const last = steps.at(-1);
            if (draft && last) draft = { ...draft, set: last };
            steps = steps.slice(0, -1);
          }}
          onclose={leaveEditor}
        />
      </aside>
    {:else}
    <Panel
      {data}
      {now}
      {notes}
      {notesFailed}
      onretry={readNotes}
      {address}
      onfind={goTo}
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
    <p class="caption hint" style:bottom="{dockH + 12}px">
      <b>{d.name}</b>
      {data.regions.groups.get(d.group)!.name}
    </p>
  {:else if caption && !draft}
    <p class="caption" aria-live={playing ? "off" : "polite"} style:bottom="{dockH + 12}px">
      <b>{eventYear(caption)}</b>
      {caption.text}
    </p>
  {/if}

  <div class="zoom" style:bottom="{dockH + 12}px">
    <button class="card step" onclick={() => atlas?.zoom(1)} aria-label="Closer in" title="Closer in">+</button>
    <button class="card step" onclick={() => atlas?.zoom(-1)} aria-label="Further out" title="Further out">−</button>
    {#if userMoved}
      <button class="card" onclick={wholeMap} aria-label="Show the whole map" title="Show the whole map">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>
      </button>
    {/if}
  </div>
  {#if About}<About bind:open={aboutOpen} counts={counted !== undefined} counted={!!counted} oncount={sayCount} />{/if}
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
  /* The title and the panel share the space above the caption and the timeline: side by side, or
     stacked on a phone held upright. Clicks pass through the gaps to the map. */
  .chrome {
    position: absolute;
    top: env(safe-area-inset-top);
    left: env(safe-area-inset-left);
    right: env(safe-area-inset-right);
    bottom: calc(var(--dock) + 40px);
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
    position: relative;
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
  /* more room for a finger than it shows */
  .about-btn::after {
    content: "";
    position: absolute;
    inset: -9px;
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
    font: 12px/1.35 var(--sans);
    color: var(--muted);
  }
  .ask {
    margin: 8px 0 0;
    padding-top: 7px;
    border-top: 1px solid var(--line);
    font: 12px/1.35 var(--sans);
  }
  .ask button {
    all: unset;
    margin: 6px 4px 0 0;
    padding: 4px 12px;
    border: 1px solid var(--line);
    border-radius: 7px;
    background: var(--paper);
    font-weight: 600;
    cursor: pointer;
  }
  .ask button:hover {
    background: var(--paper-2);
  }
  .ask .more {
    padding: 4px;
    border-color: transparent;
    background: none;
    font-weight: 400;
    color: var(--accent);
    text-decoration: underline;
  }
  .ask button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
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
    font-family: var(--sans); /* its digits are easier to tell apart when small */
  }
  /* read out, not shown */
  .heard {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .zoom {
    position: absolute;
    left: calc(16px + env(safe-area-inset-left));
    z-index: 1;
    display: grid;
    gap: 6px;
  }
  .zoom button {
    width: 34px;
    height: 34px;
    padding: 0;
    display: grid;
    place-items: center;
    border-radius: 9px;
    color: var(--ink);
    font: 500 19px/1 var(--sans);
    cursor: pointer;
  }
  .zoom button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  /* phones: less air, and the event gives way to an open panel */
  @media (max-width: 559px), (max-width: 719px) and (orientation: portrait), (max-height: 430px) {
    .chrome {
      gap: 8px;
      padding: 10px;
    }
    .chrome.panel-open {
      bottom: var(--dock);
    }
    .chrome.panel-open ~ .caption:not(.hint) {
      display: none;
    }
    /* fingers pinch: only the way back to the whole map stays, above the event */
    .zoom .step {
      display: none;
    }
    .zoom {
      left: 10px;
      margin-bottom: 44px;
    }
    .chrome.panel-open ~ .zoom {
      margin-bottom: 0;
    }
    .title {
      max-width: 240px;
      padding: 8px 12px;
    }
    h1 {
      font-size: 21px;
    }
    .disclaimer {
      margin-top: 4px;
    }
  }
  /* held upright (Tape.svelte and Panel.svelte have the same rule) */
  @media (max-width: 559px), (max-width: 719px) and (orientation: portrait) {
    .chrome {
      flex-direction: column;
      justify-content: flex-start;
      align-items: stretch;
    }
    .editor {
      width: auto;
      min-height: 0;
      max-height: min(100%, 40dvh);
    }
    .title {
      max-width: none;
    }
  }
  /* a very low window (a page zoomed to 400%) has room for one thing at a time: an open panel covers all */
  @media (max-width: 559px) and (max-height: 330px) {
    .title {
      padding: 6px 12px;
    }
    h1 {
      font-size: 17px;
    }
    .disclaimer {
      margin-top: 0;
    }
    .caption:not(.hint) {
      display: none;
    }
    .chrome {
      bottom: var(--dock);
      gap: 4px;
      padding: 4px 8px;
    }
    .chrome.panel-open {
      bottom: 0;
      z-index: 3;
    }
    .chrome.panel-open .title {
      display: none;
    }
  }
</style>
