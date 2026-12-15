// 静的ファイルを変更したリリースでは VERSION も更新する。
"use strict";
const VERSION = "1.0.1-2";
const PREFIX = "gourmet-map-shell:" + self.registration.scope + ":";
const CACHE = PREFIX + VERSION;
const FILES = [
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "js/api.js",
  "js/app.js",
  "js/boot.js",
  "js/config.js",
  "js/demo.js",
  "js/discovery.js",
  "js/insights.js",
  "js/map.js",
  "js/pwa.js",
  "js/search.js",
  "js/storage.js",
  "js/ui.js",
  "assets/vendor/@fortawesome/fontawesome-free@6.7.2/css/all.min.css",
  "assets/vendor/@fortawesome/fontawesome-free@6.7.2/webfonts/fa-brands-400.woff2",
  "assets/vendor/@fortawesome/fontawesome-free@6.7.2/webfonts/fa-regular-400.woff2",
  "assets/vendor/@fortawesome/fontawesome-free@6.7.2/webfonts/fa-solid-900.woff2",
  "assets/vendor/bootstrap@5.3.3/dist/css/bootstrap.min.css",
  "assets/vendor/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js",
  "assets/vendor/chart.js@4.5.1/chart.umd.min.js",
  "assets/vendor/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js",
  "assets/vendor/leaflet.markercluster@1.5.3/dist/MarkerCluster.css",
  "assets/vendor/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css",
  "assets/vendor/leaflet@1.9.4/dist/leaflet.css",
  "assets/vendor/leaflet@1.9.4/dist/leaflet.js",
  "assets/images/apple-touch-icon.png",
  "assets/images/demo-cafe.png",
  "assets/images/demo-curry.png",
  "assets/images/demo-grill.png",
  "assets/images/demo-map.svg",
  "assets/images/demo-meal.png",
  "assets/images/district.png",
  "assets/images/favicon-192.png",
  "assets/images/favicon-32.png",
  "assets/images/favicon-512.png",
  "assets/images/guide-card.png",
  "assets/images/guide-left.png",
  "assets/images/guide-map.png",
  "assets/images/guide-right.png",
  "assets/images/guide-search.png",
  "assets/images/no-image-shop.png"
];
const allowed = new Set(FILES.map((path) => new URL(path, self.registration.scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll([...allowed].map((url) => new Request(url, { cache: "reload" })))));
});

self.addEventListener("message", (event) => {
  if (event.data === "ACTIVATE") event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  // ハッシュはアプリ内の画面名。クエリは許可リスト照合から除外しない。
  const target = new URL(request.url);
  target.hash = "";
  const url = target.href === self.registration.scope
    ? new URL("index.html", self.registration.scope).href : target.href;
  if (!allowed.has(url)) return;
  event.respondWith(caches.open(CACHE).then(async (cache) =>
    (await cache.match(url)) || fetch(request)));
});
