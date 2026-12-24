<script lang="ts">
  // The timeline: the years slide under a fixed needle, like a tape measure, at 7–9 px a year, so a
  // finger can land on any year however long the range grows. Drag it (a flick keeps it moving), tap
  // a spot or an event dot to go there, or scroll a wheel or trackpad over it. The tape is only a
  // tape: who held most land is in the panel. Five separate pieces of paper float on the map, with no
  // box around them: ‹, the year (a box you can type in, of fixed width so nothing moves as the
  // digits change), ›, the tape in its tube, and Play. On a phone held upright the tube takes a row of
  // its own.
  // Three other designs were tried and set aside on 21 Dec 2026 (docs/DECISIONS.md says how to get
  // them back from git).
  import { eventYear } from "./panels.ts";
  import YearBox from "./YearBox.svelte";
  import Play from "./Play.svelte";

  interface Props {
    year: number;
    playing: boolean;
    min: number;
    max: number;
    ticks: { year: number; text: string }[];
  }
  let { year = $bindable(), playing = $bindable(), min, max, ticks }: Props = $props();

  let width = $state(0);
  const ppy = $derived(width < 720 ? 7 : 9);
  let pos = $state(year); // the year under the needle, with its fraction while it moves
  let free = $state(false); // dragged, flung, gliding or scrolled: the tape leads and the year follows
  let tape = $state<HTMLDivElement>();

  const clamp = (p: number) => Math.max(min, Math.min(max, p));
  const x = (y: number) => (y - min) * ppy;
  const shift = $derived(width / 2 - x(pos));

  // Play, the keys and the year box move the year; the tape follows.
  $effect(() => {
    const y = year;
    if (!free) pos = y;
  });

  function set(p: number) {
    pos = clamp(p);
    const y = Math.round(pos);
    if (y !== year) year = y;
  }

  let frame = 0;
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(wheelTimer);
  }
  /** Ease to a whole year. */
  function glide(target: number, ms = 260) {
    stop();
    free = true;
    const from = pos,
      to = clamp(target),
      t0 = performance.now();
    frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - t0) / ms);
      set(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
      else free = false;
    });
  }
  /** Keep moving after a flick, slowing down, then settle on a whole year. */
  function fling(v: number) {
    stop();
    free = true;
    let last = performance.now();
    frame = requestAnimationFrame(function step(now) {
      const dt = now - last;
      last = now;
      set(pos + v * dt);
      v *= 0.995 ** dt;
      if (Math.abs(v) < 0.004 || pos <= min || pos >= max) glide(Math.round(pos), 180);
      else frame = requestAnimationFrame(step);
    });
  }

  // Dragging the tape.
  let startX = 0,
    startPos = 0,
    moved = 0,
    dragging = false;
  let samples: { t: number; x: number }[] = [];
  function down(e: PointerEvent) {
    if (e.button > 0) return;
    stop();
    playing = false;
    tape!.setPointerCapture(e.pointerId);
    dragging = free = true;
    startX = e.clientX;
    startPos = pos;
    moved = 0;
    samples = [{ t: e.timeStamp, x: e.clientX }];
  }
  function move(e: PointerEvent) {
    if (!dragging) return;
    const dx = e.clientX - startX;
    moved = Math.max(moved, Math.abs(dx));
    set(startPos - dx / ppy);
    samples.push({ t: e.timeStamp, x: e.clientX });
    while (samples.length > 2 && e.timeStamp - samples[0]!.t > 100) samples.shift();
  }
  function up(e: PointerEvent) {
    if (!dragging) return;
    dragging = false;
    if (moved < 5) {
      // a tap: go to the year tapped, or to an event dot within 8 px of it
      const r = tape!.getBoundingClientRect();
      const at = pos + (e.clientX - r.left - width / 2) / ppy;
      const near = ticks.find((t) => Math.abs(t.year - at) * ppy <= 8);
      glide(near ? near.year : Math.round(at));
      return;
    }
    const a = samples[0]!,
      b = samples.at(-1)!;
    const v = b.t > a.t ? -(b.x - a.x) / (b.t - a.t) / ppy : 0; // years per ms
    if (Math.abs(v) > 0.01) fling(v);
    else glide(Math.round(pos), 150);
  }

  // A wheel or a trackpad moves the tape; it settles on a whole year once the scrolling stops.
  let wheelTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const el = tape;
    if (!el) return;
    const onwheel = (e: WheelEvent) => {
      e.preventDefault(); // not the map's zoom, not the page
      cancelAnimationFrame(frame);
      playing = false;
      free = true;
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      set(pos + ((e.deltaMode === 1 ? 20 : 1) * d) / ppy / 2);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => glide(Math.round(pos), 150), 140);
    };
    el.addEventListener("wheel", onwheel, { passive: false });
    return () => el.removeEventListener("wheel", onwheel);
  });

  const decades = $derived.by(() => {
    const out: number[] = [];
    for (let y = Math.ceil(min / 10) * 10; y <= max; y += 10) out.push(y);
    return out;
  });
  const step = (d: number) => {
    stop();
    playing = false;
    free = false;
    year = Math.max(min, Math.min(max, year + d));
  };
</script>

