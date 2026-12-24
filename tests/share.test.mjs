// Step 3.8: the decade pages (scripts/share.mjs). Runs on a small made-up page, so it needs no build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decades, describe, page, span } from "../scripts/share.mjs";

const TEMPLATE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Mapping India</title>
  <meta name="description" content="An open map.">
  <link rel="stylesheet" href="./fonts/fonts.css" >
  <script type="module" crossorigin src="./assets/index-a.js"></script>
</head>
<body>
  <div id="app"></div>
</body>
</html>`;
const HOME = "https://example.github.io/mapping-india/";

test("share: a page for every decade on the map, the first one covering years 1–9", () => {
  assert.deepEqual(decades(1, 649).slice(0, 3), [0, 10, 20]);
  assert.equal(decades(1, 649).at(-1), 640);
  assert.equal(decades(1, 649).length, 65);
  assert.deepEqual(decades(1, 9), [0]);
  assert.equal(span(0, 1), "1–9 CE");
  assert.equal(span(400, 1), "400–409 CE");
});

test("share: the description names the three biggest states and counts the rest", () => {
  const d = describe(400, 1, ["Gupta Empire", "Kidarite Kingdom", "Vakataka Dynasty", "Western Satraps", "Pallava Dynasty"]);
  assert.match(d, /in 400–409 CE: Gupta Empire, Kidarite Kingdom, Vakataka Dynasty and 2 more\./);
  assert.match(d, /approximate/);
  assert.match(describe(10, 1, ["Kushan Empire"]), /: Kushan Empire\./);
  assert.match(describe(10, 1, []), /no state drawn yet/);
});

test("share: a decade page keeps charset first, puts <base> before every link, and carries its own preview", () => {
  const html = page(TEMPLATE, { d: 400, first: 1, description: 'Who held "which" land & more', home: HOME, poster: "m17" });
  const head = html.slice(html.indexOf("<head>"), html.indexOf("</head>"));
  assert.ok(head.indexOf('<meta charset="utf-8">') < head.indexOf("<base"), "charset stays first");
  assert.ok(head.indexOf('<base href="../">') < head.indexOf('href="./fonts'), "base before the first link");
  assert.match(html, /<title>South Asia in 400–409 CE · Mapping India<\/title>/);
  assert.match(html, /<meta name="description" content="Who held &quot;which&quot; land &amp; more">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/example\.github\.io\/mapping-india\/share\/400\.jpg">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/example\.github\.io\/mapping-india\/400\/">/);
  assert.match(html, /<meta name="share-year" content="400">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  // the poster is the map's, shared with other decades that show the same map; the <head> script
  // starts loading it before the stylesheets, unless the link is for another decade or a shared view
  assert.match(html, /posterSrc="share\/m17-"\+\(innerWidth\/innerHeight<0\.8\?"tall":"wide"\)\+"\.webp"/);
  assert.match(html, /Math\.floor\(y\/10\)\*10!==400\)\)return;/);
  assert.ok(head.indexOf("posterSrc") < head.indexOf("stylesheet"), "the poster starts loading before the stylesheets");
  assert.match(html.slice(html.indexOf("<body>")), /if\(window\.posterSrc\)\{.*document\.body\.prepend\(p\)\}/);
});

test("share: the first decade is the site's own page, with the site as its <base> too, and writing a page again replaces the block", () => {
  const once = page(TEMPLATE, { d: 0, first: 1, description: "x", home: HOME, poster: "m0" });
  assert.match(once, /<base href="\.\/">/); // the address bar moves to /1760/, and sw.js must still be found
  assert.match(once, /<title>Mapping India<\/title>/);
  assert.match(once, /<meta property="og:url" content="https:\/\/example\.github\.io\/mapping-india\/">/);
  assert.match(once, /<meta name="share-year" content="1">/);
  const twice = page(once, { d: 0, first: 1, description: "x", home: HOME, poster: "m0" });
  assert.equal(twice, once);
  assert.equal(twice.match(/share: written by/g).length, 2); // one block in <head>, one in <body>
});

test("share: without a homepage the preview image link stays relative and og:url is left out", () => {
  const html = page(TEMPLATE, { d: 10, first: 1, description: "x", home: null, poster: "m1" });
  assert.match(html, /<meta property="og:image" content="share\/10\.jpg">/);
  assert.doesNotMatch(html, /og:url/);
});
