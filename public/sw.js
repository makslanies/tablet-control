const cacheName = "tablet-shell-v1";
const shell = [
  "/",
  "/style.css",
  "/app.js",
  "/manifest.webmanifest",
  "/180.png",
  "/192.png",
  "/512.png",
];
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.addAll(shell))
      .then(() => self.skipWaiting()),
  );
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("tablet-shell-") && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
self.onfetch = (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method === "GET" &&
    u.origin === location.origin &&
    shell.includes(u.pathname)
  )
    e.respondWith(fetch(e.request).catch(() => caches.match(u.pathname)));
};
