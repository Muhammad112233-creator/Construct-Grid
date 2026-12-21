/* CONSTRUCT GRID — service worker: offline application shell
 * Cache-first for app files; network-first for nothing (fully offline app).
 * Bump CACHE_VERSION when shipping updates.
 */
var CACHE_VERSION = 'construct-grid-v1.0.0';
var APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/reset.css',
  './css/variables.css',
  './css/layout.css',
  './css/toolbar.css',
  './css/panels.css',
  './css/workspace.css',
  './css/dialogs.css',
  './css/components.css',
  './css/themes.css',
  './css/responsive.css',
  './js/core/utils.js',
  './js/core/units.js',
  './js/geometry/math.js',
  './js/project/model.js',
  './js/storage/db.js',
  './js/storage/store.js',
  './js/furniture/catalog.js',
  './js/furniture/engine.js',
  './js/regulations/profiles.js',
  './js/constraints/checks.js',
  './js/generation/engine.js',
  './js/cad/render.js',
  './js/cad/engine.js',
  './js/drawing/tools.js',
  './js/architecture/engine.js',
  './js/validation/engine.js',
  './js/export/dxf.js',
  './js/export/engine.js',
  './js/visualization-3d/viz.js',
  './js/ui/ui.js',
  './js/ui/dialogs.js',
  './js/app.js',
  './data/sample-projects/samples.js',
  './libraries/three.min.js',
  './libraries/OrbitControls.js',
  './data/furniture-catalog/catalog.json',
  './data/regulation-profiles/profiles.json',
  './assets/materials/materials.json',
  './assets/3d-models/models.json',
  './assets/symbols/symbols.json',
  './assets/icons/app-icon-192.png',
  './assets/icons/app-icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(function (cache) {
      return cache.addAll(APP_SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); }))
        .catch(function () {
          // Some optional entries may be missing in dev; cache what we can.
          return Promise.all(APP_SHELL.map(function (u) {
            return cache.add(new Request(u, { cache: 'reload' })).catch(function () {});
          }));
        });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE_VERSION; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(event.request).then(function (response) {
        // Cache successful same-origin responses for future offline use.
        if (response && response.status === 200 && response.type === 'basic') {
          var clone = response.clone();
          caches.open(CACHE_VERSION).then(function (cache) { cache.put(event.request, clone); });
        }
        return response;
      }).catch(function () {
        // Offline fallback for navigation requests.
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('', { status: 504, statusText: 'Offline' });
      });
    })
  );
});
