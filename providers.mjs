import {hosted,catalogueFetch} from './cloud.mjs'
import {mark} from './provenance.mjs'
// Discogs rows live only in the active search view. Never pass them to import jobs.
const options={cache:'no-store',redirect:'error',headers:{'X-Archive-Preview':'1'}}
const endpoint='./api/discogs?'

function wait(ms,signal){
 signal.throwIfAborted()
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve()},ms)
  function cancel(){clearTimeout(timer);reject(signal.reason)}
  signal.addEventListener('abort',cancel,{once:true})
 })
}

// The delay belongs to the shared request, not each subscriber.
export async function resilientRead(read,signal,notify=()=>{},pause=wait){
 for(let attempt=0;;attempt++){
  signal.throwIfAborted()
  let response
  try{response=await read()}
  catch(e){
   if(attempt||signal.aborted||globalThis.navigator?.onLine===false||
      !(e instanceof TypeError||e.name==='TimeoutError'))throw e
  }
  if(response&&(attempt||![429,502,503,504].includes(response.status)))return response
  const raw=response?.headers.get('Retry-After')
  const seconds=raw?(/^\d+$/.test(raw)?Number(raw):Math.ceil((Date.parse(raw)-Date.now())/1000)):3
  if(!Number.isFinite(seconds)||seconds>15)return response
  const delay=Math.max(2,seconds)
  notify(delay)
  await pause(delay*1000,signal)
 }
}

export function identifierNote(inputs,catalogs=[],codes=[]){
 const clean=x=>String(x??'').normalize('NFKC').replace(/[\s./-]/g,'').toUpperCase()
 if(inputs.catalog){
  if(!catalogs.some(Boolean))return '規格品番未確認'
  return catalogs.some(c=>clean(c)===clean(inputs.catalog))?'規格品番一致':'規格品番を要確認'
 }
 if(inputs.barcode){
  const key=x=>clean(x).replace(/^0(?=\d{12}$)/,'')
  if(!codes.some(Boolean))return '番号未確認'
  return codes.some(c=>key(c)===key(inputs.barcode))?'番号一致':'番号を要確認'
 }
 return ''
}

export const NOTICE='検索条件をDiscogsに送信し、ジャケットはオンラインで一時表示します。画像・候補は保存しません。This application uses Discogs’ API but is not affiliated with, sponsored or endorsed by Discogs. ‘Discogs’ is a trademark of Zink Media, LLC.'
export function providerGate(now=Date.now){
 const blocked=new Map()
 return async function read(name,request,signal,notify,pause){
  const remaining=()=>Math.ceil(((blocked.get(name)||0)-now())/1000)
  const unavailable=()=>new Response(null,{status:503,headers:{'Retry-After':String(remaining()),'X-Archive-Paused':'1'}})
  if(remaining()>0)return unavailable()
  function hold(seconds){
   blocked.set(name,Math.max(blocked.get(name)||0,now()+seconds*1000))
  }
  try{
   const result=await resilientRead(async()=>{
    if(remaining()>0)return unavailable()
    const res=await request()
    if([429,502,503,504].includes(res.status)){
     const raw=res.headers.get('Retry-After')
     const seconds=raw&&/^\d+$/.test(raw)?Number(raw):raw?Math.ceil((Date.parse(raw)-now())/1000):3
     hold(Number.isFinite(seconds)?Math.max(2,seconds):60)
    }
    return res
   },signal,notify,pause)
   if([429,502,503,504].includes(result.status))hold(30)
   if(name==='discogs'&&[401,403].includes(result.status))hold(60)
   return result
  }catch(e){
   if(!signal.aborted)hold(30)
   throw e
  }
 }
}
export const providerRead=providerGate()


export async function lookup(args,signal,notify){
 const response=await providerRead('discogs',()=>{
  const timeout=AbortSignal.any([signal,AbortSignal.timeout(hosted()?30000:15000)])
  return hosted()?catalogueFetch(args,timeout):fetch(endpoint+new URLSearchParams(args),{...options,signal:timeout})
 },signal,notify)
 if([401,403].includes(response?.status)&&hosted())throw Error('本人アカウントで再ログインしてください。')
 if([428,403,401].includes(response?.status))throw Error(hosted()?'Discogs の接続設定をご確認ください。':'起動時の Discogs トークンを確認してください。')
 if(response?.status===400)throw Error('検索条件を確認してください。')
 if(!response?.ok){
  const delay=response?.headers.get('Retry-After')
  throw Error(delay?'混雑のため約'+delay+'秒休止します。':'Discogs に接続できません。')
 }
 const data=await response.json()
 const annotate=x=>{
  if(x.source!=='discogs'||!['artist','master','release'].includes(x.entity)||!Number.isSafeInteger(x.id))throw Error('候補を確認できません。')
  return mark(x,'discogs',x.entity)
 }
 return Array.isArray(data)?data.map(annotate):annotate(data)
}
