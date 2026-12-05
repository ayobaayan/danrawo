// Dánrawò's background script. It lets phones install Dánrawò as an app.
// It never stores the quiz page (it holds the answers): pages always come from the
// server, which checks sign-in. With no connection, a small "you're offline" page shows.
const CACHE = "dw-offline-v1";
const OFFLINE = "/offline";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return; // everything else goes to the network as normal
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
