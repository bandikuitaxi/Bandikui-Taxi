const DRV_CACHE = "bt-driver-v48";

function cleanRedirected(res) {
  if (!res || !res.redirected) return Promise.resolve(res);
  return res.clone().blob().then((body) => {
    const h = new Headers(res.headers);
    h.delete("location");
    return new Response(body, { status: res.status, statusText: res.statusText, headers: h });
  });
}
const DRV_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./driver.js?v=5.9",
  "../assets/js/supabase-client.js?v=12.3",
  "../assets/img/logo.svg",
  "../assets/img/icon-192.png",
  "../assets/img/icon-512.png"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(DRV_CACHE).then((cache) =>
      Promise.all(
        DRV_ASSETS.map((u) =>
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
      Promise.all(
        keys
          .filter((k) => k.indexOf("bt-driver-") === 0 && k !== DRV_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;
  if (reqUrl.pathname.indexOf("/driver/") === -1 && reqUrl.pathname.indexOf("/assets/") === -1) return;

  const isShell =
    event.request.mode === "navigate" ||
    reqUrl.pathname.endsWith("/driver/") ||
    reqUrl.pathname.endsWith(".html") ||
    reqUrl.pathname.endsWith(".js") ||
    reqUrl.pathname.endsWith(".json");

  const netReq = isShell
    ? fetch(reqUrl.href, { cache: "no-cache", credentials: "same-origin", redirect: "follow" })
    : fetch(event.request);

  event.respondWith(
    netReq
      .then((res) => {
        const okBasic = Boolean(res && res.status === 200 && res.type === "basic");
        return cleanRedirected(res).then((cleanRes) => {
          if (okBasic && cleanRes) {
            const copy = cleanRes.clone();
            caches.open(DRV_CACHE).then((c) => c.put(event.request, copy));
          }
          return cleanRes || res;
        });
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
