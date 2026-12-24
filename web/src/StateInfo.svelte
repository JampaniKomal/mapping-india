<script lang="ts">
  // One state's details: what it was, its land in this year with confidence and sources, and the
  // links to Wikipedia, to report a mistake and to edit the state's file on GitHub. The text comes
  // from notes.json, which loads just after the map; until then only the dates show.
  import type { Now } from "./map/index.ts";
  import { overlordAt, type Atlas } from "./map/atlas.ts";
  import type { Notes } from "./map/types.ts";
  import { changeText, editUrl, fmtSpan, fmtYear, issueUrl, splitNote } from "./panels.ts";

  interface Props {
    state: number;
    data: Atlas;
    now: Now;
    notes: Notes | null;
    /** the notes could not be read; this tries again */
    notesFailed: boolean;
    onretry: () => void;
    /** the address of what is on screen, for a report */
    address: () => string;
    onclose: () => void;
    /** jump to a state (overlord or vassal/tributary) */
    onselect: (state: number) => void;
    /** open the border editor on this state */
    onedit: (state: number) => void;
    /** jump to a year the state is on the map */
    ongo: (year: number) => void;
  }
  let { state, data, now, notes, notesFailed, onretry, address, onclose, onselect, onedit, ongo }: Props = $props();

  const s = $derived(data.states[state]!);
  const about = $derived(notes?.states[state]);
  const border = $derived(now.borders.find((b) => b.state === state));
  const text = $derived(border ? notes?.borders[data.borders.indexOf(border)] : undefined);
  const ov = $derived(overlordAt(s, now.year));
  const lord = $derived(ov ? data.byId.get(ov.overlord) : undefined);
  const ovText = $derived(ov ? about?.overlords?.[s.overlords!.indexOf(ov)] : undefined);
  const subjects = $derived(
    now.borders.flatMap((b) => {
      const o = overlordAt(data.states[b.state], now.year);
      return o?.overlord === s.id ? [{ state: b.state, label: b.short_name ?? data.states[b.state]!.short_name, relation: o.relation }] : [];
    }),
  );
  const sources = $derived([...new Set([...(text?.sources ?? []), ...(ovText?.sources ?? [])])].map((key) => ({ key, ...notes?.sources[key] })));
  const note = $derived(splitNote(text?.note ?? ""));
  const change = $derived(text ? changeText(text) : null);
  const capital = $derived(s.capitals.filter((c) => c.from <= now.year && now.year < c.to).map((c) => c.name).join(", "));
</script>

