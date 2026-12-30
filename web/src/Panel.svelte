<script lang="ts">
  // The side panel: the states on the map this year (with one state's details on top when one is
  // selected, and the place clicked through time) and the events list. It folds to its header; on
  // phones it starts folded.
  import { tick } from "svelte";
  import type { Now } from "./map/index.ts";
  import { overlordAt, type Atlas } from "./map/atlas.ts";
  import type { Notes } from "./map/types.ts";
  import { REPO, fmtArea, fmtYear, eventYear, recentEvent } from "./panels.ts";
  import { find, type Found } from "./find.ts";
  import Key from "./Key.svelte";
  import StateInfo from "./StateInfo.svelte";
  import PlaceInfo from "./PlaceInfo.svelte";

  interface Props {
    data: Atlas;
    now: Now;
    notes: Notes | null;
    notesFailed: boolean;
    onretry: () => void;
    /** the address of what is on screen */
    address: () => string;
    /** something picked in the search */
    onfind: (found: Found) => void;
    selected: number | null;
    place: number | null;
    open: boolean;
    tab: "states" | "events";
    onselect: (state: number | null) => void;
    onhover: (state: number | null) => void;
    /** close the place's card */
    onleave: () => void;
    /** open the border editor on a state, or on a new one (null), which may start with a piece of land */
    onedit: (state: number | null, piece?: number) => void;
    ongo: (year: number) => void;
  }
  let { data, now, notes, notesFailed, onretry, address, onfind, selected, place, open = $bindable(), tab = $bindable(), onselect, onhover, onleave, onedit, ongo }: Props = $props();

  let body = $state<HTMLDivElement>();
  const current = $derived(recentEvent(data.events, now.year));
  const events = $derived([...data.events].sort((a, b) => a.year - b.year));

  // The list draws its first rows, and more as you scroll: all 200 at once took a cheap phone half a
  // second when the panel opened, and time in every year after.
  const ROWS = 40;
  let rows = $state(ROWS);
  $effect(() => {
    if (!open) rows = ROWS;
  });
  function more(end: HTMLElement) {
    const near = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && (rows += ROWS), { root: body, rootMargin: "500px" });
    near.observe(end);
    return () => near.disconnect();
  }

  let text = $state("");
  const found = $derived(find(data, text));
  function pick(f: Found) {
    text = "";
    onfind(f);
  }

  // The keyboard goes with what happens: to the heading of the card that opens, and back to the
  // state's row (or the first tab) when the card closes. Not when the reader is on the map or the tape.
  let shown: string | null = null;
  $effect(() => {
    const card = selected !== null ? `info-${data.states[selected]!.id}` : place !== null ? `place-${data.regions.districts[place]!.id}` : null;
    const before = shown;
    shown = card;
    if (card === before || !body) return;
    tick().then(() => {
      const at = document.activeElement;
      if (!body || (at && at !== document.body && !body.contains(at))) return;
      const row = before?.startsWith("info-") ? body.querySelector<HTMLElement>(`[data-state="${before.slice(5)}"]`) : null;
      (card ? document.getElementById(card) : (row ?? document.querySelector<HTMLElement>(".panel [role=tab]")))?.focus({ preventScroll: true });
    });
  });

  // A new selection shows its details from the top. In a low panel (a phone) the search goes out of
  // sight just above them, one short scroll away.
  $effect(() => {
    if ((selected === null && place === null) || !body) return;
    const box = body;
    tick().then(() => (box.scrollTop = box.clientHeight < 420 ? (box.querySelector<HTMLElement>(".find")?.offsetHeight ?? 0) : 0));
  });
  // The events list follows the year: the current event stays in sight.
  $effect(() => {
    if (tab !== "events" || !body || !current) return;
    body.querySelector<HTMLElement>(".events .active")?.scrollIntoView({ block: "nearest" });
  });
</script>

