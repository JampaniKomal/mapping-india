<script lang="ts">
  // "Try options" (?lab in the address): flip between timeline designs on the real map. Kept in this
  // browser (localStorage). Temporary: removed once one is chosen.
  type Variant = "thermo" | "tube" | "both" | "fine";
  interface Props {
    variant: Variant;
  }
  let { variant = $bindable() }: Props = $props();
  $effect(() => localStorage.setItem("lab-timeline", variant));
  const options: [Variant, string][] = [
    ["thermo", "Thermometer"],
    ["tube", "Tape in a tube"],
    ["both", "Both"],
    ["fine", "Thermometer + fine drag"],
  ];
</script>

<div class="lab card">
  <span class="k">Try options · Timeline</span>
  <div class="row">
    {#each options as [v, label] (v)}
      <button type="button" class:on={variant === v} onclick={() => (variant = v)}>{label}</button>
    {/each}
  </div>
</div>

<style>
  .lab {
    position: absolute;
    left: 16px;
    bottom: 160px;
    z-index: 5;
    padding: 8px 10px;
    font: 12.5px var(--sans);
  }
  .k {
    font-weight: 700;
    color: var(--accent);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 6px;
    max-width: 300px;
  }
  button {
    all: unset;
    padding: 3px 9px;
    border-radius: 999px;
    border: 1px solid var(--line);
    cursor: pointer;
    white-space: nowrap;
  }
  button.on {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
  }
</style>
