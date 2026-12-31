const CACHE='prospection-drone-v22';
const ASSETS=['./','./index.html','./app.js','./manifest.webmanifest','./icon.svg','./plugin/agriculture/agriculture.js','./plugin/agriculture/agriculture.css','./plugin/agriculture/agriculture.json','./plugin/prospection/prospection.js','./plugin/prospection/prospection.css','./plugin/prospection/prospection.json','./plugin/settings/settings.js','./events.json'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(url.pathname.endsWith('/events.json')){
    e.respondWith(fetch(e.request,{cache:'no-store'}).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put('./events.json',copy));}
      return response;
    }).catch(()=>caches.match('./events.json')));
    return;
  }
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(x=>{const copy=x.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));return x}).catch(()=>caches.match('./index.html'))));
});

function restoreSyncTime(){
 const el=document.getElementById("syncTime");
 if(!el)return;
 const t=localStorage.getItem("lastSyncTime");
 el.textContent=t ? new Date(t).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}) : "en cours";
}
window.addEventListener("load",restoreSyncTime);
