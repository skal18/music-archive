const prefix='music-archive-'+self.registration.scope+'-',cache=prefix+'ee3a5caf4a7b1c8e'
const assets=['./','index.html','app.mjs','live.mjs','routes.mjs','cloud.mjs','sync.mjs','music.mjs','catalogue.mjs','artist-fill.mjs','album-genres.mjs','registration.mjs','covers.mjs','providers.mjs','provenance.mjs','batch.mjs','barcode.mjs','store.mjs','model.mjs','style.css','art.png','live.png','manifest.webmanifest','icon192.png','icon512.png','brand.png','maskable192.png','maskable512.png','apple-touch-icon.png','favicon.png','favicon.ico']
const urls=new Set(assets.map(a=>new URL(a,self.registration.scope).href))
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(cache)
 await c.addAll(assets.map(a=>new Request(a,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cache)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url)
 if(req.destination==='image'&&url.origin==='https://i.discogs.com'){
  // Cross-origin image requests use no-cors, which requires follow mode.
  url.search=''
  e.respondWith(fetch(url,{mode:'no-cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'}))
  return
 }
 url.search=''
 url.hash=''
 if(req.method!=='GET'||!urls.has(url.href))return
 // Keep the complete installed bundle as an offline fallback. Never cache API traffic.
 e.respondWith((async()=>{
  try{return await fetch(req,{cache:'no-cache'})}
  catch(error){
   const saved=await (await caches.open(cache)).match(url.href)
   if(!saved)throw error
   return saved
  }
 })())
})
