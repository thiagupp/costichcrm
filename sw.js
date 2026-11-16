// CostichCRM PWA: network-first navigation keeps deployments current.
const CACHE='costichcrm-static-v3';
const ASSETS=['/manifest.webmanifest','/icons/costich-icon.svg','/icons/costich-180.png','/icons/costich-192.png','/icons/costich-512.png'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('costichcrm-static-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',event=>{const request=event.request,url=new URL(request.url);if(request.method!=='GET'||url.origin!==self.location.origin)return;
// Never cache the CRM HTML, API responses, authentication or user data.
if(request.mode==='navigate'||url.pathname==='/'||url.pathname==='/index.html')return;
if(ASSETS.includes(url.pathname)){event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy))}return response})));}
});
