const version='foundry-v6',files=['/studio.html','/studio.css','/studio.js','/192.png','/icon-512.png','/hero-vault.png','/manifest.json','/fx.js','/export.js','/wallet.js','/runtime.js','/traits.js','/traits.zip','/ezmerelda.js','/hrm-logo-poster.jpg']
self.oninstall=e=>e.waitUntil(caches.open(version).then(c=>c.addAll(files)).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('foundry-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{const u=new URL(e.request.url);if(u.origin===location.origin&&files.includes(u.pathname)&&e.request.method==='GET')e.respondWith(fetch(e.request).catch(()=>caches.match(u.pathname)))}
