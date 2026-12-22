const CACHE = 'maddogs-shell-v3';

const ASSETS = [

  './',

  './index.html',

  './style.css',

  './app.js',

  './manifest.webmanifest'

];

// 新しいキャッシュを準備

self.addEventListener('install', e => {

  e.waitUntil(

    caches.open(CACHE)

      .then(cache => cache.addAll(ASSETS))

      .then(() => self.skipWaiting())

  );

});

// 古いキャッシュを削除

self.addEventListener('activate', e => {

  e.waitUntil(

    caches.keys().then(keys =>

      Promise.all(

        keys

          .filter(key =>

            key.startsWith('maddogs-shell-') && key !== CACHE

          )

          .map(key => caches.delete(key))

      )

    ).then(() => self.clients.claim())

  );

});

// オフライン時もアプリを表示

self.addEventListener('fetch', e => {

  if (

    e.request.method !== 'GET' ||

    new URL(e.request.url).origin !== location.origin

  ) {

    return;

  }

  e.respondWith(

    caches.match(e.request).then(cached => {

      if (cached) return cached;

      return fetch(e.request)

        .then(response => {

          if (response.ok) {

            const copy = response.clone();

            caches.open(CACHE).then(cache => {

              cache.put(e.request, copy);

            });

          }

          return response;

        })

        .catch(() => caches.match('./index.html'));

    })

  );

});
