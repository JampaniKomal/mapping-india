<script lang="ts">
  // The ribbon timeline from spike 1. Each span of years is painted in the colour of the state that
  // held the most land; white ticks mark events; the year rides on the handle. A native range input
  // lies over it all, invisible, so dragging, touch, keyboard and screen readers work as for any slider.
  import type { Polity } from "./map/types.ts";
  import { labelShift, pct, type Segment } from "./timeline.ts";

  interface Props {
    year: number;
    min: number;
    max: number;
    segments: Segment[];
    ticks: { year: number; text: string; at: number }[];
    polities: Map<string, Polity>;
    /** called when the reader grabs the slider (Play stops) */
    ongrab?: () => void;
  }
  let { year = $bindable(), min, max, segments, ticks, polities, ongrab }: Props = $props();

  const p = $derived(pct(year, min, max));
  const segTitle = (s: Segment) => {
    const name = s.polity ? (polities.get(s.polity)?.name ?? s.polity) : "no borders drawn yet";
    return `${s.from}–${s.to - 1} CE: ${name}`;
  };
</script>

<div class="timeline">
  <div class="ribbon" aria-hidden="true">
    {#each segments as s (s.from)}
      <i
        style:flex={s.to - s.from}
        style:background={s.polity ? (polities.get(s.polity)?.color ?? "#b9ae98") : "#e4dccb"}
        title={segTitle(s)}
      ></i>
    {/each}
  </div>
  <div class="ticks" aria-hidden="true">
    {#each ticks as t (t.year + t.text)}
      <b style:left="{t.at}%" title="{t.year} CE: {t.text}"></b>
    {/each}
  </div>
  <div class="handle" style:left="{p}%" aria-hidden="true"></div>
  <output class="year" style:left="{p}%" style:transform="translateX({labelShift(p)}%)" aria-hidden="true"
    >{year}<small>CE</small></output
  >
  <input
    type="range"
    {min}
    {max}
    step="1"
    bind:value={year}
    aria-label="Year"
    aria-valuetext="{year} CE"
    onpointerdown={() => ongrab?.()}
  />
</div>

<style>
  .timeline {
    position: absolute;
    left: 16px;
    right: 80px; /* room for Play on the right, with the handle clear of it at the last year */
    bottom: calc(26px + env(safe-area-inset-bottom));
    height: 22px;
  }
  .ribbon {
    position: absolute;
    inset: 0;
    display: flex;
    overflow: hidden;
    border-radius: 11px;
    background: #e4dccb;
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.6) inset,
      0 3px 12px rgba(40, 30, 20, 0.25);
  }
  .ribbon i {
    display: block;
    height: 100%;
    opacity: 0.85;
  }
  .ticks {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .ticks b {
    position: absolute;
    top: 3px;
    bottom: 3px;
    width: 2px;
    margin-left: -1px;
    border-radius: 1px;
    background: rgba(255, 252, 245, 0.85);
  }
  .handle {
    position: absolute;
    top: 50%;
    width: 30px;
    height: 30px;
    margin: -15px 0 0 -15px;
    border: 2px solid #2b2118;
    border-radius: 50%;
    box-sizing: border-box;
    background: #fffaf0;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
    pointer-events: none;
  }
  .year {
    position: absolute;
    bottom: 30px;
    white-space: nowrap;
    pointer-events: none;
    font-size: 30px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: #2b2118;
    text-shadow:
      0 0 4px #fffaf0,
      0 0 10px #fffaf0,
      0 0 18px #fffaf0;
  }
  .year small {
    margin-left: 3px;
    font-size: 15px;
    font-weight: 400;
  }
  /* The real slider: invisible, a little taller than the ribbon so it is easy to grab with a thumb. */
  input {
    position: absolute;
    inset: -14px 0;
    width: 100%;
    height: calc(100% + 28px);
    margin: 0;
    opacity: 0;
    cursor: grab;
    touch-action: none;
  }
  input:active {
    cursor: grabbing;
  }
  /* Keyboard focus shows on the handle, since the input itself is invisible. */
  .timeline:has(input:focus-visible) .handle {
    outline: 3px solid #1d6fa5;
    outline-offset: 2px;
  }
</style>
