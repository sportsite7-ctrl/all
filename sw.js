const cache = "poruch-4";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "./",
          "./index.html",
          "./style.css?v=9c10440",
          "./app.mjs?v=9c10440",
          "./air.mjs",
          "./shared.mjs",
          "./mark.svg",
          "./valley.svg",
          "./sunset.svg",
          "./192.png",
          "./512.png",
          "./app.webmanifest",
        ].map(path => new Request(path, { cache: "reload" }))),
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
      fetch(e.request, {cache: "no-cache"})
        .then(async (r) => {
          if (r.ok) await (await caches.open(cache)).put(e.request, r.clone());
          return r;
        })
        .catch(async () => {
          const current = await caches.open(cache);
          return current.match(e.request, {ignoreSearch: e.request.mode === "navigate"});
        }),
    );
});
