import {artistSource} from './catalogue.mjs'
import {lookup} from './providers.mjs'
import {credit,kindOf} from './batch.mjs'

// Explicit album links and saved catalogue references can refresh artwork.
export function reference(link){
 const m=/^https:\/\/(?:www\.)?discogs\.com\/(?:[a-z]{2}\/)?(master|release)\/([1-9]\d{0,9})(?:[-/?#]|$)/i.exec(link)
 return m&&{entity:m[1].toLowerCase(),id:Number(m[2])}
}
export const safeImage=u=>typeof u==='string'&&u.length<=2048&&/^https:\/\/i\.discogs\.com\/[a-zA-Z0-9_:/-]+\.(jpeg|jpg|png|webp)$/i.test(u)
const cache=new Map(),pending=new Map(),ttl=900000
export function rememberCover(id,row,until){
 if(!safeImage(row?.jacket)||until<=Date.now())return
 const item={entity:row.entity,id:row.id,jacket:row.jacket,until}
 cache.set(id,item)
 setTimeout(()=>{if(cache.get(id)===item)cache.delete(id)},until-Date.now())
}
export function thumbnail(x){
 return x.entity==='artist'?'':safeImage(x.jacket)
  ?'<disc-cover class="pic missing" data-src="'+x.jacket+'">♪</disc-cover>'
  :'<span class="pic missing">♪</span>'
}
export function artwork(k,x,album,fallback){
 if(k==='artist'){
  const ref=artistSource(x)
  return !x.photo&&ref?'<disc-cover class="pic missing" data-ref="artist:'+ref.id+'">♪</disc-cover>':fallback
 }
 if(!['album','copy'].includes(k)||x.photo||album?.photo)return fallback
 const key=cache.has(x.id)?x.id:album?.id
 const ref=reference(x.url)||reference(album?.url)||(x.discogs?.entity==='artist'?null:x.discogs)||album?.discogs
 if(!cache.has(key)&&!ref)return fallback
 return '<disc-cover class="pic missing" data-key="'+key+'" data-ref="'+(ref?ref.entity+':'+ref.id:'')+'">♪</disc-cover>'
}
// Art and freshness checks share one request per entity across the two views.
const recent=new Map(),inFlight=new Map()
export async function detailsFor(ref,manual=false,signal=new AbortController().signal){
 const key=ref.entity+':'+ref.id
 const saved=recent.get(key)
 if(!manual&&saved?.until>Date.now())return saved
 if(!inFlight.has(key)){
  const checked=Date.now()
  const request=lookup({kind:kindOf(ref),id:String(ref.id)},signal).then(row=>{
   if(row.entity!==ref.entity||String(row.id)!==String(ref.id))throw Error('候補が一致しません。')
   const item={row,checked,until:checked+ttl}
   if(!signal.aborted){
    recent.set(key,item)
    if(recent.size>50)recent.delete(recent.keys().next().value)
    setTimeout(()=>{if(recent.get(key)?.checked===checked)recent.delete(key)},ttl)
   }
   return item
  }).finally(()=>inFlight.delete(key))
  inFlight.set(key,request)
 }
 return inFlight.get(key)
}
const visible=new Set()
let tail=Promise.resolve()
async function load(ref){
 const key='link:'+ref
 if(!cache.has(key)&&!pending.has(key)){
  const [entity,id]=ref.split(':')
  const job=new AbortController()
  const request=tail.then(async()=>{
   if(job.signal.aborted||!navigator.onLine||![...visible].some(node=>node.dataset.ref===ref))return
   job.started=true
   const {row:x,until}=await detailsFor({entity,id},false,job.signal)
   if(x.entity===entity&&String(x.id)===id&&!job.signal.aborted)rememberCover(key,entity==='artist'?{...x,jacket:x.portrait}:x,until)
  }).finally(()=>pending.delete(key))
  tail=request.catch(()=>{}).then(()=>job.started?new Promise(resolve=>setTimeout(resolve,2600)):undefined)
  pending.set(key,{request,job})
 }
 await pending.get(key)?.request
 return cache.get(key)
}
if(typeof customElements!=='undefined'){
 const observer=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(isIntersecting){visible.add(target);target.show()}
   else visible.delete(target)
  }
 })
 class Cover extends HTMLElement{
  connectedCallback(){observer.observe(this)}
  disconnectedCallback(){observer.unobserve(this);visible.delete(this);this.reset()}
  reset(){clearTimeout(this.timer);this.textContent='♪';this.version=(this.version||0)+1}
  async show(){
   if(!navigator.onLine||this.querySelector('img')||this.loading||!navigator.serviceWorker?.controller)return
   const version=this.version
   this.loading=true
   try{
    const {src,key,ref}=this.dataset
    if(Number(this.dataset.until)<=Date.now())return
    const item=cache.get(key)||(ref?await load(ref):null)
    const url=src||item?.jacket
    if(item&&item.until<=Date.now())return
    if(!safeImage(url)||!this.isConnected||version!==this.version||!navigator.onLine)return
    // Require the worker so the CDN request bypasses persistent HTTP caches.
    if(!navigator.serviceWorker?.controller)return
    const img=new Image()
    img.alt=item?.entity==='artist'||this.hasAttribute('data-portrait')?'アーティスト画像':'ジャケット';img.loading='lazy';img.referrerPolicy='no-referrer'
    img.onerror=()=>this.reset()
    // The worker removes this local cache key before sending the CDN request.
    img.src=url+'?mma='+performance.timeOrigin+'-'+Math.floor(Date.now()/ttl)
    this.replaceChildren(img)
    if(this.dataset.until){
     this.timer=setTimeout(()=>this.reset(),Math.max(0,Number(this.dataset.until)-Date.now()))
    }
    if(item){
     this.insertAdjacentHTML('beforeend',credit(item))
     this.querySelector('a').onclick=e=>e.stopPropagation()
     this.timer=setTimeout(()=>{this.reset();if(visible.has(this)&&ref)this.show()},Math.max(0,item.until-Date.now()))
    }
   }catch{this.reset()}finally{this.loading=false}
  }
 }
 customElements.define('disc-cover',Cover)
 function clear(){
  for(const {job} of pending.values())job.abort()
  cache.clear();recent.clear()
  for(const node of document.querySelectorAll('disc-cover'))node.reset()
 }
 window.addEventListener('pagehide',clear)
 window.addEventListener('offline',()=>{for(const node of document.querySelectorAll('disc-cover'))node.reset()})
 const refresh=()=>{for(const node of visible)node.show()}
 window.addEventListener('online',refresh)
 navigator.serviceWorker?.addEventListener('controllerchange',refresh)
}
