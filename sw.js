const cacheName='beatflow-v130'
const urls=['./','./index.html','./style.css','./app.js','./analysis.js','./game.js','./worker.js','./words.js','./skins.webp','./sky.webp','./demo.mp3','./icon.png','./icon.svg','./manifest.webmanifest']
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(urls.map(url=>new Request(url,{cache:"reload"}))))))
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('beatflow-')&&key!==cacheName)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET')e.respondWith(caches.open(cacheName).then(async c=>await c.match(e.request)||fetch(e.request)))
})