<div class="dock" data-dock>
  <button class="step prev" type="button" onclick={() => step(-1)} disabled={year <= min} aria-label="One year back" title="One year back (←)">
    ‹
  </button>
  <div class="year paper"><YearBox bind:year {min} {max} onjump={() => (playing = false)} /></div>
  <button class="step next" type="button" onclick={() => step(1)} disabled={year >= max} aria-label="One year on" title="One year on (→)">
    ›
  </button>
  <div
    class="tape"
    bind:this={tape}
    bind:clientWidth={width}
    role="slider"
    tabindex="0"
    aria-label="Year"
    aria-valuemin={min}
    aria-valuemax={max}
    aria-valuenow={year}
    aria-valuetext="{year} CE"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
  >
    <div
      class="strip"
      class:smooth={!free}
      style:transform="translateX({shift}px)"
      style:width="{x(max) + 1}px"
      style:--ppy="{ppy}px"
      style:--first="{((10 - (min % 10)) % 10) * ppy}px"
    >
      <div class="beyond before"><span>No maps before {min} CE</span></div>
      <div class="beyond after"><span>No maps after {max} CE</span></div>
      {#each ticks as t (t.year + t.text)}<i class="dot" style:left="{x(t.year)}px" title="{eventYear(t)} CE: {t.text}"></i>{/each}
      <div class="ticks"></div>
      {#each decades as d (d)}<span class="num" class:century={d % 100 === 0} style:left="{x(d)}px">{d}</span>{/each}
    </div>
    <div class="needle" aria-hidden="true"></div>
  </div>
  <div class="play"><Play bind:year bind:playing {min} {max} /></div>
</div>

<style>
  /* no box: the map shows between the pieces, and can be dragged there */
  .dock {
    position: relative;
    display: grid;
    grid-template-columns: auto auto auto 1fr auto;
    grid-template-areas: "prev year next middle play";
    align-items: center;
    gap: 8px;
    padding: 0 calc(16px + env(safe-area-inset-right)) calc(14px + env(safe-area-inset-bottom)) calc(16px + env(safe-area-inset-left));
    pointer-events: none;
    user-select: none;
  }
  .dock > * {
    pointer-events: auto;
  }
  .prev {
    grid-area: prev;
  }
  .next {
    grid-area: next;
  }
  .year {
    grid-area: year;
    display: grid;
    place-items: center;
    width: 132px; /* fits "1947 CE": the pieces beside it never move */
    height: 46px;
    box-sizing: border-box;
  }
  .play {
    grid-area: play;
  }
  .step {
    box-sizing: border-box;
    padding: 0 0 3px;
    border: 1px solid var(--line);
    background: var(--grain), var(--paper);
    box-shadow: var(--shadow);
    width: 46px;
    height: 46px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font: 400 26px/1 var(--serif);
    color: var(--ink);
    cursor: pointer;
  }
  .step:hover:not(:disabled) {
    background: var(--grain), var(--paper-2);
  }
  .step:focus-visible {
    outline: 2px solid var(--accent);
  }
  .step:disabled {
    color: rgba(43, 33, 24, 0.3);
    cursor: default;
  }
  /* the tape in its tube: a groove of paper, the years printed along it */
  .tape {
    grid-area: middle;
    min-width: 0;
    position: relative;
    height: 46px;
    border-radius: 23px;
    overflow: hidden;
    cursor: grab;
    touch-action: none;
    outline: none;
    background: var(--grain), var(--paper);
    box-shadow:
      inset 0 1px 3px rgba(42, 32, 23, 0.22),
      0 0 0 1px var(--line),
      var(--shadow);
  }
  .tape:active {
    cursor: grabbing;
  }
  .tape:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .tape:focus-visible .needle {
    box-shadow: 0 0 0 3px rgba(29, 111, 165, 0.5);
  }
  .strip {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 0;
    will-change: transform;
  }
  .strip.smooth {
    transition: transform 90ms linear;
  }
  .dot {
    position: absolute;
    top: 4px;
    width: 7px;
    height: 7px;
    margin-left: -3.5px;
    border-radius: 50%;
    background: var(--ink);
    box-shadow: 0 0 0 1.5px var(--paper);
  }
  /* outside the years drawn so far: hatched, and said in words, rather than blank */
  .beyond {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2000px;
    display: flex;
    align-items: center;
    background: repeating-linear-gradient(135deg, rgba(43, 33, 24, 0.07) 0 5px, transparent 5px 10px);
  }
  .before {
    right: 100%;
    justify-content: flex-end;
  }
  .after {
    left: 100%;
  }
  .beyond span {
    margin: 0 14px;
    font: italic 12px var(--sans);
    color: var(--muted);
    white-space: nowrap;
  }
  .ticks {
    position: absolute;
    left: 0;
    right: 0;
    top: 14px;
    height: 14px;
    background:
      linear-gradient(rgba(43, 33, 24, 0.5), rgba(43, 33, 24, 0.5)) 0 0 / 100% 1px no-repeat,
      repeating-linear-gradient(to right, rgba(43, 33, 24, 0.75) 0 1px, transparent 1px calc(var(--ppy) * 10)) var(--first) 0 / 100% 14px no-repeat,
      repeating-linear-gradient(to right, rgba(43, 33, 24, 0.3) 0 1px, transparent 1px var(--ppy)) 0 0 / 100% 6px no-repeat;
  }
  .num {
    position: absolute;
    top: 29px;
    transform: translateX(-50%);
    font: 11px/14px var(--sans);
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .num.century {
    font-weight: 700;
    color: var(--ink);
  }
  .needle {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 50%;
    width: 2px;
    margin-left: -1px;
    background: var(--accent);
    pointer-events: none;
  }
  .needle::before {
    content: "";
    position: absolute;
    top: 0;
    left: -5px;
    border: 6px solid transparent;
    border-top: 7px solid var(--accent);
    border-bottom: 0;
  }
  /* a phone held upright, and one held sideways */
  @media (max-width: 559px), (max-width: 719px) and (orientation: portrait) {
    .dock {
      grid-template-areas: "prev year next . play" "middle middle middle middle middle";
      padding: 0 10px calc(10px + env(safe-area-inset-bottom));
    }
  }
  @media (max-height: 430px) {
    .dock {
      padding-bottom: calc(6px + env(safe-area-inset-bottom));
    }
  }
</style>
