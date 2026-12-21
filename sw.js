// The game's file cache (a service worker), so a second visit doesn't download the map, models and code again.
// Every file it keeps is stamped with the build it was checked in (index.html's <meta name="tat-build">). While the
// page's build is the same, files come straight from this cache with no network at all; after an update each file is
// asked for again once with its ETag, so the server answers "not modified" (no body) for everything that didn't change.
// Left to the browser: other sites (Firebase), version.json (the updater), streamed radio music, range requests,
// and requests that say no-store. Registered from index.html (not on a local server, unless ?sw=1).
const CACHE = 'tat-files-1', BUILD_KEY = '/__tat_build__';
let build = null;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
  prune();
})()));

// Pruning (review PRF-13 / QA-11): files that left the game (renamed models, old map tiles after a rebuild, deleted
// modules) used to stay for good. Once per new build, in the background, every file that isn't from this build and
// hasn't been used for STALE goes (x-tat-at: when it was last served fresh or revalidated; older copies without it go by
// their Date). Anything still in the game that a player goes back to is simply asked for again.
const STALE = 21 * 86400e3;
let pruning = false;
async function prune() {
  if (pruning) return;
  pruning = true;
  try {
    const cache = await caches.open(CACHE), b = await currentBuild(cache), now = Date.now();
    for (const req of await cache.keys()) {
      if (req.url.endsWith(BUILD_KEY)) continue;
      const r = await cache.match(req); if (!r) continue;
      if (b && r.headers.get('x-tat-build') === b) continue;
      const at = +r.headers.get('x-tat-at') || Date.parse(r.headers.get('date') || '') || 0;
      if (now - at > STALE) await cache.delete(req);
    }
  } catch { /* storage trouble: next build tries again */ }
  pruning = false;
}

async function currentBuild(cache) {
  if (build) return build;
  const r = await cache.match(BUILD_KEY);
  build = r ? await r.text() : '';
  return build;
}
async function setBuild(cache, b) {
  await currentBuild(cache); // (a restarted worker: what's stored, so the same build isn't taken for a new one)
  if (!b || b === build) return;
  const first = build === '';
  build = b;
  await cache.put(BUILD_KEY, new Response(b));
  if (!first) prune(); // (a new build: the files nobody has used for weeks go)
}
// a copy of a response with our build stamp in its headers (bodies can only be read once: callers pass a clone)
async function stamped(res, b) {
  const h = new Headers(res.headers); h.set('x-tat-build', b); h.set('x-tat-at', String(Date.now()));
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: h });
}

// the page itself: always from the network when it can be (that's how a new build is noticed), the cache when offline
async function page(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res.ok) {
      const html = await res.clone().text(), m = html.match(/<meta name="tat-build" content="([^"]*)"/);
      if (m) await setBuild(cache, m[1]);
      await cache.put(req.url.split('#')[0].split('?')[0], await stamped(res.clone(), build || ''));
    }
    return res;
  } catch (e) {
    return (await cache.match(req.url.split('#')[0].split('?')[0])) || Response.error();
  }
}

async function file(req) {
  const cache = await caches.open(CACHE), b = await currentBuild(cache), key = req.url.split('#')[0];
  const hit = await cache.match(key);
  const force = req.cache === 'reload' || req.cache === 'no-cache'; // (the updater warming the new build, manifest reads)
  if (hit && !force && b && hit.headers.get('x-tat-build') === b) return hit;
  const h = new Headers();
  if (hit) { const et = hit.headers.get('etag'), lm = hit.headers.get('last-modified'); if (et) h.set('If-None-Match', et); else if (lm) h.set('If-Modified-Since', lm); }
  try {
    const res = await fetch(key, { headers: h, cache: 'no-store', credentials: 'same-origin' });
    if (res.status === 304 && hit) { const s = await stamped(hit.clone(), b); cache.put(key, s.clone()).catch(() => {}); return s; }
    if (res.ok && res.status === 200) { const s = await stamped(res.clone(), b); cache.put(key, s).catch(() => {}); return res; }
    return res;
  } catch (e) {
    return hit || Response.error(); // offline: whatever we have
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.headers.has('range') || req.cache === 'no-store' || url.pathname.endsWith('/version.json') || url.pathname.includes('/assets/music/') || url.pathname.endsWith('/sw.js')) return;
  if (req.mode === 'navigate') { e.respondWith(page(req)); return; }
  e.respondWith(file(req));
});
