<script lang="ts">
  // The About dialog. The wording is docs/research/POLICY.md part C.2; change it there first.
  import { REPO } from "./panels.ts";

  let { open = $bindable() }: { open: boolean } = $props();
  let dialog = $state<HTMLDialogElement>();

  $effect(() => {
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });
</script>

<dialog
  class="about"
  bind:this={dialog}
  aria-labelledby="about-title"
  onclose={() => (open = false)}
  onclick={(e) => e.target === dialog && dialog?.close()}
>
  <form method="dialog"><button class="close" aria-label="Close">×</button></form>
  <h2 id="about-title">About Mapping India</h2>
  <p>
    Mapping India shows, year by year from 1 CE to 1947, which states held which land in the Indian subcontinent.
    "India" here is the historical name of the whole subcontinent, not the present-day Republic of India. The map covers
    the lands that are today India, Pakistan, Bangladesh, Nepal, Bhutan and Sri Lanka, with parts of Afghanistan and
    Myanmar when states based in the subcontinent reached them.
  </p>
  <h3>Borders are approximate</h3>
  <p>
    Before modern surveys, most frontiers were zones, not lines, and much of what we know comes from inscriptions, coins
    and chronicles. Every shape is a reconstruction. Stronger colours are better documented; paler areas are uncertain or
    disputed among historians. Empty land means no state is known to have held it, or that the frontier was not defined at
    the time.
  </p>
  <h3>Historical only. No present-day claim</h3>
  <p>
    The map shows no present-day borders and is not an official map of any country. It says nothing about the legal status
    of any territory today and supports no present-day claim by any state or group. For official boundaries, consult the
    relevant government survey authority.
  </p>
  <h3>Neutral by design</h3>
  <p>
    States are named as scholars commonly name them, and notes describe events without praise or blame. The project takes
    no political side and is not affiliated with any government, party or organisation.
  </p>
  <h3>Sources and corrections</h3>
  <p>
    Every border cites its sources, listed with the border. If a border, name or date looks wrong, select the state and
    use "Report a mistake", or open an issue or pull request on
    <a href="https://github.com/{REPO}" target="_blank" rel="noopener">GitHub</a> with a source. Corrections are judged
    on sources, as set out in our
    <a href="https://github.com/{REPO}/blob/main/CONTENT_POLICY.md" target="_blank" rel="noopener">content policy</a>.
  </p>
  <p>
    For anything else, such as wording that seems offensive or a code-of-conduct concern, use the "Report a concern"
    form in GitHub issues. Issues are public, so leave out private details; copyright claims go through
    <a href="https://github.com/contact/dmca" target="_blank" rel="noopener">GitHub's DMCA form</a>, and anything that
    must stay private can be reported to GitHub from the "..." menu on the content. All of these use GitHub; the
    project has no email address.
  </p>
  <h3>Why it ends in 1947</h3>
  <p>
    The map ends with the subcontinent as it stood on the eve of independence and partition in August 1947. Later borders
    are present-day political questions that this project does not draw.
  </p>
  <h3>How it is built</h3>
  <p>
    Mapping India is led by Jampani Komal, who decides what the map shows and reviews every change. AI coding and
    research assistants help write the code and find sources under that direction. AI is never a source: every border,
    name and date cites a published work, and AI-generated text never counts as evidence.
  </p>
  <h3>Licences and credits</h3>
  <p>
    Map data: © Mapping India contributors, CC BY 4.0. Code: MIT. Relief, rivers, lakes and coastline: Natural Earth
    (public domain); the rivers follow their present-day courses, and some have moved since. Fonts: Fraunces and Inter
    (SIL Open Font License). Map library: MapLibre GL JS (BSD-3-Clause). The data is provided as is, without warranty
    of any kind.
  </p>
</dialog>

<style>
  .about {
    width: min(560px, calc(100vw - 32px));
    max-height: calc(100dvh - 48px);
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    background: var(--paper);
    color: var(--ink);
    padding: 20px 24px 18px;
    box-sizing: border-box;
  }
  .about::backdrop {
    background: rgba(42, 32, 23, 0.35);
  }
  h2 {
    margin: 0 0 10px;
    font-size: 22px;
    line-height: 1.2;
  }
  h3 {
    margin: 16px 0 4px;
    font: 600 12px var(--sans);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  p {
    margin: 0 0 8px;
  }
  a {
    color: var(--accent);
  }
  form {
    float: right;
    margin: -8px -12px 0 0;
  }
  .close {
    all: unset;
    cursor: pointer;
    color: var(--muted);
    font-size: 24px;
    line-height: 1;
    padding: 4px 8px;
  }
  .close:focus-visible {
    outline: 2px solid var(--accent);
  }
</style>
