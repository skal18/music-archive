import {mark,origin,policy} from './provenance.mjs'

export const keyOf=x=>x.entity+':'+x.id
export const kindOf=x=>({artist:'artist',master:'album',release:'copy'})[x.entity]
export function draftOf(hit){
 return {row:mark({...hit},'discogs',hit.entity),original:mark({...hit},'discogs',hit.entity),edited:new Set(),touched:new Set(),loaded:false,checked:Date.now()}
}
// Only the approved projection is available to registration.
// Whitelist before mapping, including the individual source identifiers.
export function registrationPlan(draft,destination){
 const data=registrationFields(draft,destination)
 const entity=draft.row.entity
 const names=entity==='artist'?{title:'name'}:
  entity==='master'?{title:'name',year:'year',artist:'credit',tracks:'tracklist'}:
  {title:'pressTitle',year:'year',label:'publisher',media:'format',catalog:'catalog',barcode:'barcode'}
 const values={},sources={}
 for(const [field,key] of Object.entries(names)){
  if(!data[field])continue
  values[key]=data[field]
  sources[key]={source:'discogs',entity,id:data.id,field}
 }
 return {destination,entity,id:data.id,values,sources}
}

export function enrich(draft,details){
 if(keyOf(draft.row)!==keyOf(details))throw Error('候補が一致しません。')
 for(const [key,value] of Object.entries(details)){
  if(draft.edited.has(key)||!value)continue
  draft.row[key]=value
  mark(draft.row,'discogs',details.entity,[key])
 }
 for(const [key,value] of Object.entries(details))if(value)draft.original[key]=value
 mark(draft.original,'discogs',details.entity)
 draft.loaded=true
}

// Only explicitly licensed fields may cross the preview boundary. An edit
// inside a Discogs draft never changes the source of that field to manual.
export function registrationFields({row},destination){
 if(destination==='copy'&&row.entity!=='release')throw Error('発売盤を選択してください。')
 const allowed=key=>origin(row,key)?.source==='discogs'&&
  ['local','backup','sync'].every(target=>policy('discogs',row.entity,key).includes(target))
 if(!Number.isSafeInteger(row.id)||row.id<1||!allowed('id')||!allowed('title'))throw Error('Discogs の取得元を確認できません。')
 return Object.fromEntries(Object.entries(row).filter(([key])=>allowed(key)))
}
export function addCandidate(queue,draft,destination){
 if(destination==='copy'&&draft.row.entity!=='release')return false
 const key=keyOf(draft.row)
 if(queue.has(key))return false
 queue.set(key,{draft,destination})
 return true
}
export function visibleRows(rows,filter,sort){
 return rows.filter(x=>!filter||new RegExp(filter,'i').test(x.media||''))
  .sort((a,b)=>sort==='title'?a.title.localeCompare(b.title):(a.year||'9999').localeCompare(b.year||'9999'))
}

export function basket(root,esc,open,checkout,changed){
 const queue=new Map()
 const labels={album:'ライブラリ',wish:'欲しいもの',copy:'所有盤'}
 function render(){
  root.innerHTML=queue.size?`<strong>確認リスト · ${queue.size} 件（未保存）</strong>
   <small>候補は閉じるか15分経過すると消えます。登録内容を確認して保存できます。</small>`:''
  if(queue.size){
   const button=document.createElement('button')
   button.className='primary checkout'
   button.textContent=queue.size+'件の登録内容を確認'
   button.onclick=()=>checkout([...queue.values()])
   root.append(button)
  }
  for(const [key,{draft,destination}] of queue){
   const x=draft.row
   const item=document.createElement('div')
   item.innerHTML=`<button class="inspect">${labels[destination]} · ${esc(x.title)}</button>
    <button class="remove">削除</button> ${credit(x)}`
   item.querySelector('.inspect').onclick=()=>open(draft)
   item.querySelector('.remove').onclick=()=>{queue.delete(key);changed();render()}
   root.append(item)
  }
 }
 return {queue,render}
}
export const credit=x=>`<a href="https://www.discogs.com/${x.entity}/${x.id}" target="_blank" rel="noopener noreferrer">Data provided by Discogs.</a>`
