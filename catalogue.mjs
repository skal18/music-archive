import {registrationFields,keyOf} from './batch.mjs'

export const lifetime=5.75*3600000
export const fresh=(ref,now=Date.now())=>ref.checked<=now&&now-ref.checked<lifetime
export const artistSource=x=>x?.artistRef||(x?.discogs?.entity==='artist'?x.discogs:null)
export const kinds=['artist','album','copy']
const map={
 artist:{name:'artist'},
 album:{name:'title',year:'year',tracklist:'tracklist'},
 copy:{work:'title',performer:'artist',tracklist:'tracklist',year:'year',publisher:'publisher',format:'format',type:'type',catalog:'catalog',barcode:'barcode'}
}
function media(value){
 if(/\bCD\b/i.test(value))return 'CD'
 if(/\bLP\b/i.test(value))return 'LP'
 if(/\bVinyl\b/i.test(value))return 'レコード'
 return ''
}
export function basic(row){
 const raw=registrationFields({row},row.entity==='release'?'copy':'album')
 const text=v=>typeof v==='string'&&v.length<=20000?v.trim():''
 if(row.entity==='artist')return {artist:text(raw.title)}
 const title=text(raw.title),split=raw.artist?-1:title.indexOf(' - ')
 const values={artist:text(raw.artist)||(split>0?title.slice(0,split):''),title:split>0?title.slice(split+3):title,
  year:/^[1-9]\d{3}$/.test(raw.year)?String(raw.year):'',tracklist:text(raw.tracks)}
 if(row.entity==='release')Object.assign(values,{publisher:text(raw.label),catalog:text(raw.catalog),
  barcode:text(raw.barcode),format:text(raw.media),type:media(text(raw.media))})
 return values
}
export function fill(item,box){
 if(!item.original)return
 const values=basic(item.original)
 item.autofilled??={}
 for(const [key,value] of Object.entries(values)){
  if(item.touched.has(key)||!value)continue
  item.personal[key]=value
  item.autofilled[key]=value
  const field=box?.querySelector('[data-own="'+key+'"]')
  if(field)field.value=value
 }
}
export function attribution(item,entry){
 if(!item.original)return
 const {entity,id}=item.original
 const values=item.autofilled||basic(item.original)
 const keys=Object.keys(values).filter(k=>values[k]&&values[k]===entry[k]&&!item.touched.has(k))
 return {entity,id,checked:item.checked,keys}
}
export function attach(row,kind,ref){
 if(!ref)return row
 const values={}
 for(const [field,key] of Object.entries(map[kind])){
  if(!ref.keys.includes(key)||!row[field])continue
  values[field]=row[field]
  row[field]=['name','work','performer'].includes(field)?'名称を更新待ち':''
 }
 if(kind!=='artist'||values.name||ref.entity==='artist')
  row.discogs={entity:ref.entity,id:ref.id,checked:ref.checked,values}
 return row
}
export function validSource(k,r){
 if(!kinds.includes(k)||!r||typeof r!=='object'||Object.keys(r).sort().join()!=='checked,entity,id,values')return false
 if(!['artist','master','release'].includes(r.entity)||r.entity==='artist'&&k==='album')return false
 return Number.isSafeInteger(r.id)&&r.id>0&&r.id<1e10&&Number.isSafeInteger(r.checked)&&r.checked>0&&r.checked<8640000000000000&&
  !!r.values&&(k!=='copy'||r.entity!=='artist'||Object.keys(r.values).every(f=>f==='performer'))&&typeof r.values==='object'&&!Array.isArray(r.values)&&Object.entries(r.values).every(([f,v])=>
   Object.hasOwn(map[k],f)&&typeof v==='string'&&v.length<=20000&&
   (f!=='year'||!v||/^[1-9]\d{3}$/.test(v))&&(f!=='type'||['','CD','LP','レコード'].includes(v))&&
   (k!=='copy'||r.entity==='release'||['work','performer','year','tracklist'].includes(f)))
}
export function display(row,now=Date.now()){
 const ref=row.discogs
 if(!ref||!fresh(ref,now))return row
 const out={...row}
 for(const [key,value] of Object.entries(ref.values))if(value)out[key]=value
 return out
}
export function projectArchive(d,now=Date.now()){
 const view={...d}
 for(const k of kinds)view[k]=d[k].map(x=>display(x,now))
 return view
}
// Convert a view edit back to a personal record. Unchanged catalogue fields
// stay in the snapshot, and overridden fields are never refreshed again.
export function personalEdit(raw,view,edited){
 if(!raw?.discogs)return edited
 const values={...raw.discogs.values}
 const result={...edited,discogs:{...raw.discogs,values}}
 for(const f of Object.keys(values)){
  if(edited[f]===view[f])result[f]=raw[f]??''
  else delete values[f]
 }
 return result
}
export function refresh(d,row,checked=Date.now(),sample=false){
 const data=basic(row),next={...d}
 for(const k of kinds)next[k]=d[k].map(x=>{
  const r=x.discogs
  if(!r||x.sample!==sample||keyOf(r)!==keyOf(row))return x
  const values={}
  for(const f of Object.keys(r.values))values[f]=data[map[k][f]]||''
  return {...x,discogs:{...r,checked,values}}
 })
 return next
}
export function backup(d){
 const out={...d}
 for(const k of kinds)out[k]=d[k].map(x=>{
  const r=x.discogs
  if(!r||fresh(r))return x
  return {...x,discogs:{...r,values:Object.fromEntries(Object.keys(r.values).map(f=>[f,'']))}}
 })
 return out
}
