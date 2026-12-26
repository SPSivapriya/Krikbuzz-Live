const cache = "krik-phase10-v1";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "/",
          "/app.js",
          "/analytics.js",
          "/analytics-view.js",
          "/analytics.css",
          "/metrics.css",
          "/clubs.js",
          "/cards.css",
          ...["gb-eng", "za", "pk", "nz", "lk", "bd", "af", "wi"].map(
            (k) => "/" + k + ".svg",
          ),
          "/icons.js",
          "/style.css",
          "/inter.woff2",
          "/sport.woff2",
          "/ball.svg",
          "/in.svg",
          "/au.svg",
          "/app.webmanifest",
          "/icon192.png",
          "/icon512.png",
        ]),
      ),
  );
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("krik-") && k !== cache)
            .map((k) => caches.delete(k)),
        ),
      ),
  );
self.onfetch = (e) => {
  if (!new URL(e.request.url).pathname.startsWith("/api/"))
    e.respondWith(
      fetch(e.request).catch(() =>
        caches.match(e.request, { ignoreSearch: true }),
      ),
    );
};
self.onpush = (e) =>
  e.waitUntil(
    self.registration.showNotification("Wicket! • Krikbuzz Live", {
      body: e.data.text(),
      icon: "/ball.svg",
    }),
  );
self.onnotificationclick = (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow("/"));
};
