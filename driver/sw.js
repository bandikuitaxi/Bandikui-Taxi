const DRV_CACHE = "bt-driver-v22";
const DRV_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./driver.js",
  "../assets/js/supabase-client.js",
  "../assets/img/logo.svg",
  "../assets/img/icon-192.png",
  "../assets/img/icon-512.png"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(DRV_CACHE).then((cache) => cache.addAll(DRV_ASSETS).catch(() => {}))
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

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(DRV_CACHE).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }))
  );
});
