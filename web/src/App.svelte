<script lang="ts">
  // The app shell. For now: the map and a plain year slider to drive it. Step 3.2 replaces the
  // slider with the ribbon timeline and Play; 3.3 adds the panels.
  import { onMount } from "svelte";
  import { createAtlas, type Atlas } from "./map/index.ts";

  const params = new URLSearchParams(location.search);
  // The data sits next to the app's own folder: site/gl/ reads site/data/.
  const dataUrl = new URL("../data/", document.baseURI);

  let container: HTMLDivElement;
  let atlas: Atlas | null = $state(null);
  let error: string | null = $state(null);
  let year = $state(Number(params.get("year")) || 1);

  onMount(() => {
    createAtlas(container, dataUrl, year)
      .then((a) => {
        atlas = a;
        year = Math.max(a.data.first, Math.min(a.data.last, year));
        (window as unknown as { atlas: Atlas }).atlas = a; // for checks from the browser console
      })
      .catch((e: unknown) => (error = e instanceof Error ? e.message : String(e)));
  });

  // Every year change: update the map and keep ?year= in the address, so links share the view.
  $effect(() => {
    if (!atlas) return;
    atlas.setYear(year).catch((e: unknown) => (error = e instanceof Error ? e.message : String(e)));
    const url = new URL(location.href);
    url.searchParams.set("year", String(year));
    history.replaceState(null, "", url);
  });
</script>

<div class="map" bind:this={container} aria-label="Map of South Asia"></div>

{#if error}
  <p class="note" role="alert">The map could not load: {error}</p>
{:else if !atlas}
  <p class="note">Loading the map…</p>
{:else}
  <div class="year-bar">
    <output for="year">{year} <small>CE</small></output>
    <input id="year" type="range" min={atlas.data.first} max={atlas.data.last} bind:value={year} aria-label="Year" />
  </div>
{/if}

<style>
  .map {
    position: absolute;
    inset: 0;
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
  .year-bar {
    position: absolute;
    left: 16px;
    right: 16px;
    bottom: calc(20px + env(safe-area-inset-bottom));
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 14px;
    border-radius: 14px;
    background: rgba(255, 252, 245, 0.92);
    box-shadow: 0 3px 12px rgba(40, 30, 20, 0.25);
  }
  output {
    min-width: 5.5em;
    font-size: 22px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  output small {
    font-size: 13px;
    font-weight: 400;
  }
  input {
    flex: 1;
    accent-color: #2b2118;
  }
</style>
