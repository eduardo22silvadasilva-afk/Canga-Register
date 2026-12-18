const C='canga-v25',F=['./','index.html','app.js','ocr.js','manifest.webmanifest','icon.svg','logo.svg','mark.svg','icon-192.png','icon-512.png','camo.svg','stencil.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!=='canga-ocr').map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  // Leitor de prints (ocr/, ~5 MB): cache primeiro; baixado só no 1º uso.
  if(u.pathname.includes('/ocr/')){
    e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{
      if(res.ok){const cp=res.clone();caches.open('canga-ocr').then(c=>c.put(e.request,cp))}return res;})));
    return;
  }
  // App: rede primeiro (sempre a versão mais nova); sem internet, usa a cópia guardada.
  e.respondWith(fetch(e.request).then(res=>{
    if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp))}return res;
  }).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./'))));
});
