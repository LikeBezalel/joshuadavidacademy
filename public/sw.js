/*
 * Joshua David Academy service worker — privacy-safe by design (PLAN §4.8).
 *
 * Caches ONLY:
 *   - build assets under /_next/static/ (content-hashed, public, identical for everyone)
 *   - /icons/* and the offline page
 * Never caches: pages (HTML/RSC), API responses, media, signed URLs, anything
 * cross-origin. Page navigations always go to the network; if the network is
 * down, the offline page is shown instead. Nothing a signed-in student sees is
 * ever written to the cache, so nothing private is left on a shared device.
 */
const VERSION = "jda-v1";
const OFFLINE = "/offline.html";
const PRECACHE = [OFFLINE, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // video, audio, Stripe, Supabase: untouched

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.open(VERSION).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && res.type === "basic") cache.put(req, res.clone());
        return res;
      }),
    );
  }
  // Everything else goes straight to the network (no respondWith).
});