<section class="info" aria-labelledby="info-{s.id}">
  <button class="close" onclick={onclose} aria-label="Close details">×</button>
  <h2 id="info-{s.id}" tabindex="-1"><span class="swatch" style:background={s.color}></span>{s.name}</h2>
  <p class="span">On this map {fmtSpan(s)}</p>
  {#if about?.summary}<p>{about.summary}</p>{/if}

  {#if border}
    <div class="snapshot">
      <p class="when"><b>{border.name ? `${border.name} · ` : ""}{fmtSpan(border, text?.date_precision)}</b></p>
      {#if capital}<p>Capital: {capital}</p>{/if}
      {#if note.said}<p>{note.said}</p>{/if}
      {#if note.read}<p class="muted">{note.read}</p>{/if}
      {#if notesFailed}<p>The notes and sources could not load. <button class="link" onclick={onretry}>Try again</button></p>{/if}
      {#if ov}
        <p class="rel">
          <span class="swatch rel-sw" style:background={lord !== undefined ? data.states[lord]!.color : "#888"}></span>
          {ov.relation === "vassal" ? "Vassal of" : "Tributary to"}
          {#if lord !== undefined}<button class="link" onclick={() => onselect(lord)}>{data.states[lord]!.name}</button>{:else}{ov.overlord}{/if}
          ({fmtSpan(ov)}){#if ovText?.note} · {ovText.note}{/if}
        </p>
      {/if}
      {#if change}<p class="muted">{change}</p>{/if}
      <p class="badges">
        <span class="badge {border.confidence}">{border.confidence} confidence</span>
        {#if text?.status === "draft"}<span class="badge draft">draft border</span>{/if}
      </p>
      {#if text?.method}<p class="muted">The border is {text.method}.</p>{/if}
    </div>
    {#if sources.length}
      <h3>Sources</h3>
      <ul class="sources">
        {#each sources as x (x.key)}
          {@const url = x.url ?? (x.key === "wikipedia" ? about?.wikipedia : null)}
          <li>
            {#if url}<a href={url} target="_blank" rel="noopener">{x.citation ?? x.key}</a>{:else}{x.citation ?? x.key}{/if}
            {#each Object.entries(x.volumes ?? {}) as [n, at] (n)}{" "}<a href={at} target="_blank" rel="noopener">vol. {n}</a>{/each}
          </li>
        {/each}
      </ul>
    {/if}
  {:else}
    <div class="snapshot">
      <p>Not on the map in {fmtYear(now.year)}.</p>
      <button class="link" onclick={() => ongo(s.from)}>Go to {fmtYear(s.from)}</button>
    </div>
  {/if}

  {#if subjects.length}
    <h3>Vassals and tributaries</h3>
    <p class="subjects">
      {#each subjects as sub (sub.state)}
        <button class="chip" onclick={() => onselect(sub.state)}>
          <span class="swatch" style:background={data.states[sub.state]!.color}></span>
          {sub.label} · {sub.relation}
        </button>
      {/each}
    </p>
  {/if}

  <p class="actions">
    {#if about?.wikipedia}<a href={about.wikipedia} target="_blank" rel="noopener">Wikipedia</a>{/if}
    <a href={issueUrl(s, border, now.year, address())} target="_blank" rel="noopener">Report a mistake</a>
    {#if border}<button onclick={() => onedit(state)}>Suggest a border change</button>{/if}
    {#if about}<a href={editUrl(about.file)} target="_blank" rel="noopener">Data file</a>{/if}
  </p>
</section>

<style>
  .info {
    padding: 12px 16px 14px;
    border-bottom: 1px solid var(--line);
    background: color-mix(in srgb, var(--paper-2) 40%, var(--paper));
  }
  h2:focus {
    outline: none;
  }
  .when b {
    font: 600 13.5px var(--sans);
  }
  h2 {
    margin: 0 28px 2px 0;
    font-size: 19px;
    line-height: 1.2;
    display: flex;
    gap: 8px;
    align-items: center;
  }
  p {
    margin: 0 0 8px;
  }
  .span,
  .muted {
    color: var(--muted);
  }
  .snapshot {
    background: var(--paper-2);
    border-radius: 8px;
    padding: 8px 10px;
    margin: 8px 0;
  }
  .snapshot p:last-child {
    margin-bottom: 0;
  }
  .when {
    margin-bottom: 4px;
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .badge {
    font: 600 11px/1.6 var(--sans);
    padding: 0 7px;
    border-radius: 99px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .badge.high {
    background: #d6ead9;
    color: #1e5b2a;
  }
  .badge.medium {
    background: #f3e3bf;
    color: #7a5410;
  }
  .badge.low {
    background: #f4d4c8;
    color: #8a2f12;
  }
  .badge.draft {
    background: #e3dfd8;
    color: #574c40;
  }
  h3 {
    font: 600 12px var(--sans);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    margin: 12px 0 4px;
  }
  .sources {
    margin: 0;
    padding-left: 18px;
  }
  a,
  .link {
    color: var(--accent);
  }
  .link {
    all: unset;
    cursor: pointer;
    color: var(--accent);
    text-decoration: underline;
  }
  .rel-sw {
    display: inline-block;
    vertical-align: -2px;
    margin-right: 4px;
  }
  .subjects {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin: 0 0 4px;
  }
  .chip {
    all: unset;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font: 12px/1.3 var(--sans);
    padding: 3px 8px;
    border: 1px solid var(--line);
    border-radius: 99px;
    background: var(--paper);
  }
  .chip:hover {
    background: var(--paper-2);
  }
  .chip:focus-visible {
    outline: 2px solid var(--accent);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 12px 0 0;
  }
  .actions button {
    all: unset;
    cursor: pointer;
    color: var(--accent);
  }
  .actions button:focus-visible {
    outline: 2px solid var(--accent);
  }
  .actions a,
  .actions button {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 5px 10px;
    text-decoration: none;
    background: var(--paper);
  }
  .actions a:hover,
  .actions button:hover {
    background: var(--paper-2);
  }
  .link:focus-visible {
    outline: 2px solid var(--accent);
  }
  /* room for a finger */
  @media (pointer: coarse) {
    .chip {
      padding: 7px 11px;
    }
    .actions a,
    .actions button {
      padding: 8px 12px;
    }
  }
</style>
