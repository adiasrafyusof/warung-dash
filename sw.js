'use strict';

var CACHE = 'warung-dash-kids-v4';
var ASSETS = [
  './',
  'game.js',
  'manifest.json',
  'icon-180.png',
  'icon-192.png',
  'icon-512.png'
];

function cleanResponse(res) {
  if (!res || !res.redirected) {
    return Promise.resolve(res);
  }
  return res.blob().then(function(b) {
    return new Response(b, {
      status: res.status,
      statusText: res.statusText,
      headers: res.headers
    });
  });
}

self.addEventListener('install', function(e) {
  e.waitUntil(
    caches.open(CACHE).then(function(cache) {
      var tasks = ASSETS.map(function(url) {
        return fetch(url, { cache: 'reload' }).then(function(res) {
          if (!res || !res.ok) return null;
          return cleanResponse(res).then(function(clean) {
            return cache.put(url, clean);
          });
        }).catch(function() { return null; });
      });
      return Promise.all(tasks);
    }).then(function() {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.map(function(k) {
          if (k !== CACHE) return caches.delete(k);
        })
      );
    }).then(function() {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function(e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  if (req.mode === 'navigate') {
    e.respondWith(
      caches.open(CACHE).then(function(cache) {
        return cache.match('./').then(function(cached) {
          var net = fetch('./').then(function(res) {
            if (res && res.ok) {
              cleanResponse(res.clone()).then(function(clean) {
                cache.put('./', clean);
              });
            }
            return res;
          }).catch(function() { return null; });
          return cached || net;
        });
      })
    );
    return;
  }

  e.respondWith(
    caches.open(CACHE).then(function(cache) {
      return cache.match(req, { ignoreSearch: true }).then(function(cached) {
        var net = fetch(req).then(function(res) {
          if (res && res.ok && res.type !== 'opaque') {
            cleanResponse(res.clone()).then(function(clean) {
              cache.put(req, clean);
            });
          }
          return res;
        }).catch(function() { return null; });
        return cached || net;
      });
    })
  );
});
