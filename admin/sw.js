const ADMIN_CACHE = "bt-admin-v35";

function cleanRedirected(res) {
  if (!res || !res.redirected) return Promise.resolve(res);
  return res.clone().blob().then((body) => {
    const h = new Headers(res.headers);
    h.delete("location");
    return new Response(body, { status: res.status, statusText: res.statusText, headers: h });
  });
}
const ADMIN_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "../assets/js/supabase-client.js",
  "../assets/js/admin.js?v=19.2",
  "../assets/img/logo.svg",
  "../assets/img/icon-192.png",
  "../assets/img/icon-512.png"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(ADMIN_CACHE).then((cache) =>
      Promise.all(
        ADMIN_ASSETS.map((u) =>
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
          .filter((k) => k.indexOf("bt-admin-") === 0 && k !== ADMIN_CACHE)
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
  if (reqUrl.pathname.indexOf("/admin/") === -1 && reqUrl.pathname.indexOf("/assets/") === -1) return;

  event.respondWith(
    fetch(reqUrl.href, { cache: "no-store", credentials: "same-origin", redirect: "follow" })
      .then((res) => {
        const okBasic = Boolean(res && res.status === 200 && res.type === "basic");
        return cleanRedirected(res).then((cleanRes) => {
          if (okBasic && cleanRes) {
            const copy = cleanRes.clone();
            caches.open(ADMIN_CACHE).then((c) => c.put(event.request, copy));
          }
          return cleanRes || res;
        });
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
