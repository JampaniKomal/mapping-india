<script lang="ts">
  // The app shell: the map, the ribbon timeline and Play. Step 3.3 adds the panels.
  import { onMount } from "svelte";
  import { createAtlas, type Atlas } from "./map/index.ts";
  import Timeline from "./Timeline.svelte";
  import Play from "./Play.svelte";
  import { keyYear, segments, ticks } from "./timeline.ts";

  const params = new URLSearchParams(location.search);
  // The data sits next to the app's own folder: site/gl/ reads site/data/.
  const dataUrl = new URL("../data/", document.baseURI);

  let container: HTMLDivElement;
  let atlas = $state.raw<Atlas | null>(null); // raw: the map and its data need no deep proxy
  let error = $state<string | null>(null);
  let year = $state(Number(params.get("year")) || 1);
  let playing = $state(false);

  const data = $derived(atlas?.data);
  const ribbon = $derived(data ? segments(data.index) : []);
  const eventTicks = $derived(data ? ticks(data.events, data.first, data.last) : []);

  onMount(() => {
    createAtlas(container, dataUrl, year)
      .then((a) => {
        atlas = a;
        year = Math.max(a.data.first, Math.min(a.data.last, year));
        (window as unknown as { atlas: Atlas }).atlas = a; // for checks from the browser console
      })
      .catch((e: unknown) => (error = e instanceof Error ? e.message : String(e)));
  });

  // Every year change moves the map.
  $effect(() => {
    if (!atlas) return;
    atlas.setYear(year).catch((e: unknown) => (error = e instanceof Error ? e.message : String(e)));
  });

  // Keep ?year= in the address so links share the view, at most every 400 ms: Play changes the
  // year 25 times a second, and browsers refuse too many address changes.
  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const y = year;
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const url = new URL(location.href);
      url.searchParams.set("year", String(y));
      history.replaceState(null, "", url);
    }, 400);
  });

  // Keys: ← → a year (Shift: ten), Home / End, Space to play or pause. Not while typing in a field,
  // and Space on a button is left to the button. Caught on the way down (capture), so a focused map
  // does not also pan with the arrows; it keeps + and − for zoom.
  function onkeydown(e: KeyboardEvent) {
    if (!data || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target as HTMLElement;
    if (t.closest("textarea, select, [contenteditable]") || (t instanceof HTMLInputElement && t.type !== "range")) return;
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

{#if error}
  <p class="note" role="alert">The map could not load: {error}</p>
{:else if !atlas || !data}
  <p class="note">Loading the map…</p>
{:else}
  <Timeline
    bind:year
    min={data.first}
    max={data.last}
    segments={ribbon}
    ticks={eventTicks}
    polities={data.polities}
    ongrab={() => (playing = false)}
  />
  <Play bind:year bind:playing min={data.first} max={data.last} />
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
</style>
