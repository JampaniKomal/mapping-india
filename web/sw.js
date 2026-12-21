// The service worker (PLAN 3.7): repeat visits start from the browser's own copy, and the map works
// offline for every year and place the reader has seen. Vite's build (vite.config.ts) fills in the
// two versions and writes this file to site/sw.js. It answers only requests to the site itself.
//   pages              network first, the saved copy when offline
//   assets/            our code and MapLibre: file names change with their content, so a saved copy
//                      is always right (cache first); old ones go when a new build takes over
//   data/              network first, so a new data build shows at once; saved copy when offline
//   basemap/, fonts/   cache first; the cache's name changes when any of these files changes
//   share/             the posters and preview images: the saved copy at once, refreshed behind
const APP = "app-__APP_VERSION__";
const FILES = "files-__FILES_VERSION__";
const DATA = "data";
const SHARE = "share";
const KEEP = [APP, FILES, DATA, SHARE];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (!KEEP.includes(k)) await caches.delete(k);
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

// Pages are saved without their ?year=…, so one copy serves every link to that page.
async function networkFirst(req, name, key = req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(name)).put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await caches.match(key, { cacheName: name });
    if (hit) return hit;
    throw err;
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
  if (req.mode === "navigate") {
    const key = new URL(url.pathname, url.origin).href;
    e.respondWith(networkFirst(req, APP, key));
  } else if (path.startsWith("assets/")) e.respondWith(cacheFirst(req, APP));
  else if (path.startsWith("data/")) e.respondWith(networkFirst(req, DATA));
  else if (/^(basemap|fonts)\//.test(path)) e.respondWith(cacheFirst(req, FILES));
  else if (path.startsWith("share/")) e.respondWith(staleWhileRevalidate(e, SHARE));
});
