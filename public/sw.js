const cache = "krik-history-2";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "/",
          "/app.js",
          "/icons.js",
          "/style.css",
          "/inter.woff2",
          "/sport.woff2",
          "/ball.svg",
          "/in.svg",
          "/au.svg",
          "/app.webmanifest",
        ]),
      ),
  );
self.onfetch = (e) => {
  if (!new URL(e.request.url).pathname.startsWith("/api/"))
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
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
