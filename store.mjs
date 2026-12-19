import {empty,record,validate} from './model.mjs'
export function demo(){
 const d=empty()
 function add(k,id,x){d[k].push(record(k,{...x,id,sample:true}))}
 ;['Indie Rock','Dream Pop','Electronic','Jazz','Ambient','Post Punk'].forEach((name,i)=>add('genre','g'+i,{name,parent:i===5?'g0':''}))
 ;['The Low Lines','Mira Vale','Phase Unit'].forEach((name,i)=>add('artist','a'+i,{name,photo:'art'+(6+i),genres:[['g0','g5'],['g1','g4'],['g2','g3']][i],country:['UK','Canada','Japan'][i],rate:5}))
 ;['Airborne','Blue Hours','Afterimage','Orbit','Slow Motion','Chrome'].forEach((name,i)=>{
 const artist='a'+[0,1,1,2,0,2][i],album='b'+i,genres=[['g0','g5'],['g1'],['g1','g4'],['g3','g2'],['g0'],['g2']][i],tracks=['Signals','Blue Hour','Shadowplay','Loop','Sundown','Liquid'][i]
 add('album',album,{name,artist,genres,photo:'art'+i,year:['2025','2022','2018','2016','2024','2026'][i],rate:i<3?5:4,tracks})
 add('song','s'+i,{name:tracks,artist,album,genres,rate:i<4?5:3})
 add('copy','c'+i,{album,type:i%2?'CD':'LP',edition:'通常盤',price:i%2?'1800':'3600',status:i===5?'購入予定':'所有中'})
 })
 add('copy','c6',{album:'b0',type:'CD',edition:'限定盤',price:'2400'})
 add('live','l0',{name:'Midnight Echoes',artists:['a0','a1'],date:'2026-11-08',type:'フェス',venue:'Harbor Hall',city:'横浜',rate:5,photos:['gig'],sets:{a0:'アンコールで Signals を演奏。',a1:'Blue Hour で開幕。'}})
 add('live','l1',{name:'Phase Unit Live',artists:['a2'],date:'2027-04-10',venue:'East Studio',city:'東京',status:'参加予定'})
 return validate(d)
}
let db,rev=0
export async function openArchive({readOnly=false}={}){
 db=await new Promise((ok,no)=>{
 const r=indexedDB.open('my-music-archive-v1',1)
 r.onupgradeneeded=()=>readOnly?r.transaction.abort():r.result.createObjectStore('archive')
 r.onsuccess=()=>ok(r.result)
 r.onerror=()=>no(r.error)
 })
 const data=await new Promise((ok,no)=>{
 const r=db.transaction('archive').objectStore('archive').get('main')
 r.onsuccess=()=>ok(r.result)
 r.onerror=()=>no(r.error)
 })
 if(!data){if(readOnly)throw Error('端末の記録がありません');const d=demo();await save(d);return d}
 rev=data.rev
 return validate(data.d)
}
export function localValue(key){
 return new Promise((ok,no)=>{
  const r=db.transaction('archive').objectStore('archive').get(key)
  r.onsuccess=()=>ok(r.result)
  r.onerror=()=>no(r.error)
 })
}
export function backupOnce(d){
 return new Promise((ok,no)=>{
  const t=db.transaction('archive','readwrite'),s=t.objectStore('archive'),r=s.getKey('before-cloud')
  r.onsuccess=()=>{if(!r.result)s.add(d,'before-cloud')}
  t.oncomplete=ok
  t.onabort=()=>no(t.error||Error('移行前バックアップを保存できません'))
 })
}
export function save(d,checkpoint){
 validate(d)
 const base=rev
 return new Promise((ok,no)=>{
 const t=db.transaction('archive','readwrite'),s=t.objectStore('archive'),r=s.get('main')
 r.onsuccess=()=>{
 if((r.result?.rev??0)!==base)return t.abort()
 s.put({rev:base+1,d},'main')
 if(checkpoint)s.put({...checkpoint,localRev:base+1},'cloud')
 if(checkpoint===null)s.delete('cloud')
 }
 t.oncomplete=()=>{rev=base+1;ok()}
 t.onabort=()=>no(t.error||Error('別の画面で更新されました。再読み込みしてください。'))
 })
}
export async function photo(file){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20000000)throw Error('PNG・JPEG・WebP（20MB以下）を選択してください')
 const img=await createImageBitmap(file),ratio=Math.min(1,1800/Math.max(img.width,img.height))
 const c=document.createElement('canvas')
 c.width=Math.max(1,img.width*ratio);c.height=Math.max(1,img.height*ratio)
 c.getContext('2d').drawImage(img,0,0,c.width,c.height)
 img.close()
 return c.toDataURL('image/webp',.82)
}

export async function ensureCurrent(){
 const stored=await localValue('main')
 if(stored?.rev!==rev)throw Error('別のタブで更新されています。再読み込みしてください')
}
export const revision=()=>rev
