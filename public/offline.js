// O build precede este arquivo com a versão e os hashes dos recursos.
const prefixo="ayni-app-";
const nomeCache=prefixo+VERSAO;
const urls=new Set(RECURSOS.map(r=>new URL(r.caminho,self.registration.scope).href));
const pagina=new URL("index.html",self.registration.scope).href;

self.addEventListener("install",evento=>{
  evento.waitUntil((async()=>{
    const cache=await caches.open(nomeCache);
    try{
      await cache.addAll(RECURSOS.map(r=>new Request(new URL(r.caminho,self.registration.scope),{
        integrity:r.integridade,cache:"reload",
      })));
    }catch(e){
      await caches.delete(nomeCache);
      throw e;
    }
  })());
});

self.addEventListener("activate",evento=>{
  evento.waitUntil((async()=>{
    const antigas=(await caches.keys()).filter(nome=>nome.startsWith(prefixo)&&nome!==nomeCache);
    await Promise.all(antigas.map(nome=>caches.delete(nome)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch",evento=>{
  const {request}=evento;
  if(request.method!=="GET"||request.headers.has("range"))return;
  const url=new URL(request.url);
  const raiz=new URL(self.registration.scope);
  if(url.origin!==raiz.origin)return;
  if(request.mode==="navigate"&&(url.pathname===raiz.pathname||url.pathname===new URL(pagina).pathname)){
    evento.respondWith(caches.open(nomeCache).then(async cache=>await cache.match(pagina)||fetch(request)));
  }else if(urls.has(url.href)){
    evento.respondWith(caches.open(nomeCache).then(async cache=>await cache.match(request)||fetch(request)));
  }
});
