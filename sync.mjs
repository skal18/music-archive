import {empty,fields,copyFields,validate,subset} from './model.mjs'

const canonical=v=>v&&typeof v==='object'
 ?Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]))
 :v
const same=(a,b)=>a===b||JSON.stringify(canonical(a))===JSON.stringify(canonical(b))
const keys=(...objects)=>new Set(objects.flatMap(o=>Object.keys(o||{})))
export const hasData=rows=>Object.keys(rows).some(k=>k!=='profile'||rows[k].bio)
export function merge(base,local,remote,choose){
 const result={}
 for(const k of keys(local,remote,base)){
  const a=base[k],b=local[k],c=remote[k]
  let value
  if(same(b,c)||same(a,c))value=b
  else if(same(a,b))value=c
  else if(b&&c){
   value={}
   for(const f of keys(b,c)){
    const l=b[f],r=c[f],prev=a?.[f]
    if(same(l,r)||same(prev,r))value[f]=l
    else if(same(prev,l))value[f]=r
    else if(f==='discogs'&&l&&r&&l.entity===r.entity&&l.id===r.id){
     // Both devices may recheck the same source. A removed binding is a personal override.
     const changed=ref=>Object.entries(ref.values).some(([key,v])=>v!==prev?.values?.[key])
     const latest=l.checked===r.checked?(changed(r)?r:l):l.checked>r.checked?l:r
     const values={...latest.values}
     for(const key of Object.keys(prev?.values||{}))if(!Object.hasOwn(l.values,key)||!Object.hasOwn(r.values,key))delete values[key]
     value[f]={...latest,values}
    }
    else if(f==='sets'||f==='shows'&&l&&r){
     const entries={}
     for(const id of keys(l,r)){
      if(f==='shows'&&l?.[id]&&r?.[id]&&prev?.[id]){
       entries[id]=merge({[k]:prev[id]},{[k]:l[id]},{[k]:r[id]},(key,field,left,right)=>choose(key,f,left,right,b.name))[k];continue
      }
      const selected=same(l[id],r[id])||same(prev?.[id],r[id])?l[id]:same(prev?.[id],l[id])?r[id]:
       choose(k,f,l[id],r[id],b.name)?l[id]:r[id]
      if(selected!==undefined)entries[id]=selected
     }
     value[f]=entries
    }else value[f]=choose(k,f,l,r,b.name)?l:r
    if(value[f]===undefined)delete value[f]
   }
  }else value=choose(k,'',b,c,b?.name||c?.name)?b:c
  if(value!==undefined)result[k]=value
 }
 return result
}
export function delta(a,b){
 return [...keys(a,b)].filter(k=>!same(a[k],b[k])).map(k=>({k,v:b[k]??null}))
}
export async function digest(blob){
 const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
const imageFields=['photo','ticket','photos']
const dataURL=async blob=>{
 if(!['image/jpeg','image/png','image/webp'].includes(blob.type)||blob.size>8388608)throw Error('画像形式・容量を確認してください')
 const bytes=new Uint8Array(await blob.arrayBuffer())
 let text=''
 for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return 'data:'+blob.type+';base64,'+btoa(text)
}
async function mapImages(row,convert){
 const copy={...row}
 for(const key of imageFields)if(row[key]){
  copy[key]=Array.isArray(row[key])?await Promise.all(row[key].map(convert)):await convert(row[key])
 }
 return copy
}
export async function pack(d){
 const rows={},files=new Map(),known=new Map()
 async function encode(url){
  if(!known.has(url)){
   const [header,b64]=url.split(',')
   const blob=new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:header.slice(5,-7)})
   const id=await digest(blob)
   files.set(id,{blob,url})
   known.set(url,id)
  }
  return known.get(url)
 }
 if(d.bio)rows.profile={bio:d.bio}
 for(const kind in fields)for(const x of d[kind])if(!x.sample){
  const row=await mapImages(x,encode)
  // Keep old cloud rows byte-for-field compatible until new fields are used.
  if(kind==='copy')for(const f in copyFields)if(row[f]==='')delete row[f]
  if(kind==='live')for(const f of ['end','days','country','goods','seat','companions','links','shows']){
   if(row[f]===''||row[f]&&typeof row[f]==='object'&&!Object.keys(row[f]).length)delete row[f]
  }
  rows[kind+':'+x.id]=row
 }
 return {rows,files}
}
function refs(rows){
 return new Set(Object.values(rows).flatMap(row=>imageFields.flatMap(k=>row[k]||[])))
}
async function unpack(rows,d,files,api){
 const next=empty()
 next.bio=rows.profile?.bio||''
 async function decode(id){
  if(!/^[a-f0-9]{64}$/.test(id))throw Error('画像参照が不正です')
  if(!files.has(id)){
   const blob=await api.download(id)
   if(await digest(blob)!==id)throw Error('画像の検証に失敗しました')
   files.set(id,{blob,url:await dataURL(blob)})
  }
  return files.get(id).url
 }
 for(const [key,row] of Object.entries(rows)){
  if(key==='profile')continue
  const [kind,id]=key.split(':')
  if(!Object.hasOwn(fields,kind)||row.id!==id||row.sample!==false)throw Error('クラウドの記録を確認してください')
  next[kind].push(await mapImages(row,decode))
 }
 const samples=subset(d,true)
 for(const kind in fields)next[kind].push(...samples[kind])
 return validate(next)
}

// The last common state stays in IndexedDB until every download and the CAS succeed.
export async function exchange(d,state,api,choose,guard=()=>{},clean=false){
 const base=state?.rows||{},cursor=state?.rev||0
 let packed
 for(let attempt=0;attempt<3;attempt++){
  guard()
  const pull=await api.sync(cursor,[])
  if(!Number.isSafeInteger(pull?.rev)||pull.rev<cursor||!Array.isArray(pull.changes))throw Error('クラウドの読み込み結果が不正です')
  if(clean&&state&&pull.rev===cursor&&!pull.changes.length)return {next:d,state:{...state,time:Date.now()},changed:false}
  packed??=await pack(d)
  const {rows:local,files}=packed
  const remote={...base}
  for(const {k,v} of pull.changes){
   if(k!=='profile'&&!/^(artist|album|genre|song|live|copy):[a-z0-9-]+$/i.test(k))throw Error('不明なレコードです')
   if(v===null)delete remote[k]
   else remote[k]=v
  }
  guard()
  const merged=!hasData(local)&&hasData(remote)?remote:merge(base,local,remote,choose)
  const changes=delta(remote,merged)
  if(!hasData(merged)&&hasData(remote))throw Error('全件の消去を防ぐため同期を停止しました')
  const next=await unpack(merged,d,files,api)
  const serverFiles=refs(remote)
  const upload=[...refs(merged)].filter(id=>!serverFiles.has(id))
  let bytes=state?.bytes
  for(const id of upload){
   guard()
   bytes=await api.upload(id,files.get(id).blob)
  }
  if(bytes==null||(!upload.length&&pull.rev!==cursor))bytes=await api.usage()
  guard()
  const result=changes.length?await api.sync(pull.rev,changes):pull
  if(result?.stale)continue
  if(result?.rev!==pull.rev+Number(!!changes.length))throw Error('保存の確認に失敗しました')
  return {next,state:{rev:result.rev,rows:merged,bytes,uid:api.uid,time:Date.now()},changed:delta(local,merged).length>0}
 }
 throw Error('別の端末で更新が続いています')
}