<aside class="card panel" class:open aria-label="States and events">
  <div class="head">
    <div class="tabs" role="tablist">
      <button role="tab" aria-selected={tab === "states"} onclick={() => ((tab = "states"), (open = true))}>
        In power <span class="yr">· {fmtYear(now.year)}</span>
      </button>
      <button role="tab" aria-selected={tab === "events"} onclick={() => ((tab = "events"), (open = true))}>Events</button>
    </div>
    <button class="fold" aria-expanded={open} aria-label={open ? "Fold the panel" : "Open the panel"} onclick={() => (open = !open)}>
      <span class="chev" aria-hidden="true"></span>
    </button>
  </div>

  {#if open}
    <div class="body" bind:this={body}>
      {#if tab === "states"}
        <div class="find">
          <input
            type="search"
            bind:value={text}
            placeholder="Find a state or a place"
            aria-label="Find a state or a place"
            autocomplete="off"
            spellcheck="false"
            onkeydown={(e) => {
              if (e.key === "Enter" && found[0]) pick(found[0]);
              else if (e.key === "Escape") text = "";
            }}
          />
          {#if text.trim().length > 1}
            <ul class="list" aria-label="Found">
              {#each found as f (f.kind + f.id + f.name + f.year)}
                <li>
                  <button onclick={() => pick(f)}>
                    <span class="swatch" class:blank={f.kind === "place"} style:background={f.kind === "state" ? data.states[f.id]!.color : undefined}></span>
                    <span class="name">{f.name} <small>{f.about}</small></span>
                  </button>
                </li>
              {:else}
                <li class="empty">Nothing by that name. Try another spelling.</li>
              {/each}
            </ul>
          {/if}
        </div>
        {#if selected !== null && place !== null}
          <p class="jump">
            <button class="link" onclick={() => document.getElementById(`place-${data.regions.districts[place!]!.id}`)?.scrollIntoView({ block: "start" })}>
              {data.regions.districts[place]!.name} through time ↓
            </button>
          </p>
        {/if}
        {#if selected !== null}
          <StateInfo state={selected} {data} {now} {notes} {notesFailed} {onretry} {address} onclose={() => onselect(null)} {onselect} {onedit} {ongo} />
        {/if}
        {#if place !== null}
          <PlaceInfo {place} {data} {now} onclose={onleave} {ongo} onadd={() => onedit(null, place!)} />
        {/if}
        <details class="signs">
          <summary>What the signs mean</summary>
          <Key />
        </details>
        {#if now.borders.length}
          <ul class="list">
            {#each now.borders.slice(0, rows) as b (b.state)}
              {@const s = data.states[b.state]!}
              {@const ov = overlordAt(s, now.year)}
              {@const lord = ov ? data.states[data.byId.get(ov.overlord) ?? -1] : undefined}
              <li>
                <button
                  data-state={s.id}
                  class:active={b.state === selected}
                  style:border-left={ov && lord ? `3px ${ov.relation === "tributary" ? "dashed" : "solid"} ${lord.color}` : undefined}
                  title={ov && lord ? `${ov.relation === "vassal" ? "Vassal of" : "Tributary to"} ${lord.name}` : undefined}
                  onclick={() => onselect(b.state)}
                  onmouseenter={() => onhover(b.state)}
                  onmouseleave={() => onhover(null)}
                  onfocus={() => onhover(b.state)}
                  onblur={() => onhover(null)}
                >
                  <span class="swatch" style:background={s.color}></span>
                  <span class="name">{b.name || s.name}</span>
                  <span class="area">{fmtArea(b.km2)}</span>
                </button>
              </li>
            {/each}
            {#if rows < now.borders.length}{#key rows}<li {@attach more}></li>{/key}{/if}
          </ul>
          {#if rows >= now.borders.length}
            <p class="empty"><button class="link" onclick={() => onedit(null)}>Add a missing state</button></p>
          {/if}
        {:else}
          <p class="empty">
            No state is mapped in this year yet.
            <a href="https://github.com/{REPO}/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">Help add them</a>
          </p>
        {/if}
      {:else}
        <ol class="list events">
          {#each events as e, i (i)}
            <li>
              <button class:active={e === current} onclick={() => ongo(e.year)} aria-current={e === current ? "true" : undefined}>
                <b>{eventYear(e)}</b>
                <span>{e.text}</span>
              </button>
            </li>
          {/each}
        </ol>
      {/if}
    </div>
  {/if}
</aside>

<style>
  .panel {
    width: 320px;
    max-height: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .head {
    display: flex;
    align-items: center;
    border-bottom: 1px solid transparent;
  }
  .open .head {
    border-bottom-color: var(--line);
  }
  .tabs {
    display: flex;
    flex: 1;
    min-width: 0;
  }
  .tabs button {
    all: unset;
    cursor: pointer;
    padding: 11px 6px 9px;
    margin-left: 10px;
    font-weight: 600;
    font-size: 15px;
    white-space: nowrap;
    color: var(--muted);
    border-bottom: 2px solid transparent;
  }
  .tabs button[aria-selected="true"] {
    color: var(--ink);
  }
  .open .tabs button[aria-selected="true"] {
    border-bottom-color: var(--accent);
  }
  .yr {
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  .fold {
    all: unset;
    cursor: pointer;
    width: 48px;
    align-self: stretch;
    display: grid;
    place-items: center;
  }
  .chev {
    width: 8px;
    height: 8px;
    border-right: 2px solid var(--muted);
    border-bottom: 2px solid var(--muted);
    transform: translateY(-2px) rotate(45deg);
    transition: transform 0.2s;
  }
  .open .chev {
    transform: translateY(2px) rotate(-135deg);
  }
  .tabs button:focus-visible,
  .fold:focus-visible,
  .list button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .body {
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 6px 0;
  }
  .list button {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    cursor: pointer;
    display: grid;
    grid-template-columns: 14px 1fr auto;
    gap: 10px;
    align-items: center;
    padding: 6px 16px 6px 13px;
    border-left: 3px solid transparent;
  }
  .list button:hover,
  .list button.active {
    background: var(--paper-2);
  }
  .name {
    font-weight: 500;
  }
  .area {
    color: var(--muted);
    font: 12px var(--sans);
    font-variant-numeric: tabular-nums;
  }
  .events button {
    grid-template-columns: 3.2em 1fr;
    align-items: baseline;
  }
  .events b {
    font-family: var(--sans);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .events button.active {
    box-shadow: inset 3px 0 var(--accent);
  }
  .find {
    padding: 10px 12px 4px;
  }
  .find input {
    box-sizing: border-box;
    width: 100%;
    padding: 7px 10px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fffdf8;
    color: var(--ink);
    font: 14px/1.3 var(--sans);
  }
  .find input:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 0;
  }
  .find .list {
    margin: 4px -12px 0;
    border-bottom: 1px solid var(--line);
  }
  .find .list button {
    grid-template-columns: 14px 1fr;
  }
  .find small {
    font: 12px var(--sans);
    color: var(--muted);
  }
  .blank {
    background: none;
    border-style: dashed;
  }
  .jump {
    margin: 0;
    padding: 4px 16px 8px;
  }
  .signs {
    padding: 4px 16px 6px;
    color: var(--muted);
  }
  .signs[open] {
    padding-bottom: 10px;
    border-bottom: 1px solid var(--line);
    color: var(--ink);
  }
  .signs summary {
    cursor: pointer;
    font: 12.5px/1.8 var(--sans);
  }
  .signs summary:focus-visible {
    outline: 2px solid var(--accent);
  }
  .empty {
    margin: 0;
    padding: 10px 16px;
    color: var(--muted);
  }
  .empty a {
    color: var(--accent);
  }
  .link {
    all: unset;
    cursor: pointer;
    color: var(--accent);
    text-decoration: underline;
  }
  .link:focus-visible {
    outline: 2px solid var(--accent);
  }
  /* room for a finger */
  @media (pointer: coarse) {
    .list button {
      min-height: 40px;
    }
    /* smaller, and an iPhone zooms the page in when the field is tapped */
    .find input {
      font-size: 16px;
    }
  }
  @media (max-height: 430px) {
    .panel {
      width: 300px;
    }
    .tabs button {
      margin-left: 6px;
      font-size: 14px;
    }
  }
  /* a phone held upright: the map shows below, with the state just tapped */
  @media (max-width: 559px), (max-width: 719px) and (orientation: portrait) {
    .panel {
      width: auto;
      min-height: 0;
      max-height: min(100%, 40dvh);
    }
  }
  /* a very low window: see App.svelte */
  @media (max-width: 559px) and (max-height: 330px) {
    .panel.open {
      max-height: 100%;
    }
  }
</style>
