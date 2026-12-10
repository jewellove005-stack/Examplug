
"use strict";

// ==========================================
// EXAMPLUG SERVICE WORKER
// ==========================================

const CACHE_VERSION = "examplug-v2.0.0";

const APP_CACHE = `${CACHE_VERSION}-app`;
const STATIC_CACHE = `${CACHE_VERSION}-static`;

// ==========================================
// FILES TO CACHE DURING INSTALLATION
// ==========================================

const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./offline.html",

  // JavaScript
  "./js/app.js",
  "./js/announcements.js",
  "./js/auth.js",
  "./js/calculator.js",
  "./js/cbt.js",
  "./js/config.js",

  // CSS
  "./CSS/style.css",
  "./CSS/CBT.css",
  "./CSS/calculator.css",
  "./CSS/auth.css",
  "./CSS/responsive.css",

  // Icons
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

// ==========================================
// INSTALL
// ==========================================

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

// ==========================================
// ACTIVATE
// ==========================================

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) =>
              key.startsWith("examplug-") &&
              key !== APP_CACHE &&
              key !== STATIC_CACHE
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// ==========================================
// FETCH
// ==========================================

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Only handle GET requests from this origin.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // Do not cache Supabase API or authentication requests.
  if (
    url.pathname.includes("/rest/v1/") ||
    url.pathname.includes("/auth/v1/") ||
    url.pathname.includes("/storage/v1/") ||
    url.pathname.includes("/functions/v1/")
  ) {
    return;
  }

  // HTML navigation: network first, cached fallback.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(APP_CACHE);
            await cache.put(request, response.clone());
          }

          return response;
        })
        .catch(async () => {
          const cache = await caches.open(APP_CACHE);

          const cachedPage = await cache.match(request);

          if (cachedPage) {
            return cachedPage;
          }

          const indexURL = new URL(
            "./index.html",
            self.registration.scope
          );

          const cachedIndex = await cache.match(indexURL);

          if (cachedIndex) {
            return cachedIndex;
          }

          const offlineURL = new URL(
            "./offline.html",
            self.registration.scope
          );

          const offlinePage = await cache.match(offlineURL);

          if (offlinePage) {
            return offlinePage;
          }

          return new Response(
            "ExamPlug is offline. Please reconnect to the internet.",
            {
              status: 503,
              headers: {
                "Content-Type": "text/plain; charset=utf-8"
              }
            }
          );
        })
    );

    return;
  }

  // Static assets: cache first, network fallback.
  const isStaticAsset =
    /\.(?:css|js|png|jpg|jpeg|webp|svg|woff2?|ico)$/i
      .test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then(async (cached) => {
        if (cached) {
          return cached;
        }

        const response = await fetch(request);

        if (response.ok) {
          const cache = await caches.open(STATIC_CACHE);
          await cache.put(request, response.clone());
        }

        return response;
      })
    );
  }
});
