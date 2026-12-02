const cacheName='myfund-shell-2';
const files=['/','/style.css','/app.js','/preview.js','/api.js','/model.js','/config.js','/icon-192.png','/icon-512.png','/manifest.webmanifest'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(files))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('myfund-shell-')&&key!==cacheName).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==location.origin||!files.includes(url.pathname))return;
 event.respondWith(fetch(event.request).catch(()=>caches.match(url.pathname)));
});

