const CACHE='maddogs-shell-v2';const ASSETS=['./','./index.html','./style.css','./app.js','./manifest.webmanifest'];self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));self.addEventListener('activate', e => {

  e.waitUntil(

    caches.keys().then(keys =>

      Promise.all(

        keys

          .filter(key => key.startsWith('maddogs-shell-') && key !== CACHE)

          .map(key => caches.delete(key))

      )

    ).then(() => self.clients.claim())

  );

});self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return res}).catch(()=>caches.match('./index.html'))))});
