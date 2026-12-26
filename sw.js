const CACHE_NAME = "bandikuitaxi-v75";

function cleanRedirected(res) {
  if (!res || !res.redirected) return Promise.resolve(res);
  return res.clone().blob().then((body) => {
    const h = new Headers(res.headers);
    h.delete("location");
    return new Response(body, { status: res.status, statusText: res.statusText, headers: h });
  });
}
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./routes-list.json",
  "./assets/css/global.css",
  "./assets/js/data.js",
  "./assets/js/global.js",
  "./assets/js/booking.js",
  "./assets/js/supabase-client.js",
  "./assets/img/logo.svg",
  "./assets/img/hero-taxi.jpg",
  "./assets/img/dest-balaji.jpg",
  "./assets/img/dest-abhaneri.jpg",
  "./assets/img/dest-safari.jpg",
  "./assets/img/dest-jaipur.jpg",
  "./assets/img/dest-khatu.jpg",
  "./assets/img/dest-salasar.jpg",
  "./assets/img/dest-airport.jpg",
  "./assets/img/dest-hospital.jpg",
  "./assets/img/dest-village.jpg",
  "./p/book-taxi.html",
  "./p/track.html",
  "./p/destinations.html",
  "./p/fare-calculator.html",
  "./p/payment-policy.html",
  "./p/disclaimer.html",
  "./p/support.html",
  "./p/join-driver.html"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        CORE_ASSETS.map((u) =>
          fetch(u, { cache: "no-store" })
            .then((r) => (r && r.status === 200 ? cleanRedirected(r).then((cr) => cache.put(u, cr)) : null))
            .catch(() => null)
        )
      )
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  if (reqUrl.pathname.indexOf("/admin") !== -1 || reqUrl.pathname.indexOf("/driver") !== -1) return;

  // Cache-first with background refresh for local images (no artificial error response)
  if (reqUrl.pathname.indexOf("/assets/img/") !== -1) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(event.request, { ignoreSearch: true }).then((cached) => {
          const net = fetch(event.request).then((res) => {
            if (res && res.status === 200) cache.put(event.request, res.clone());
            return res;
          });
          return cached || net;
        })
      )
    );
    return;
  }

  // Network-first with no-cache shell revalidation and 4.5s timeout fallback
  const isShell =
    event.request.mode === "navigate" ||
    reqUrl.pathname.endsWith(".html") ||
    reqUrl.pathname.endsWith(".css") ||
    reqUrl.pathname.endsWith(".js") ||
    reqUrl.pathname.endsWith(".json");

  event.respondWith(
    new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
          if (!settled && cached) {
            settled = true;
            resolve(cached);
          }
        });
      }, 4500);

      const netFetch = isShell
        ? fetch(reqUrl.href, { cache: "no-cache", credentials: "same-origin", redirect: "follow" })
        : fetch(event.request);

      netFetch
        .then((res) => {
          clearTimeout(timer);
          const okBasic = Boolean(res && res.status === 200 && res.type === "basic");
          return cleanRedirected(res).then((cleanRes) => {
            if (okBasic && cleanRes) {
              const copy = cleanRes.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
            }
            if (cleanRes && !cleanRes.ok) {
              return caches.match(event.request, { ignoreSearch: true }).then((cached) => {
                if (!settled) {
                  settled = true;
                  resolve(cached || cleanRes);
                }
              });
            }
            if (!settled) {
              settled = true;
              resolve(cleanRes || res);
            }
          });
        })
        .catch(() => {
          clearTimeout(timer);
          caches.match(event.request, { ignoreSearch: true }).then((cached) => {
            if (!settled) {
              settled = true;
              resolve(cached || new Response("Offline", { status: 503 }));
            }
          });
        });
    })
  );
});
