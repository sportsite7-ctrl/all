const cache = "poruch-3";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "./",
          "./index.html",
          "./style.css",
          "./app.mjs",
          "./air.mjs",
          "./shared.mjs",
          "./mark.svg",
          "./valley.svg",
          "./sunset.svg",
          "./192.png",
          "./512.png",
          "./app.webmanifest",
        ]),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (
    e.request.url.startsWith(self.registration.scope) &&
    !e.request.url.includes("/api/")
  )
    e.respondWith(
      fetch(e.request)
        .then(async (r) => {
          if (r.ok) await (await caches.open(cache)).put(e.request, r.clone());
          return r;
        })
        .catch(() => caches.match(e.request)),
    );
});
