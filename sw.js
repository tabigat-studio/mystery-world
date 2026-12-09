const CORE='mw-core-d31152bc',PHOTOS='mw-photos-2';
const FILES=['./','index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CORE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>(n.startsWith('mw-core-')&&n!==CORE)||n==='mw-photos').map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const q=e.request,u=new URL(q.url);if(q.method!=='GET')return;
 if(u.origin===location.origin&&u.pathname.includes('/music/')){e.respondWith(caches.open('mw-music-1').then(async c=>await c.match(q)||fetch(q).then(r=>{if(r.ok&&r.status===200)c.put(q,r.clone()).catch(()=>{});return r})));return}
 const photo=/(^|\.)(wikipedia|wikimedia)\.org$/.test(u.hostname)||(u.origin===location.origin&&u.pathname.includes('/photos/'));
 if(photo)e.respondWith(caches.open(PHOTOS).then(async c=>await c.match(q)||fetch(q).then(r=>{if(r.ok)c.put(q,r.clone()).catch(()=>{});return r})));
 else if(u.origin===location.origin)e.respondWith(caches.open(CORE).then(async c=>await c.match(q,{ignoreSearch:true})||fetch(q).catch(()=>q.mode==='navigate'?c.match('index.html'):Response.error())));
});
