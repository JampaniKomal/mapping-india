// npm run build:share — run after `npm run build` and `npm run build:web`. For every decade on the
// map it writes:
//   site/share/<d>.jpg        the preview image (1200×630) that a shared link shows on WhatsApp, X, …
//   site/share/<map>-wide.webp  the poster that paints first on a wide screen, before the map has
//                             loaded; one per map, so decades that show the same borders share it
//   site/share/<map>-tall.webp  the same for a phone held upright
//   site/<d>/index.html       the decade's page: the site itself, with its own title, description,
//                             preview image and poster, so a link to /400/?year=405 previews 400 CE
// and gives site/index.html (the years 1–9 and the default page) the same, plus site/sitemap.xml.
// The address bar moves between these pages as the year changes (web/src/App.svelte), so copying it
// shares the right preview. Preview tags need the site's public address: `homepage` in package.json.
// Pictures come from the built site in Chrome (scripts/lib/browser.mjs), with the panels hidden.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./serve.mjs";
import { idle, launchChrome, settle } from "./lib/browser.mjs";
import { isMain } from "./lib/main.mjs";
import { POSTER_MAX } from "./budgets.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(root, "site");
const shareDir = join(site, "share");
const WIDE = { width: 1200, height: 630 };
const TALL = { width: 390, height: 844 };
const START = "<!-- share: written by npm run build:share -->";
const END = "<!-- /share -->";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The decades from the first year on the map to the last: 0 (years 1–9), 10, 20, … */
export function decades(first, last) {
  const out = [];
  for (let d = Math.floor(first / 10) * 10; d <= last; d += 10) out.push(d);
  return out;
}

/** "400–409 CE", or "1–9 CE" for the first decade. */
export const span = (d, first) => `${Math.max(d, first)}–${d + 9} CE`;

/** The description a shared link shows: the biggest states of that decade's first year. */
export function describe(d, first, names) {
  const top = names.slice(0, 3);
  const more = names.length - top.length;
  const list = top.length ? `${top.join(", ")}${more > 0 ? ` and ${more} more` : ""}` : "no state drawn yet";
  return `Who held which land in South Asia in ${span(d, first)}: ${list}. Borders are approximate and drawn from cited sources.`;
}

/** The decade's page: the built index.html with a <base> (the address bar moves between the pages, and
 * files are always looked for from the site's own folder), its own
 * title and preview tags, and its poster. A small script in <head>, before the stylesheets so nothing
 * holds it up, picks the wide or tall poster and starts loading it, unless the link asks for another
 * decade or a view of its own (the poster would show the wrong map). The <body> script then puts it
 * on screen. Running this again replaces what it wrote before. */
export function page(template, { d, first, description, home, poster }) {
  const re = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let html = template.replace(new RegExp(`\\s*${re(START)}[\\s\\S]*?${re(END)}`, "g"), "");
  const title = d ? `South Asia in ${span(d, first)} · Mapping India` : "Mapping India";
  const abs = (p) => (home ? new URL(p, home).href : p);
  const head = [
    START,
    `<base href="${d ? "../" : "./"}">`,
    `<meta name="share-pages" content="decades">`,
    `<meta name="share-year" content="${Math.max(d, first)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Mapping India">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:image" content="${esc(abs(`share/${d}.jpg`))}">`,
    `<meta property="og:image:width" content="${WIDE.width}">`,
    `<meta property="og:image:height" content="${WIDE.height}">`,
    `<meta property="og:image:alt" content="${esc(`Map of South Asia in ${span(d, first)}`)}">`,
    home ? `<meta property="og:url" content="${esc(abs(d ? `${d}/` : "./"))}">` : "",
    `<meta name="twitter:card" content="summary_large_image">`,
    // the tall poster where the site starts with its tall view (web/src/map/index.ts, startBounds)
    `<script>(function(){var q=new URLSearchParams(location.search),y=+q.get("year");if(q.get("view")||(y&&Math.floor(y/10)*10!==${d}))return;` +
      `var l=document.createElement("link");l.rel="preload";l.as="image";l.fetchPriority="high";` +
      `l.href=window.posterSrc="share/${poster}-"+(innerWidth/innerHeight<0.8?"tall":"wide")+".webp";document.head.appendChild(l)})()</script>`,
    END,
  ].filter(Boolean);
  const body = [
    START,
    `<script>if(window.posterSrc){var p=document.createElement("div");p.className="poster";p.ariaHidden="true";p.innerHTML='<img alt="" src="'+posterSrc+'">';document.body.prepend(p)}</script>`,
    END,
  ];
  // the <base> must come before every relative link, and <meta charset> must stay first: the block
  // goes just before <title>, after the charset and viewport tags, which hold no links
  html = html.replace(/<title>/, `${head.join("\n  ")}\n  <title>`);
  html = html.replace(/<body>/, `<body>\n  ${body.join("\n  ")}`);
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`);
  return html;
}

/** One picture of the map, panels hidden; optionally with the preview card's text on top. */
export async function picture(p, card) {
  if (card) {
    await p.evaluate(({ year, line }) => {
      const el = document.createElement("div");
      el.id = "share-card";
      el.innerHTML = `<div class="t">Mapping India</div><div class="y">${year}</div><div class="l">${line}</div>`;
      document.body.append(el);
    }, card);
    await p.evaluate(() => document.fonts.ready);
  }
  const png = await p.screenshot(card ? { type: "jpeg", quality: 78 } : {});
  if (card) await p.evaluate(() => document.getElementById("share-card").remove());
  return png;
}

/** PNG bytes to WebP, in the browser (no image library needed). */
export async function webp(p, png, quality) {
  const b64 = await p.evaluate(
    async ({ s, quality }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${s}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      c.getContext("2d").drawImage(img, 0, 0);
      const bytes = new Uint8Array(await (await c.convertToBlob({ type: "image/webp", quality })).arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    },
    { s: png.toString("base64"), quality },
  );
  return Buffer.from(b64, "base64");
}

// WebP quality of the posters. With the bold relief (21 Dec 2026) the biggest was 109 KB at 0.7, which
// broke the 250 KB app budget; at 0.55 it was 94 KB. With the whole timeline (22 Dec) the fullest map was 105 KB, so
// 0.42 now. A poster shows only until the map has drawn, so the fullest maps go lower still, down to POSTER_MAX.
const POSTER_QUALITY = 0.42;
async function squeeze(p, png) {
  for (let quality = POSTER_QUALITY; ; quality -= 0.06) {
    const file = await webp(p, png, quality);
    if (file.length <= POSTER_MAX || quality < 0.2) return file;
  }
}

// The panels away, and no fades: a picture can be taken as soon as the map is idle.
const HIDE = `#app > :not(.map), .poster, .maplibregl-control-container { display: none !important; }
.lbl { transition: none !important; }
#share-card { position: fixed; left: 28px; bottom: 28px; padding: 18px 26px 20px; border-radius: 14px;
  background: rgba(248, 243, 232, 0.94); box-shadow: 0 6px 24px rgba(42, 32, 23, 0.2); color: #2b2118; }
#share-card .t { font: 600 22px/1.1 var(--serif); }
#share-card .y { font: 600 64px/1.05 var(--serif); margin-top: 6px; }
#share-card .l { font: 15px/1.3 var(--sans); color: #6f6150; margin-top: 6px; }`;

export async function open(browser, base, viewport, year, view) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: "block" });
  const p = await ctx.newPage();
  await p.goto(`${base}/?year=${year}${view ? `&view=${view}` : ""}`);
  await p.addStyleTag({ content: HIDE });
  await settle(p);
  return p;
}

