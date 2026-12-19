<script lang="ts">
  // Floating Play button: runs the year forward at PLAY_SPEED years a second, one step per frame.
  // From the last year it starts again at the first. The parent stops it when the reader grabs the
  // timeline (bind:playing).
  import { untrack } from "svelte";
  import { advance } from "./timeline.ts";

  interface Props {
    year: number;
    min: number;
    max: number;
    playing: boolean;
  }
  let { year = $bindable(), min, max, playing = $bindable() }: Props = $props();

  // Runs when `playing` changes, not on every year it sets (untrack).
  $effect(() => {
    if (!playing) return;
    untrack(() => {
      if (year >= max) year = min;
    });
    let pos = untrack(() => year);
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      // the reader moved the year some other way (keys): carry on from there
      if (Math.round(pos) !== year) pos = year;
      const r = advance(pos, now - last, untrack(() => max));
      last = now;
      pos = r.pos;
      year = Math.round(pos);
      if (r.done) playing = false;
      else frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

<button
  class="play"
  type="button"
  aria-label={playing ? "Pause" : "Play through the years"}
  title={playing ? "Pause (space)" : "Play (space)"}
  onclick={() => (playing = !playing)}
>
  {#if playing}
    <svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" rx="1" /><rect x="9.5" y="2" width="3.5" height="12" rx="1" /></svg>
  {:else}
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.2v11.6a.8.8 0 0 0 1.2.7l9.3-5.8a.8.8 0 0 0 0-1.4L5.2 1.5A.8.8 0 0 0 4 2.2z" /></svg>
  {/if}
</button>

<style>
  .play {
    position: absolute;
    right: 16px;
    bottom: calc(15px + env(safe-area-inset-bottom));
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgba(255, 252, 245, 0.95);
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
    color: #2b2118;
    cursor: pointer;
  }
  .play:focus-visible {
    outline: 3px solid #1d6fa5;
    outline-offset: 2px;
  }
  svg {
    width: 16px;
    height: 16px;
    fill: currentColor;
  }
</style>
