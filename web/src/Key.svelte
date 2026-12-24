<script lang="ts">
  // What the signs on the map mean: in the panel, and at the top of About.
</script>

<ul class="key">
  <li><span class="sign"><i class="dot"></i></span> a capital in that year</li>
  <li><span class="sign strip"></span> a vassal: it keeps its land and wears a strip of its overlord's colour</li>
  <li><span class="sign strip dashed"></span> it only paid tribute: the strip is dashed</li>
  <li><span class="sign pale"><i></i><i></i><i></i></span> strong colour: well documented; pale: less certain</li>
  <li><span class="sign empty"></span> no colour: no state is known there, its limits were never set, or it lies outside this map</li>
</ul>

<style>
  .key {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 5px;
    font: 12.5px/1.35 var(--sans);
  }
  li {
    display: grid;
    grid-template-columns: 30px 1fr;
    gap: 9px;
    align-items: center;
  }
  .sign {
    box-sizing: border-box;
    width: 30px;
    height: 16px;
    border-radius: 3px;
    display: grid;
    place-items: center;
    forced-color-adjust: none;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #1d1712;
    border: 1.5px solid #fffaf0;
    box-shadow: 0 0 2px #1d1712;
  }
  .strip {
    background: #d9c49a;
    border: 3px solid #4f8a5b;
  }
  .dashed {
    border-style: dashed;
  }
  .pale {
    grid-auto-flow: column;
    overflow: hidden;
    border: 1px solid #a08c68;
  }
  .pale i {
    width: 10px;
    height: 16px;
    background: #b0532f;
  }
  .pale i:nth-child(2) {
    opacity: 0.7;
  }
  .pale i:nth-child(3) {
    opacity: 0.4;
  }
  .empty {
    background: #efe8d8;
    border: 1px solid #a08c68;
  }
</style>
