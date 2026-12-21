<script lang="ts">
  // The timeline: the years slide under a fixed needle, like a tape measure, at 7–9 px a year, so a
  // finger can land on any year however long the range grows. Drag it (a flick keeps it moving), tap
  // a spot or an event dot to go there, or scroll a wheel or trackpad over it. The tape is only a
  // tape: who held most land is in the panel. The thin strip above it is a thermometer: it fills,
  // in the colour of the biggest state of each stretch, from the first year to this one; tap or drag
  // it to go far. Five separate pieces of paper float on the map, with no box around them: ‹, the
  // year (a box you can type in, of fixed width so nothing moves as the digits change), ›, the tube,
  // and Play. On phones the tube takes a row of its own under the others.
  import type { Polity } from "./map/types.ts";
  import type { Segment } from "./timeline.ts";
  import YearBox from "./YearBox.svelte";
  import Play from "./Play.svelte";

  interface Props {
    year: number;
    playing: boolean;
    min: number;
    max: number;
    segments: Segment[];
    ticks: { year: number; text: string }[];
    polities: Map<string, Polity>;
    /** trial designs (Try options): the whole range as a thermometer, the tape in a tube, both, or
     *  the thermometer with a slow "fine" drag and a magnifier */
    variant?: "thermo" | "tube" | "both" | "fine";
  }
  let { year = $bindable(), playing = $bindable(), min, max, segments, ticks, polities, variant = "tube" }: Props = $props();
  const big = $derived(variant === "thermo" || variant === "fine");
  const hasTape = $derived(variant === "tube" || variant === "both");

  let width = $state(0);
  const ppy = $derived(width < 720 ? 7 : 9);
  let pos = $state(year); // the year under the needle, with its fraction while it moves
  let free = $state(false); // dragged, flung, gliding or scrolled: the tape leads and the year follows
  let tape = $state<HTMLDivElement>();
  let overview = $state<HTMLDivElement>();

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

  // The thermometer: the whole range; press or drag on it to go far.
  let scrubbing = $state(false);
  let fine = $state(false); // "fine": the pointer is above the tube, so it moves 12 times slower
  let lastX = 0;
  function scrub(e: PointerEvent) {
    const r = overview!.getBoundingClientRect();
    if (variant === "fine") {
      fine = r.top - e.clientY > 24;
      if (fine) set(pos + ((e.clientX - lastX) * span) / r.width / 12);
      lastX = e.clientX;
      if (fine) return;
    }
    set(min + ((e.clientX - r.left) / r.width) * (max - min));
  }
  function odown(e: PointerEvent) {
    if (e.button > 0) return;
    stop();
    playing = false;
    overview!.setPointerCapture(e.pointerId);
    scrubbing = free = true;
    lastX = e.clientX;
    scrub(e);
  }
  function omove(e: PointerEvent) {
    if (scrubbing) scrub(e);
  }
  function oup() {
    if (!scrubbing) return;
    scrubbing = fine = false;
    glide(Math.round(pos), 150);
  }

  const color = (s: Segment) => (s.polity ? (polities.get(s.polity)?.color ?? "#b9ae98") : "transparent");
  const decades = $derived.by(() => {
    const out: number[] = [];
    for (let y = Math.ceil(min / 10) * 10; y <= max; y += 10) out.push(y);
    return out;
  });
  const span = $derived(max - min || 1);
  const filled = $derived(((pos - min) / span) * 100);
  const centuries = $derived.by(() => {
    const out = [min];
    for (let y = Math.ceil((min + 1) / 100) * 100; y < max - span * 0.05; y += 100) out.push(y);
    return [...out, max];
  });
  const nowColor = $derived(color(segments.find((s) => pos >= s.from && pos <= s.to) ?? segments[0]!));
  // the magnifier's years: 18 either side, 6 px apart
  const near = $derived.by(() => {
    const out: number[] = [];
    for (let y = Math.max(min, Math.floor(pos) - 18); y <= Math.min(max, Math.ceil(pos) + 18); y++) out.push(y);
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
  <div class="middle" class:big>
    {#if variant !== "tube"}
      <!-- it takes the keyboard (tabindex) only when it is the slider, that is when there is no tape -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        class="thermo"
        class:big
        bind:this={overview}
        onpointerdown={odown}
        onpointermove={omove}
        onpointerup={oup}
        onpointercancel={oup}
        role={hasTape ? undefined : "slider"}
        tabindex={hasTape ? undefined : 0}
        aria-hidden={hasTape ? "true" : undefined}
        aria-label={hasTape ? undefined : "Year"}
        aria-valuemin={hasTape ? undefined : min}
        aria-valuemax={hasTape ? undefined : max}
        aria-valuenow={hasTape ? undefined : year}
        aria-valuetext={hasTape ? undefined : `${year} CE`}
      >
        {#if big}<span class="bulb" style:background={nowColor}></span>{/if}
        <div class="bands faint">{#each segments as s (s.from)}<i style:flex={s.to - s.from} style:background={color(s)}></i>{/each}</div>
        <div class="bands" style:clip-path="inset(0 {100 - filled}% 0 0)">
          {#each segments as s (s.from)}<i style:flex={s.to - s.from} style:background={color(s)}></i>{/each}
        </div>
        <b class="knob" style:left="{filled}%">
          {#if variant === "fine" && scrubbing}
            <span class="loupe">
              <span class="lens" style:transform="translateX({110 - (pos - Math.max(min, Math.floor(pos) - 18)) * 6}px)">
                {#each near as y (y)}<i class:ten={y % 10 === 0} style:left="{(y - Math.max(min, Math.floor(pos) - 18)) * 6}px">{#if y % 10 === 0}<em>{y}</em>{/if}</i>{/each}
              </span>
              <span class="hint">{fine ? "Fine: 12× slower" : "Slide up for exact years"}</span>
            </span>
          {/if}
        </b>
      </div>
      {#if big}
        <div class="centuries" aria-hidden="true">
          {#each centuries as c (c)}<span style:left="{((c - min) / span) * 100}%">{c}</span>{/each}
        </div>
      {/if}
    {/if}
    {#if hasTape}
      <div
        class="tape"
        class:tube={variant === "tube"}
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
          <div class="beyond after"><span>Maps after {max} CE are still being drawn</span></div>
          {#each ticks as t (t.year + t.text)}<i class="dot" style:left="{x(t.year)}px" title="{t.year} CE: {t.text}"></i>{/each}
          <div class="ticks"></div>
          {#each decades as d (d)}<span class="num" class:century={d % 100 === 0} style:left="{x(d)}px">{d}</span>{/each}
        </div>
        <div class="needle" aria-hidden="true"></div>
      </div>
    {/if}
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
    padding: 0 16px calc(14px + env(safe-area-inset-bottom));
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
  .middle {
    grid-area: middle;
    min-width: 0;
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
  /* The thermometer: coloured up to this year, faint after it, a knob at the top of the fill. */
  .thermo {
    position: relative;
    height: 8px;
    margin: 6px 0 4px;
    border-radius: 4px;
    background: var(--paper-2);
    box-shadow: 0 0 0 1px var(--line) inset;
    cursor: pointer;
    touch-action: none;
  }
  .bands {
    position: absolute;
    inset: 0;
    display: flex;
    border-radius: 4px;
    overflow: hidden;
  }
  .bands.faint {
    opacity: 0.22;
  }
  .thermo.big {
    height: 22px;
    margin: 0 0 0 16px;
    border-radius: 11px;
    background: var(--paper-2);
    box-shadow:
      inset 0 1px 3px rgba(0, 0, 0, 0.2),
      0 0 0 1px var(--line);
    outline: none;
  }
  .thermo.big .bands {
    border-radius: 11px;
  }
  .thermo.big .bands.faint {
    opacity: 0.15;
  }
  .thermo.big:focus-visible {
    box-shadow: 0 0 0 3px rgba(29, 111, 165, 0.5);
  }
  .bulb {
    position: absolute;
    left: -16px;
    top: 50%;
    width: 30px;
    height: 30px;
    margin-top: -15px;
    border-radius: 50%;
    box-shadow:
      0 0 0 2px var(--paper),
      0 0 0 3px var(--line);
  }
  .thermo.big .knob {
    width: 26px;
    height: 26px;
    margin: -13px 0 0 -13px;
  }
  .centuries {
    position: relative;
    height: 16px;
    margin: 3px 0 0 16px;
  }
  .centuries span {
    position: absolute;
    transform: translateX(-50%);
    font: 11px var(--sans);
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .middle.big {
    padding-top: 10px;
  }
  .loupe {
    position: absolute;
    bottom: calc(100% + 12px);
    left: 50%;
    width: 220px;
    margin-left: -110px;
    padding-bottom: 4px;
    border-radius: 10px;
    background: var(--paper);
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25);
    overflow: hidden;
    pointer-events: none;
  }
  .loupe::after {
    content: "";
    position: absolute;
    top: 0;
    height: 30px;
    left: 109px;
    width: 2px;
    background: var(--accent);
  }
  .lens {
    position: relative;
    display: block;
    height: 30px;
  }
  .lens i {
    position: absolute;
    top: 0;
    height: 7px;
    border-left: 1px solid rgba(43, 33, 24, 0.45);
  }
  .lens i.ten {
    height: 12px;
    border-left-color: var(--ink);
  }
  .lens em {
    position: absolute;
    top: 13px;
    transform: translateX(-50%);
    font: normal 11px var(--sans);
    color: var(--ink);
  }
  .hint {
    display: block;
    text-align: center;
    font: 11px var(--sans);
    color: var(--muted);
  }
  .knob {
    position: absolute;
    top: 50%;
    width: 14px;
    height: 14px;
    margin: -7px 0 0 -7px;
    box-sizing: border-box;
    border-radius: 50%;
    border: 2px solid var(--ink);
    background: #fffaf0;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }
  .tape {
    position: relative;
    height: 50px;
    overflow: hidden;
    cursor: grab;
    touch-action: none;
    outline: none;
    /* the tape fades out at both ends */
    mask-image: linear-gradient(to right, transparent, #000 8%, #000 92%, transparent);
  }
  .tape.tube {
    height: 46px;
    border-radius: 23px;
    background: var(--grain), var(--paper);
    box-shadow:
      inset 0 1px 3px rgba(42, 32, 23, 0.22),
      0 0 0 1px var(--line),
      var(--shadow);
    mask-image: none;
  }
  .tape.tube .ticks {
    top: 14px;
  }
  .tape.tube .num {
    top: 29px;
  }
  .tape.tube .dot {
    top: 4px;
  }
  .tape:active {
    cursor: grabbing;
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
    top: 5px;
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
    top: 16px;
    height: 14px;
    background:
      linear-gradient(rgba(43, 33, 24, 0.5), rgba(43, 33, 24, 0.5)) 0 0 / 100% 1px no-repeat,
      repeating-linear-gradient(to right, rgba(43, 33, 24, 0.75) 0 1px, transparent 1px calc(var(--ppy) * 10)) var(--first) 0 / 100% 14px no-repeat,
      repeating-linear-gradient(to right, rgba(43, 33, 24, 0.3) 0 1px, transparent 1px var(--ppy)) 0 0 / 100% 6px no-repeat;
  }
  .num {
    position: absolute;
    top: 32px;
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
  @media (max-width: 719px) {
    .dock {
      grid-template-areas: "prev year next . play" "middle middle middle middle middle";
      padding: 0 10px calc(10px + env(safe-area-inset-bottom));
    }
  }
  @media (max-height: 500px) {
    .dock {
      padding-top: 2px;
      padding-bottom: calc(2px + env(safe-area-inset-bottom));
    }
    .tape {
      height: 44px;
    }
    .ticks {
      top: 13px;
    }
    .num {
      top: 28px;
    }
  }
</style>
