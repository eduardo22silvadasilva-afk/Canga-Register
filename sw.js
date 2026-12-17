const C='canga-v16',F=['./','index.html','app.js','ocr.js','manifest.webmanifest','icon.svg','mark.svg','icon-192.png','icon-512.png','camo.svg','stencil.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!=='canga-ocr').map(x=>caches.delete(x))))));
// App: cache primeiro. Leitor de prints (pasta ocr/, ~5 MB): baixado só no 1º uso e guardado para uso offline.
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{
    if(res.ok&&u.pathname.includes('/ocr/')){const cp=res.clone();caches.open('canga-ocr').then(c=>c.put(e.request,cp))}
    return res;
  })));
});
