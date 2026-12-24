<script lang="ts">
  // The year, large. Tap or click it (or Enter on it) and it turns into a box: type a year, Enter
  // goes there, Escape leaves it as it was. A year outside the drawn range goes to the nearest end
  // and says so.
  import { tick } from "svelte";

  interface Props {
    year: number;
    min: number;
    max: number;
    /** called before the year changes from the box (Play stops) */
    onjump?: () => void;
  }
  let { year = $bindable(), min, max, onjump }: Props = $props();

  let editing = $state(false);
  let text = $state("");
  let note = $state("");
  let input = $state<HTMLInputElement>();
  let button = $state<HTMLButtonElement>();
  let noteTimer: ReturnType<typeof setTimeout> | undefined;

  async function edit() {
    text = String(year);
    editing = true;
    await tick();
    input?.select();
  }
  function commit() {
    if (!editing) return;
    editing = false;
    const y = parseInt(text.replace(/[^\d-]/g, ""), 10);
    if (Number.isNaN(y)) return;
    const c = Math.max(min, Math.min(max, y));
    clearTimeout(noteTimer);
    note = c !== y ? `Borders are drawn for ${min}–${max} CE` : "";
    if (note) noteTimer = setTimeout(() => (note = ""), 3500);
    onjump?.();
    year = c;
  }
  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      editing = false;
    } else return;
    void tick().then(() => button?.focus()); // the box is gone: the keyboard stays with the year
  }
</script>

<span class="yearbox">
  {#if editing}
    <input
      bind:this={input}
      bind:value={text}
      class="field"
      inputmode="numeric"
      maxlength="5"
      aria-label="Go to year (CE)"
      {onkeydown}
      onblur={commit}
    />
  {:else}
    <button bind:this={button} class="year" type="button" onclick={edit} title="Type a year to go there" aria-label="Year {year} CE. Type a year to go there">
      {year}<small>CE</small>
    </button>
  {/if}
  {#if note}<span class="note" role="status">{note}</span>{/if}
</span>

<style>
  .yearbox {
    position: relative;
    width: 100%;
    display: flex;
    justify-content: center;
  }
  .year,
  .field {
    all: unset;
    box-sizing: border-box;
    border-radius: 11px;
    font: 600 30px/44px var(--serif);
    font-variant-numeric: tabular-nums;
    color: var(--ink);
    text-align: center;
  }
  .year {
    width: 100%;
    cursor: text;
  }
  .year:hover {
    background: rgba(43, 33, 24, 0.06);
  }
  .year:focus-visible,
  .field {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
    background: #fffdf8;
  }
  .field {
    width: 5.2ch;
  }
  small {
    margin-left: 4px;
    font: 400 15px var(--serif);
    color: var(--muted);
  }
  .note {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 50%;
    transform: translateX(-50%);
    white-space: nowrap;
    padding: 4px 10px;
    border-radius: 8px;
    background: rgba(43, 33, 24, 0.9);
    color: var(--paper);
    font: 12.5px var(--sans);
  }
</style>
