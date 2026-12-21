<script lang="ts">
  // The side panel: the states on the map this year (with one state's details on top when one is
  // selected) and the events list. It folds to its header; on phones it starts folded.
  import type { AtlasData, Now } from "./map/index.ts";
  import { overlordAt } from "./map/era.ts";
  import { REPO, fmtArea, fmtYear, recentEvent } from "./panels.ts";
  import StateInfo from "./StateInfo.svelte";

  interface Props {
    data: AtlasData;
    now: Now;
    selected: string | null;
    open: boolean;
    tab: "states" | "events";
    onselect: (id: string | null) => void;
    onhover: (id: string | null) => void;
    ongo: (year: number) => void;
  }
  let { data, now, selected, open = $bindable(), tab = $bindable(), onselect, onhover, ongo }: Props = $props();

  let body = $state<HTMLDivElement>();
  const current = $derived(recentEvent(data.events, now.year));
  const events = $derived([...data.events].sort((a, b) => a.year - b.year));

  // A new selection shows its details from the top.
  $effect(() => {
    if (selected && body) body.scrollTop = 0;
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
        {#if selected}
          <StateInfo id={selected} {data} {now} onclose={() => onselect(null)} {onselect} {ongo} />
        {/if}
        {#if now.shapes.length}
          <ul class="list">
            {#each now.shapes as s (s.id)}
              {@const p = data.polities.get(s.polity)}
              {@const ov = overlordAt(p, now.year)}
              {@const ovp = ov ? data.polities.get(ov.overlord) : undefined}
              <li>
                <button
                  class:active={s.polity === selected}
                  style:border-left={ov && ovp ? `3px ${ov.relation === "tributary" ? "dashed" : "solid"} ${ovp.color}` : undefined}
                  title={ov && ovp ? `${ov.relation === "vassal" ? "Vassal of" : "Tributary to"} ${ovp.name}` : undefined}
                  onclick={() => onselect(s.polity)}
                  onmouseenter={() => onhover(s.polity)}
                  onmouseleave={() => onhover(null)}
                  onfocus={() => onhover(s.polity)}
                  onblur={() => onhover(null)}
                >
                  <span class="swatch" style:background={p?.color ?? "#999"}></span>
                  <span class="name">{s.territory.name || p?.name || s.polity}</span>
                  <span class="area">{fmtArea(s.area)}</span>
                </button>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="empty">
            {now.era ? "No state is mapped in this year." : "This year's borders are not drawn yet."}
            <a href="https://github.com/{REPO}/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener">Help add them</a>
          </p>
        {/if}
      {:else}
        <ol class="list events">
          {#each events as e (e.year + e.text)}
            <li>
              <button class:active={e === current} onclick={() => ongo(e.year)} aria-current={e === current ? "true" : undefined}>
                <b>{e.year}</b>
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
    width: 40px;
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
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .events button.active {
    box-shadow: inset 3px 0 var(--accent);
  }
  .empty {
    margin: 0;
    padding: 10px 16px;
    color: var(--muted);
  }
  .empty a {
    color: var(--accent);
  }
  @media (max-width: 719px) {
    /* half the screen at most, so the state just tapped stays in sight below */
    .panel {
      width: auto;
      min-height: 0;
      max-height: min(100%, 52dvh);
    }
  }
</style>
