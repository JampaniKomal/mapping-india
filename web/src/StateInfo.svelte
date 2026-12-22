<script lang="ts">
  // One state's details: what it was, its shape in this year with confidence and sources, and the
  // links to Wikipedia, to report a mistake and to edit the border's file on GitHub.
  import type { AtlasData, Now } from "./map/index.ts";
  import { overlordAt } from "./map/era.ts";
  import { changeText, editUrl, fmtSpan, fmtYear, issueUrl } from "./panels.ts";

  interface Props {
    id: string;
    data: AtlasData;
    now: Now;
    onclose: () => void;
    /** jump to a state (overlord or vassal/tributary) */
    onselect: (id: string) => void;
    /** jump to a year the state is on the map */
    ongo: (year: number) => void;
  }
  let { id, data, now, onclose, onselect, ongo }: Props = $props();

  const p = $derived(data.polities.get(id));
  const shape = $derived(now.shapes.find((s) => s.polity === id));
  const t = $derived(shape?.territory);
  const ov = $derived(overlordAt(p, now.year));
  const ovp = $derived(ov ? data.polities.get(ov.overlord) : undefined);
  const subjects = $derived(
    now.shapes.flatMap((s) => {
      const sp = data.polities.get(s.polity);
      const so = overlordAt(sp, now.year);
      return sp && so?.overlord === id ? [{ polity: sp, relation: so.relation }] : [];
    }),
  );
  const sources = $derived(
    [...new Set([...(t?.sources ?? []), ...(ov?.sources ?? [])])].map((k) => ({ key: k, ...data.sources[k] })),
  );
  const change = $derived(t ? changeText(t) : null);
</script>

{#if p}
  <section class="info" aria-labelledby="info-{id}">
    <button class="close" onclick={onclose} aria-label="Close details">×</button>
    <h2 id="info-{id}"><span class="swatch" style:background={p.color}></span>{p.name}</h2>
    {#if p.from != null && p.to != null}
      <p class="span">On this map {fmtYear(p.from)} – {fmtYear(p.to - 1)}</p>
    {/if}
    {#if p.summary}<p>{p.summary}</p>{/if}

    {#if t}
      <div class="snapshot">
        <p class="when"><b>{t.name ? `${t.name} · ` : ""}{fmtSpan(t)}</b></p>
        {#if t.note}<p>{t.note}</p>{/if}
        {#if ov}
          <p class="rel">
            <span class="swatch rel-sw" style:background={ovp?.color ?? "#888"}></span>
            {ov.relation === "vassal" ? "Vassal of" : "Tributary to"}
            {#if ovp}<button class="link" onclick={() => onselect(ovp.id)}>{ovp.name}</button>{:else}{ov.overlord}{/if}
            ({fmtSpan(ov)}){#if ov.note} · {ov.note}{/if}
          </p>
        {/if}
        {#if change}<p class="muted">{change}</p>{/if}
        <p class="badges">
          <span class="badge {t.confidence}">{t.confidence} confidence</span>
          {#if t.status === "draft"}<span class="badge draft">draft border</span>{/if}
        </p>
        {#if t.method}<p class="muted">How it was drawn: {t.method}.</p>{/if}
      </div>
      {#if sources.length}
        <h3>Sources</h3>
        <ul class="sources">
          {#each sources as s (s.key)}
            <li>
              {#if s.url}<a href={s.url} target="_blank" rel="noopener">{s.citation ?? s.key}</a>{:else}{s.citation ?? s.key}{/if}
            </li>
          {/each}
        </ul>
      {/if}
    {:else}
      <div class="snapshot">
        <p>Not on the map in {fmtYear(now.year)}.</p>
        {#if p.from != null}<button class="link" onclick={() => ongo(p.from!)}>Go to {fmtYear(p.from)}</button>{/if}
      </div>
    {/if}

    {#if subjects.length}
      <h3>Vassals and tributaries</h3>
      <p class="subjects">
        {#each subjects as sub (sub.polity.id)}
          <button class="chip" onclick={() => onselect(sub.polity.id)}>
            <span class="swatch" style:background={sub.polity.color}></span>
            {sub.polity.short_name} · {sub.relation}
          </button>
        {/each}
      </p>
    {/if}

    <p class="actions">
      {#if p.wikipedia}<a href={p.wikipedia} target="_blank" rel="noopener">Wikipedia</a>{/if}
      <a href={issueUrl(p, t, now.year, location.href)} target="_blank" rel="noopener">Report a mistake</a>
      <a href={editUrl(p, now.era)} target="_blank" rel="noopener">Edit this border</a>
    </p>
  </section>
{/if}

<style>
  .info {
    padding: 12px 16px 14px;
    border-bottom: 1px solid var(--line);
    background: color-mix(in srgb, var(--paper-2) 40%, var(--paper));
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
  .actions a {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 5px 10px;
    text-decoration: none;
    background: var(--paper);
  }
  .actions a:hover {
    background: var(--paper-2);
  }
  .close {
    all: unset;
    float: right;
    cursor: pointer;
    color: var(--muted);
    font-size: 22px;
    line-height: 1;
    padding: 0 4px;
    margin: -2px -6px 0 0;
  }
  .close:focus-visible,
  .link:focus-visible {
    outline: 2px solid var(--accent);
  }
</style>
