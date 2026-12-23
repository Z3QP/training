// Zuerst das Netz, damit neue Versionen sofort ankommen. Ohne Verbindung die letzte Fassung. Nur eigene Dateien, keine Daten aus Supabase.
// Bei jeder neuen Version die Nummer erhöhen.
const C='app-3',F=['./','style.css','config.js','app.js','store.js','manifest.webmanifest','vendor/supabase.js','vendor/jspdf.umd.min.js','icons/herz-180.png','icons/herz-192.png','fonts/barlow-400.woff2','fonts/barlow-500.woff2','fonts/barlow-600.woff2','fonts/barlow-condensed-700.woff2'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'no-cache'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('app-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
 e.respondWith(fetch(e.request.url,{cache:'no-cache'}).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request.url,k)))}return r}).catch(()=>caches.match(e.request.url,{ignoreSearch:true}).then(r=>r||Response.error())))});
