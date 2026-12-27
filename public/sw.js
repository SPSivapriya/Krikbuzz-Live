const cache = "krik-intro22-v2";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "/",
          "/intro.css",
          "/intro.js",
          "/app.js",
          "/config.js",
          "/404.html",
          "/mini-scores.js",
          "/mini-scores.css",
          "/matchday.js",
          "/matchday.css",
          "/fans.js",
          "/fans.css",
          "/polish.css",
          "/polish.js",
          "/history.html",
          "/history.js",
          "/replay.js",
          "/replay.css",
          "/profiles.html",
          "/profiles.js",
          "/profiles.css",
          "/profile-stats.js",
          "/rosters.js",
          "/experience.css",
          "/match-experience.js",
          "/theme.js",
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
  const url = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    e.request.headers.has("Authorization")
  )
    return;
  e.respondWith(
    fetch(e.request).catch(async () => {
      const stored = await caches.open(cache);
      const path = url.pathname === "/index.html" ? "/" : url.pathname;
      return (
        (await stored.match(path)) ||
        new Response("Offline. Reconnect to load this page.", {
          status: 503,
          headers: { "Content-Type": "text/plain" },
        })
      );
    }),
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