export async function setYear(p, year) {
  await p.evaluate((y) => window.atlas.setYear(y, false), year);
  await idle(p);
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))); // the labels
}

if (isMain(import.meta.url)) {
  const atlasFile = join(site, "data", "atlas", "borders.json");
  if (!existsSync(join(site, "index.html")) || !existsSync(atlasFile)) {
    console.error("Build first: `npm run build` and `npm run build:web`.");
    process.exit(1);
  }
  const { borders } = JSON.parse(readFileSync(atlasFile, "utf8"));
  if (!borders.length) {
    console.log("No borders yet: no share pages to write.");
    process.exit(0);
  }
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const home = pkg.homepage ? new URL(pkg.homepage).href : null;
  if (!home) console.warn("warning: no `homepage` in package.json, so preview images use relative links, which most apps ignore");
  const first = Math.min(...borders.map((b) => b.from));
  const last = Math.max(...borders.map((b) => b.to)) - 1;
  const list = decades(first, last);
  const template = readFileSync(join(site, "index.html"), "utf8");

  rmSync(shareDir, { recursive: true, force: true });
  for (const f of readdirSync(site)) if (/^\d+$/.test(f)) rmSync(join(site, f), { recursive: true, force: true });
  mkdirSync(shareDir, { recursive: true });

  const t0 = performance.now();
  const server = await startServer(site, 0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await launchChrome();
  let bytes = 0, done = 0;
  const posters = new Set();
  // Several pairs of pages (wide and tall) share the work: each takes the next decade that is waiting.
  const lanes = Math.min(3, Math.ceil(availableParallelism() / 4) + 1);
  const queue = [...list];
  const lane = async () => {
    const [wide, tall] = await Promise.all([open(browser, base, WIDE, first), open(browser, base, TALL, first)]);
    for (let d = queue.shift(); d !== undefined; d = queue.shift()) {
      const year = Math.max(d, first);
      await setYear(wide, year);
      const { names, poster } = await wide.evaluate(() => {
        const { now, data, debug } = window.atlas;
        return { names: now().borders.map((b) => b.name || data.states[b.state].name), poster: `m${debug().stage}` };
      });
      const description = describe(d, first, names);
      const files = { [`${d}.jpg`]: await picture(wide, { year: `${year} CE`, line: "Who held which land in South Asia" }) };
      if (!posters.has(poster)) {
        posters.add(poster);
        await setYear(tall, year);
        files[`${poster}-wide.webp`] = await squeeze(wide, await picture(wide));
        files[`${poster}-tall.webp`] = await squeeze(tall, await picture(tall));
      }
      for (const [name, buf] of Object.entries(files)) {
        writeFileSync(join(shareDir, name), buf);
        bytes += buf.length;
      }
      const html = page(template, { d, first, description, home, poster });
      if (d) {
        mkdirSync(join(site, String(d)), { recursive: true });
        writeFileSync(join(site, String(d), "index.html"), html);
      } else writeFileSync(join(site, "index.html"), html);
      if (process.stdout.isTTY) process.stdout.write(`\r${++done}/${list.length} decades`);
    }
  };
  try {
    await Promise.all(Array.from({ length: lanes }, lane));
  } finally {
    await browser.close();
    server.close();
  }
  if (process.stdout.isTTY) process.stdout.write("\r\x1b[K");
  if (home) {
    const urls = list.map((d) => `  <url><loc>${esc(new URL(d ? `${d}/` : "./", home).href)}</loc></url>`);
    writeFileSync(join(site, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
  }
  const secs = ((performance.now() - t0) / 1000).toFixed(0);
  console.log(`Wrote ${list.length} decade pages with their previews, and ${posters.size} posters (${(bytes / 1024 / 1024).toFixed(1)} MB in site/share/), in ${secs} s`);
}
