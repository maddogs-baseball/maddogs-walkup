

const CACHE = 'maddogs-shell-v16';

const ASSETS = [

  './',

  './index.html',

  './style.css',

  './app.js',

  './manifest.webmanifest',

  './IMG_3845.png',

  './batter-icon.png',

  './pitcher-icon.png'

];

self.addEventListener('install', event => {

  event.waitUntil(

    caches.open(CACHE)

      .then(cache => cache.addAll(ASSETS))

      .then(() => self.skipWaiting())

  );

});

self.addEventListener('activate', event => {

  event.waitUntil(

    caches.keys().then(keys =>

      Promise.all(

        keys

          .filter(key =>

            key.startsWith('maddogs-shell-') &&

            key !== CACHE

          )

          .map(key => caches.delete(key))

      )

    ).then(() => self.clients.claim())

  );

});

self.addEventListener('fetch', event => {

  const request = event.request;

  if (

    request.method !== 'GET' ||

    new URL(request.url).origin !== location.origin

  ) {

    return;

  }

  event.respondWith(

    caches.match(request).then(cached => {

      if (cached) return cached;

      return fetch(request).then(response => {

        if (response.ok) {

          const copy = response.clone();

          caches.open(CACHE).then(cache => {

            cache.put(request, copy);

          });

        }

        return response;

      }).catch(() => {

        if (request.mode === 'navigate') {

          return caches.match('./index.html');

        }

        return new Response('', { status: 503 });

      });

    })

  );

});
