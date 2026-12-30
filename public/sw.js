const cacheName = "tablet-shell-v6";
const shell = [
  "/",
  "/manifest.webmanifest",
  "/css/base.css",
  "/css/controls.css",
  "/css/panel.css",
  "/css/responsive.css",
  "/css/editor.css",
  "/img/hero.svg",
  "/img/chevron.svg",
  "/icons/180.png",
  "/icons/192.png",
  "/icons/512.png",
  "/js/main.js",
  "/js/session.js",
  "/js/store.js",
  "/js/ui/format.js",
  "/js/ui/html.js",
  "/js/views/common.js",
  "/js/views/history.js",
  "/js/views/index.js",
  "/js/views/overview.js",
  "/js/views/plans.js",
  "/js/views/stock.js",
  "/js/views/users.js",
  "/js/views/drugs.js",
  "/js/editor/picker.js",
  "/js/editor/actions.js",
  "/js/editor/dialog.js",
  "/js/editor/forms.js",
  "/js/editor/submit.js",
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
