// The service worker: repeat visits start from the browser's own copy, and after one visit the map works
// offline, for every year (all of them are in one file) and for the relief of the places seen. Vite's
// build (vite.config.ts) fills in the two versions and writes this file to site/sw.js. It answers only
// requests to the site itself.
//   pages              network first, the saved copy when offline
//   assets/            our code and MapLibre: file names change with their content, so a saved copy
//                      is always right (cache first); old ones go when a new build takes over
//   data/              network first, so a new data build shows at once; saved copy when offline
//   basemap/, fonts/   cache first; the cache's name changes when any of these files changes
//   share/             the posters and preview images: the saved copy at once, refreshed behind
const OURS = "mapping-india-"; // other sites at the same address (user.github.io) have caches too
const APP = `${OURS}app-__APP_VERSION__`;
const FILES = `${OURS}files-__FILES_VERSION__`;
const DATA = `${OURS}data`;
const SHARE = `${OURS}share`;
const KEEP = [APP, FILES, DATA, SHARE];
// What the map cannot open without: our code, MapLibre and its worker, the borders, rivers and lakes, the fonts. The
// build writes the list.
const NEEDED = /* __NEEDED__ */ [];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith(OURS) && !KEEP.includes(k)) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

async function cacheFirst(req, name) {
  const hit = await caches.match(req, { cacheName: name });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(name)).put(req, res.clone());
  return res;
}

/** The cache a path of the site belongs to, or null. */
const cacheOf = (path) =>
  path === "" || /^\d+\/$/.test(path) || path.startsWith("assets/") ? APP : path.startsWith("data/") ? DATA : /^(basemap|fonts)\//.test(path) ? FILES : path.startsWith("share/") ? SHARE : null;

// What the map needs, what the page had loaded before this worker took over, and the front page: kept from
// now on. The page's own list is not enough: on a slow line MapLibre's worker is still on its way when the
// page tells us, and what that worker loads itself (rivers, lakes) is never on it. The browser has nearly
// all of it in its own cache already, so this downloads next to nothing.
self.addEventListener("message", (e) => {
  const scope = self.registration.scope;
  if (!Array.isArray(e.data?.keep)) return;
  const urls = new Set([scope, e.source?.url?.split("?")[0], ...NEEDED.map((f) => scope + f), ...e.data.keep].filter((u) => typeof u === "string" && u.startsWith(scope)));
  e.waitUntil(
    Promise.all(
      [...urls].map(async (u) => {
        const name = cacheOf(new URL(u).pathname.slice(new URL(scope).pathname.length));
        if (!name || (await caches.match(u, { cacheName: name }))) return;
        const res = await fetch(u, { cache: "force-cache" }).catch(() => null);
        if (res?.ok) await (await caches.open(name)).put(u, res);
      }),
    ),
  );
});

// Pages are saved without their ?year=…, so one copy serves every link to that page. "no-cache" asks
// the server whether the browser's copy is still right: a page must fit the files it names.
async function networkFirst(req, name, key = req) {
  try {
    const res = await fetch(req, { cache: "no-cache" });
    if (res.ok) (await caches.open(name)).put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await caches.match(key, { cacheName: name });
    if (hit) return hit;
    throw err;
  }
}

/** A page: from the network, or its saved copy, or (offline, never opened) the front page at its year. */
async function page(req, url, scope, path) {
  try {
    return await networkFirst(req, APP, new URL(url.pathname, url.origin).href);
  } catch (err) {
    const decade = path.match(/^(\d+)\/?$/);
    if (!decade || !(await caches.match(scope.href, { cacheName: APP }))) throw err;
    const front = new URL(url.search, scope);
    if (!front.searchParams.has("year")) front.searchParams.set("year", String(Number(decade[1]) || 1));
    return Response.redirect(front.href, 302);
  }
}

async function staleWhileRevalidate(e, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(e.request);
  const fresh = fetch(e.request).then((res) => {
    if (res.ok) cache.put(e.request, res.clone());
    return res;
  });
  if (hit) {
    e.waitUntil(fresh.catch(() => {}));
    return hit;
  }
  return fresh;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const path = url.pathname.slice(scope.pathname.length);
  if (req.mode === "navigate") e.respondWith(page(req, url, scope, path));
  else if (path.startsWith("assets/")) e.respondWith(cacheFirst(req, APP));
  else if (path.startsWith("data/")) e.respondWith(networkFirst(req, DATA));
  else if (/^(basemap|fonts)\//.test(path)) e.respondWith(cacheFirst(req, FILES));
  else if (path.startsWith("share/")) e.respondWith(staleWhileRevalidate(e, SHARE));
});
