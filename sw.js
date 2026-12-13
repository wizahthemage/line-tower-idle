// Service worker: lets the installed app (and the web page) start with no connection.
//
// Strategy is network-first: when online you always get the newest linetd.html, so a game
// update shows up on the next launch with no "clear your cache" step. Every successful
// response is copied into the cache, and when the network is unavailable the cached copy
// is served instead. Saves live in localStorage, which the service worker never touches.
const CACHE = "line-tower-idle-v1";
const SHELL = ["./", "./linetd.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  // drop caches from older service-worker versions
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  // only this site's own GET requests; dev tooling is never cached
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.includes("/tools/")) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then((hit) => hit || (e.request.mode === "navigate" ? caches.match("./linetd.html") : Response.error())))
  );
});
