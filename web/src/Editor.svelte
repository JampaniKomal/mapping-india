<script lang="ts">
  // The border editor: click pieces of land on the map to add them to a state or take them away,
  // then send the change as a GitHub issue, already filled in. Nothing is saved on the site itself.
  import type { Atlas } from "./map/atlas.ts";
  import type { Border } from "./map/types.ts";
  import { changes, draftIssue, missing, type Draft } from "./edit.ts";
  import { fmtArea } from "./panels.ts";

  interface Props {
    data: Atlas;
    draft: Draft;
    /** the border the draft started from, or null for a new state */
    before: Border | null;
    /** paint whole regions instead of single pieces */
    whole: boolean;
    canUndo: boolean;
    /** a piece of land chosen by its name */
    onpick: (district: number) => void;
    onundo: () => void;
    onclose: () => void;
  }
  let { data, draft = $bindable(), before, whole = $bindable(), canUndo, onpick, onundo, onclose }: Props = $props();

  const s = $derived(draft.state === null ? null : data.states[draft.state]!);
  const c = $derived(changes(data, draft, before));
  const todo = $derived(missing(draft, c, data));
  // by name: a few names are there twice, and those carry their id
  const pieces = $derived.by(() => {
    const all = data.regions.districts, seen = new Map<string, number>();
    for (const d of all) seen.set(d.name, (seen.get(d.name) ?? 0) + 1);
    return all.map((d) => (seen.get(d.name)! > 1 ? `${d.name} (${d.id})` : d.name));
  });
  function byName(e: Event & { currentTarget: HTMLInputElement }) {
    const k = pieces.findIndex((n) => n.toLowerCase() === e.currentTarget.value.trim().toLowerCase());
    if (k < 0) return;
    onpick(k);
    e.currentTarget.value = "";
  }
  const names = (ids: number[]) => {
    const all = ids.map((i) => data.regions.districts[i]!.name);
    return all.length > 12 ? `${all.slice(0, 12).join(", ")} and ${all.length - 12} more` : all.join(", ");
  };
</script>

<section class="edit" aria-labelledby="edit-title">
  <button class="close" onclick={onclose} aria-label="Leave the editor">×</button>
  <h2 id="edit-title" tabindex="-1" {@attach (e: HTMLElement) => e.focus({ preventScroll: true })}>{s ? `Change ${s.name}` : "Add a state"}</h2>
  <p class="how">
    Click a piece of land on the map to add it or take it away.
    <label><input type="checkbox" bind:checked={whole} /> Whole regions at once</label>
  </p>
  <label class="field">Or by its name<input type="text" list="pieces" onchange={byName} placeholder="A town or region, then Enter" /></label>
  <datalist id="pieces">{#each pieces as name (name)}<option value={name}></option>{/each}</datalist>

  {#if !s}
    <label class="field">Name<input type="text" bind:value={draft.name} placeholder="Its usual English name" maxlength="80" /></label>
  {/if}
  <div class="years">
    <label class="field">From year<input type="number" min="1" max="1947" bind:value={draft.from} /></label>
    <label class="field">To year<input type="number" min="1" max="1947" bind:value={draft.last} /></label>
  </div>

  <div class="sum" aria-live="polite">
    <p><b>{fmtArea(c.km2)}</b> in {draft.set.size} {draft.set.size === 1 ? "piece" : "pieces"} <button class="link" onclick={onundo} disabled={!canUndo}>Undo</button></p>
    {#if c.added.length}<p class="plus">+ {names(c.added)}</p>{/if}
    {#if c.removed.length}<p class="minus">− {names(c.removed)}</p>{/if}
    {#each c.taken as t (t.state + "-" + t.from)}
      <p class="warn">
        <span class="swatch" style:background={data.states[t.state]!.color}></span>
        {data.states[t.state]!.name} holds {names(t.districts)} in {t.from === t.to ? t.from : `${t.from}–${t.to}`}. It would lose this land.
      </p>
    {/each}
    {#each c.own as o (o.from)}
      <p class="warn">In {o.from === o.to ? o.from : `${o.from}–${o.to}`} the map has another border for this state{o.lost.length ? `; it would lose ${names(o.lost)}` : ""}. Yours would take its place.</p>
    {/each}
  </div>

  <label class="field">Source, with the page<textarea rows="2" maxlength="300" bind:value={draft.source} placeholder="Author, title, year, page"></textarea></label>
  <label class="field">What it says (optional)<textarea rows="2" maxlength="1200" bind:value={draft.why}></textarea></label>

  {#if todo}
    <p class="todo">{todo}</p>
  {:else}
    <a class="send" href={draftIssue(data, draft, c)} target="_blank" rel="noopener">Send on GitHub</a>
    <p class="how">Opens a filled-in form on GitHub, to read and send. If something is wrong there, change it here and open it again. You need a free GitHub account.</p>
  {/if}
</section>

<style>
  .edit {
    padding: 12px 16px 14px;
    overflow-y: auto;
  }
  h2:focus {
    outline: none;
  }
  h2 {
    margin: 0 28px 4px 0;
    font-size: 19px;
    line-height: 1.2;
  }
  p {
    margin: 0 0 6px;
  }
  .how {
    color: var(--muted);
    font-size: 13px;
  }
  .how label {
    display: block;
    margin-top: 4px;
    color: var(--ink);
  }
  .field {
    display: block;
    margin: 8px 0 0;
    font: 600 12px var(--sans);
    color: var(--muted);
  }
  .field input,
  .field textarea {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin-top: 3px;
    padding: 6px 8px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #fffdf8;
    color: var(--ink);
    font: 14px/1.35 var(--serif);
    resize: vertical;
  }
  .years {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .sum {
    margin: 10px 0 0;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--paper-2);
    font-size: 13.5px;
  }
  .sum p:last-child {
    margin-bottom: 0;
  }
  .plus {
    color: #1e5b2a;
  }
  .minus {
    color: #8a2f12;
  }
  .warn .swatch {
    display: inline-block;
    vertical-align: -2px;
    margin-right: 3px;
  }
  .todo {
    margin-top: 10px;
    color: var(--muted);
    font-style: italic;
  }
  .send {
    display: block;
    margin: 12px 0 6px;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--accent);
    color: #fffaf0;
    font-weight: 600;
    text-align: center;
    text-decoration: none;
  }
  .link {
    all: unset;
    float: right;
    cursor: pointer;
    color: var(--accent);
    text-decoration: underline;
  }
  .link:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .link:focus-visible,
  .send:focus-visible,
  .field input:focus-visible,
  .field textarea:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  /* smaller, and an iPhone zooms the page in when a field is tapped */
  @media (pointer: coarse) {
    .field input,
    .field textarea {
      font-size: 16px;
    }
  }
</style>
