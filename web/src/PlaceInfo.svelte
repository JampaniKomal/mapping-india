<script lang="ts">
  // The place the reader clicked: every state that held it, year by year. Tap one to go there.
  import type { Now } from "./map/index.ts";
  import { historyOf, type Atlas } from "./map/atlas.ts";
  import { mayAdd } from "./edit.ts";
  import { fmtYear } from "./panels.ts";

  interface Props {
    place: number;
    data: Atlas;
    now: Now;
    onclose: () => void;
    ongo: (year: number) => void;
    /** open the border editor for a state that is missing here */
    onadd: () => void;
  }
  let { place, data, now, onclose, ongo, onadd }: Props = $props();

  const d = $derived(data.regions.districts[place]!);
  const region = $derived(data.regions.groups.get(d.group)!.name);
  const spans = $derived(historyOf(data, place));
  const holder = $derived(now.holder[place]);
</script>

<section class="place" aria-labelledby="place-{d.id}">
  <button class="close" onclick={onclose} aria-label="Close this place">×</button>
  <h3 id="place-{d.id}" tabindex="-1">{d.name} through time <span class="muted">{region === d.name ? "" : region}</span></h3>
  {#if !holder}
    <p class="muted">
      No state is mapped here in {fmtYear(now.year)}.
      {#if mayAdd(data, place, now.year)}<button class="link" onclick={onadd}>Add a missing state</button>{/if}
    </p>
  {/if}
  {#if spans.length}
    <ol>
      {#each spans as s (s.from)}
        {@const state = data.states[s.state]!}
        {@const here = s.from <= now.year && now.year < s.to}
        <li>
          <button class:here onclick={() => ongo(s.from)} aria-current={here ? "true" : undefined}>
            <span class="years">{s.from}–{s.to - 1}</span>
            <span class="swatch" style:background={state.color}></span>
            <span>{s.name}</span>
          </button>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="muted">No state is mapped here in any year yet.</p>
  {/if}
</section>

<style>
  .place {
    padding: 10px 0 8px;
    border-bottom: 1px solid var(--line);
  }
  h3:focus {
    outline: none;
  }
  h3 {
    margin: 0 34px 4px 16px;
    font-size: 15px;
    line-height: 1.25;
  }
  h3 .muted {
    font-weight: 400;
    font-size: 12.5px;
  }
  .muted {
    color: var(--muted);
  }
  p {
    margin: 0 16px 6px;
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
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li button {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    cursor: pointer;
    display: grid;
    grid-template-columns: 6.2em 12px 1fr;
    gap: 8px;
    align-items: center;
    padding: 3px 16px 3px 13px;
    border-left: 3px solid transparent;
    font-size: 13.5px;
  }
  li button:hover {
    background: var(--paper-2);
  }
  li button.here {
    border-left-color: var(--accent);
    background: var(--paper-2);
    font-weight: 600;
  }
  li button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .years {
    font: 12px var(--sans);
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .place > :global(.close) {
    margin-right: 2px;
  }
  /* room for a finger */
  @media (pointer: coarse) {
    li button {
      padding-block: 8px;
    }
    .link {
      padding-block: 6px;
    }
  }
</style>
