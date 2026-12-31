import {artistSource} from './catalogue.mjs'
import {credit} from './batch.mjs'
import {lookup,NOTICE} from './providers.mjs'
import {detailsFor,safeImage} from './covers.mjs'

const ttl=900000
const validId=n=>Number.isSafeInteger(n)&&n>0&&n<1e10
// Kana, width, case and separators are spelling variations. Do not translate names.
export const normalized=s=>String(s||'').normalize('NFKC').toLowerCase()
 .replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
 .replace(/[\s・.．‐‑–—_-]+/gu,'')
const base=s=>normalized(String(s).replace(/\s*\(\d+\)$/,''))
const hasName=x=>x.name&&x.name!=='名称を更新待ち'
const worksFor=(d,a)=>[...d.album,...d.song].filter(w=>w.artist===a.id&&hasName(w))
const linked=d=>d.find(w=>w.discogs&&['release','master'].includes(w.discogs.entity))?.discogs
const historyKey=(d,a)=>JSON.stringify([...d.album,...d.song].filter(w=>w.artist===a.id)
 .map(w=>[w.id,w.name,w.discogs?.entity,w.discogs?.id,w.discogs?.values.name]))
const named=(v,name)=>normalized(v)&&normalized(v)===normalized(name)
const matches=(row,name)=>[row.title,...(row.variants||[])].some(s=>named(s,name))
const occupied=(d,a,id)=>d.artist.some(x=>x.sample===a.sample&&a.id!==x.id&&artistSource(x)?.id===id)

export function applyArtist(d,plan,correct=false){
 const a=d.artist.find(x=>x.id===plan.key&&x.sample===plan.sample)
 const ref=artistSource(a)
 if(!a||a.name!==plan.rawName||a.discogs?.values.name!==plan.sourceName||plan.history!==undefined&&historyKey(d,a)!==plan.history||ref?.id!==plan.previous||plan.until<=Date.now())throw Error('記録が変更されたか、候補の期限が切れました。再検索してください。')
 if(!validId(plan.id)||occupied(d,a,plan.id))throw Error('別のアーティストに登録済みのIDです。')
 if(ref&&ref.id!==plan.id&&(!correct||Object.keys(ref.values).length))throw Error('名前の取得元を変更するには、先に本人入力の名前を保存してください。')
 // A work's name source stays intact when the artist has two distinct sources.
 const field=a.discogs&&a.discogs.entity!=='artist'?'artistRef':'discogs'
 const source={entity:'artist',id:plan.id,checked:plan.checked,values:{}}
 if(ref?.id===plan.id&&Object.keys(ref.values).length)return d
 return {...d,artist:d.artist.map(x=>x===a?{...x,[field]:source}:x)}
}

function pause(ms,signal){
 if(ms<=0)return
 return new Promise((resolve,reject)=>{
  const abort=()=>{clearTimeout(timer);reject(signal.reason)}
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve()},ms)
  signal.addEventListener('abort',abort,{once:true})
 })
}
// Sequential requests use the existing provider's cooldown, retries and detail cache.
export function artistReader(search=lookup,detail=detailsFor,interval=2600){
 const cache=new Map()
 let tail=Promise.resolve(),next=0
 function read(q,signal){
  const key=JSON.stringify(q)
  const task=tail.then(async()=>{
   signal.throwIfAborted()
   const prior=cache.get(key)
   if(prior?.until>Date.now())return prior
   await pause(next-Date.now(),signal)
   signal.throwIfAborted()
   const checked=Date.now()
   next=checked+interval
   const result=q.entity?await detail(q,false,signal):{row:await search(q,signal),checked,until:checked+ttl}
   signal.throwIfAborted()
   if(!q.entity&&!Array.isArray(result.row))throw Error('検索結果を確認できません。')
   if(q.entity||result.row.length){
    cache.set(key,result)
    if(cache.size>80)cache.delete(cache.keys().next().value)
    setTimeout(()=>{if(cache.get(key)===result)cache.delete(key)},Math.max(0,result.until-Date.now())).unref?.()
   }
   return result
  })
  tail=task.catch(()=>{})
  return task
 }
 read.clear=()=>cache.clear()
 return read
}
const available=x=>x.entity==='artist'&&validId(x.id)&&!!x.title
export async function inspectArtist(d,a,hit,read,signal,linkedWork){
 const info=await read({entity:'artist',id:hit.id},signal)
 const row=info.row
 if(!available(row)||row.id!==hit.id)throw Error('候補の詳細が一致しません。')
 const local=worksFor(d,a),titles=new Set(local.map(w=>normalized(w.name)))
 let evidence=[],work=linkedWork,until=info.until
 if(!work&&local.length){
  const result=await read({kind:'album',works:String(row.id)},signal)
  until=Math.min(until,result.until)
  const seen=new Set()
  for(const w of result.row){
   const key=normalized(w.title)
   if(!titles.has(key)||seen.has(key)||!['master','release'].includes(w.entity)||!validId(w.id))continue
   seen.add(key);evidence.push(w)
  }
  if(evidence.length){
   const first=evidence[0]
   work=await read({entity:first.entity,id:first.id},signal)
  }
 }
 if(work)until=Math.min(until,work.until)
 const single=work?.row.credits?.length===1&&work.row.credits[0].id===row.id
 const exact=matches(row,a.name)||single&&[work.row.credits[0].name,work.row.credits[0].anv].some(n=>named(n,a.name))
 const supported=!!(single&&(linkedWork||evidence.length>=2))
 return {row,checked:info.checked,until,work:work?.row,evidence,exact,supported}
}

export async function identify(d,a,read,signal,query){
 const ref=artistSource(a)
 if(ref&&!query){
  const info=await read({entity:'artist',id:ref.id},signal)
  if(!available(info.row)||info.row.id!==ref.id)throw Error('登録IDの詳細が一致しません。')
  const selected={...info}
  const link=linked(worksFor(d,a))
  if(link&&(!a.genres.length||!a.subgenres)){
   try{
    const work=await read({entity:link.entity,id:link.id},signal)
    if(work.row.credits?.some(x=>x.id===ref.id)){
     selected.work=work.row
     selected.until=Math.min(info.until,work.until)
    }
   }catch{signal.throwIfAborted();selected.partial=true}
  }
  return {choices:[info.row],selected,known:true,until:selected.until}
 }
 const name=(query||a.name).trim()
 if(!name||name==='名称を更新待ち')throw Error('名前を入力して検索してください。')
 const local=worksFor(d,a)
 const link=linked(local)
 const search=await read({kind:'artist',artist:name},signal)
 const choices=search.row.filter(available)
 let work,hit
 if(link&&!query){
  work=await read({entity:link.entity,id:link.id},signal)
  const credits=work.row.credits||[]
  const primary=credits.length===1?credits[0]:null
  if(primary&&validId(primary.id)&&[primary.name,primary.anv].some(v=>named(v,a.name))){
   hit=choices.find(x=>x.id===primary.id)
   if(!hit){
    hit={entity:'artist',id:primary.id,title:primary.name}
    choices.unshift(hit)
   }
  }
 }
 const same=choices.filter(x=>base(x.title)===base(name))
 if(!hit&&work?.row.credits?.length===1){
  const primary=work.row.credits[0]
  hit=choices.find(x=>x.id===primary.id)
 }
 const possible=hit||((same.length===1?same:choices).length===1?(same[0]||choices[0]):null)
 const result={choices,until:search.until}
 if(!possible)return result
 const selected=await inspectArtist(d,a,possible,read,signal,hit?work:null)
 result.selected=selected
 result.until=Math.min(result.until,selected.until)
 // Same-name conflicts and a truncated search always require a human decision.
 result.auto=!query&&!ref&&same.length<=1&&(!same.length||same[0].id===possible.id)&&(!link||!!hit)&&search.row.length<10&&selected.exact&&selected.supported&&
  !occupied(d,a,possible.id)&&!d.artist.some(x=>x.id!==a.id&&base(x.name)===base(a.name))
 return result
}

const action=(key,label,css='')=>'<button type="button" data-fill="'+key+'" class="'+css+'">'+label+'</button>'
const time=t=>new Date(t).toLocaleString('ja-JP')
const sourceText=id=>id?'Discogs #'+id:'未連携'
const policyText='保存するのはアーティストIDと確認日時です。画像・紹介・分類などはオンライン参照のみです。'
const notice='<details><summary>出典と保存範囲</summary><small>'+policyText+' '+NOTICE+'</small></details>'
function preview(item,esc,a){
 const {row:r,work,checked,until}=item
 if(!r||until<=Date.now())return ''
 const portrait=!a.photo&&safeImage(r.portrait)?'<disc-cover class="pic missing" data-portrait data-until="'+until+'" data-src="'+esc(r.portrait)+'">♪</disc-cover>':''
 const field=(label,value)=>value?'<div><small>'+label+'</small><span>'+esc(value)+'</span></div>':''
 const group=work&&(!a.genres.length&&work.genres||!a.subgenres&&work.styles)?'<div class="workHints">関連作品「'+esc(work.title)+'」の分類 '+credit(work)+
  field('ジャンル候補',!a.genres.length&&work.genres)+field('サブジャンル候補',!a.subgenres&&work.styles)+'</div>':''
 return '<article class="artistInfo">'+portrait+'<strong>'+esc(r.title)+'</strong> '+credit(r)+'<small>取得 '+time(checked)+' ・ 参照のみ</small>'+
  field('別表記',r.variants?.slice(0,8).join(' / '))+field('出身国',!a.country&&r.country)+field('活動形態',!a.kind&&r.kind)+
  field('ジャンル候補',!a.genres.length&&r.genres)+field('サブジャンル候補',!a.subgenres&&r.styles)+
  field('アーティスト紹介',r.profile)+group+(item.partial?'<small>関連作品を取得できませんでした。</small>':'')+
  (item.evidence?.length?field('登録作品と同名',item.evidence.map(w=>w.title).join(' / ')):'')+
  (item.supported?'<small>登録作品の主アーティストIDと一致</small>':'')+'</article>'
}
function remaining(a){
 return !artistSource(a)||!a.country||!a.kind||!a.genres.length||!a.subgenres||!a.photo
}
export function artistTools({view,raw,write,esc,read=artistReader()}){
 const staged=new WeakMap()
 const batches=new Map()
 let active=null
 const oneJobs=new Set()
 const get=id=>view().artist.find(a=>a.id===id)
 function make(a){
  const row=raw().artist.find(x=>x.id===a.id)
  return {key:a.id,sample:a.sample,rawName:row.name,history:historyKey(raw(),row),sourceName:row.discogs?.values.name,previous:artistSource(a)?.id,status:'pending'}
 }
 function plan(entry){
  const {key,sample,rawName,history,sourceName,previous,result}=entry
  return {key,sample,rawName,history,sourceName,previous,id:result.selected.row.id,until:result.until,checked:result.selected.checked}
 }
 function choices(entry,edit=false){
  const a=get(entry.key)
  if(!a)return ''
  const {result:r,status}=entry
  if(status==='failed')return '<small role="alert">'+esc(entry.error)+'</small>'
  if(!r)return ''
  if(r.until<=Date.now())return '<small>候補の期限が切れました。再検索してください。</small>'
  const info=r.selected,id=info?.row.id
  const duplicate=id&&occupied(view(),a,id)
  let html=''
  if(!r.known){
   html+=r.choices.length?'<div class="artistOptions">'+r.choices.map(x=>action('pick-'+x.id,esc(x.title)+' · #'+x.id,x.id===id?'active':'')).join('')+'</div>':'<p>候補がありません。別の表記で検索してください。</p>'
  }
  if(info){
   html+=preview(info,esc,a)
   if(id!==entry.previous){
    html+='<p class="fillDiff">'+sourceText(entry.previous)+' → '+sourceText(id)+'</p>'
    if(duplicate)html+='<small>このIDは別のアーティストで使用中です。</small>'
    else if(status==='saved')html+='<small>保存済み</small>'
    else if(status==='staged')html+='<small>選択済み。「保存する」で確定</small>'
    else html+=action('choose',edit?'この候補を選択':'この候補を保存','primary')
   }
  }
  return html
 }
 async function pick(entry,id,signal){
  const a=get(entry.key),hit=entry.result.choices.find(x=>x.id===id)
  if(!hit||!a||entry.result.until<=Date.now())throw Error('再検索してください。')
  const selected=await inspectArtist(view(),a,hit,read,signal)
  signal.throwIfAborted()
  entry.result={...entry.result,selected,until:Math.min(entry.result.until,selected.until),auto:false}
  entry.status='review'
 }
 function single(root,a,form){
  const entry=make(a)
  let job,timer
  const result=()=>root.querySelector('.artistResult')
  const search='<div class="artistQuery"><input type="search" maxlength="120" autocomplete="off" aria-label="アーティストの別表記" placeholder="別名・英語名でも検索" value="'+esc(hasName(a)?a.name:'')+'">'+action('search','検索')+'</div>'
  root.innerHTML=action('one','情報を補完','chip')+'<div class="artistSearch" hidden>'+search+notice+'</div><div class="artistResult" aria-live="polite"></div>'
  const open=()=>{root.querySelector('.artistSearch').hidden=false}
  function stop(){job?.abort();oneJobs.delete(job);clearTimeout(timer)}
  function draw(){
   result().innerHTML=choices(entry,!!form)
   clearTimeout(timer)
   if(entry.result)timer=setTimeout(()=>{entry.result=null;result().textContent='候補の期限が切れました。再検索してください。'},Math.max(0,entry.result.until-Date.now()))
  }
  async function run(key){
   stop()
   const controller=job=new AbortController()
   oneJobs.add(job)
   const {signal}=job
   result().innerHTML='<small>Discogsで照合中…</small>'+action('cancel','キャンセル','link')
   try{
    if(key.startsWith('pick-'))await pick(entry,Number(key.slice(5)),signal)
    else{
     const query=key==='search'?root.querySelector('input').value.trim():''
     const data=await identify(view(),a,read,signal,query)
     signal.throwIfAborted()
     entry.result=data;entry.status='review'
    }
    if(!root.isConnected)return
    draw()
   }catch(e){
    if(!signal.aborted)result().innerHTML='<small role="alert">'+esc(e.message)+'</small>'+action('one','再試行')
   }finally{oneJobs.delete(controller)}
  }
  root.onclick=async e=>{
   const key=e.target.closest('[data-fill]')?.dataset.fill
   if(!key)return
   if(key==='cancel'){stop();result().replaceChildren();return}
   open()
   if(key==='one'&&result().querySelector('[data-fill=cancel]'))return
   if(key==='choose'){
    try{
     const p=plan(entry)
     if(p.previous&&!confirm('Discogs IDを変更しますか？ 入力済みの情報は変更しません。'))return
     const next=applyArtist(raw(),p,true)
     if(form){staged.set(form,p);entry.status='staged';draw()}
     else await write(next,a.id)
    }catch(error){result().textContent=error.message}
    return
   }
   if(form)staged.delete(form)
   if(key==='one'&&entry.result?.known&&entry.result.until>Date.now()){draw();return}
   await run(key)
  }
  root.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input')&&!e.isComposing){e.preventDefault();if(form)staged.delete(form);run('search')}}
  if(entry.previous&&!form)run('one')
  const watcher=new MutationObserver(()=>{if(!root.isConnected){stop();watcher.disconnect()}})
  watcher.observe(root.parentElement,{childList:true})
 }
 function mergeForm(form,edited){
  const p=staged.get(form)
  if(!p)return edited
  if(edited.name!==p.rawName)throw Error('名前を変更した場合は先に保存し、再照合してください。')
  const row=applyArtist(raw(),p,true).artist.find(a=>a.id===edited.id)
  return row.artistRef?{...edited,artistRef:row.artistRef}:{...edited,discogs:row.discogs}
 }

 function content(e){
  return e.status==='saved'?'<small>保存済み</small>':choices(e)
 }
 function paint(){
  const root=document.querySelector('#artistBatch')
  if(!root)return
  const rows=view().artist,scope=rows[0]?.sample
  const batch=batches.get(scope)
  const targets=rows.filter(remaining)
  const open=new Set([...root.querySelectorAll('details[open]')].map(n=>n.dataset.key))
  root.innerHTML=action('start','未入力情報を一括補完','chip')+'<small>対象 '+targets.length+'件 ・ '+policyText+'</small>'
  root.querySelector('button').disabled=!!active||!targets.length
  if(!batch)return
  const entries=batch.entries.filter(e=>get(e.key))
  const count=(...states)=>entries.filter(e=>states.includes(e.status)).length
  const n=entries.length,done=n-count('pending','running')
  const status='<div class="fillCounts" role="status">対象 '+n+'件　処理済み '+done+'件　補完成功 '+count('saved')+'件　連携済み '+count('known')+'件　本人確認 '+count('review')+'件　取得失敗 '+count('failed')+'件　保存待ち '+count('ready')+'件</div>'
  const controls=active===batch?action('stop','キャンセル'):
   active?'':(count('ready')?action('save','一致した '+count('ready')+' 件を保存','primary'):'')+
   (count('failed')?action('retry','失敗分だけ再試行'):'')+(count('pending')?action('resume','未処理分を再開'):'')+action('dismiss','閉じる','link')
  const labels={saved:'保存済み',known:'連携済み・参照',ready:'一致',review:'本人確認',failed:'取得失敗',pending:'未処理',running:'照合中'}
  const lines=entries.filter(e=>e.status!=='pending').map(e=>{
   const title=esc(get(e.key).name)
   const label=e.status==='saved'?sourceText(e.previous)+' → '+sourceText(e.saved):labels[e.status]
   return '<details data-key="'+e.key+'" '+(open.has(e.key)?'open':'')+'><summary>'+title+' ・ '+label+'</summary>'+
    '<div class="fillPreview">'+(open.has(e.key)?content(e):'')+'</div>'+
    (e.status==='review'?'<small>別名での検索は詳細の「情報を補完」から行えます。</small>':'')+'</details>'
  }).join('')
  root.insertAdjacentHTML('beforeend',status+'<progress max="'+Math.max(1,n)+'" value="'+done+'"></progress><div class="actions">'+controls+'</div><small role="alert">'+esc(batch.error||'')+'</small>'+notice+lines)
  for(const panel of root.querySelectorAll('details[data-key]')){
   panel.ontoggle=()=>{
    const box=panel.querySelector('.fillPreview')
    if(!panel.open){box.replaceChildren();return}
    const e=entries.find(t=>t.key===panel.dataset.key)
    if(!box.hasChildNodes()&&e)box.innerHTML=content(e)
    if(active)for(const b of box.querySelectorAll('button'))b.disabled=true
   }
  }
  if(active)for(const b of root.querySelectorAll('details button'))b.disabled=true
 }
 function expire(batch,e){
  clearTimeout(e.timer)
  e.timer=setTimeout(()=>{
   delete e.result
   if(['ready','review'].includes(e.status)){e.status='failed';e.error='候補の期限が切れました。'}
   paint()
  },Math.max(0,e.result.until-Date.now()))
 }
 async function persist(entries,background=false){
  let next=raw()
  const changes=entries.map(plan)
  for(const p of changes)next=applyArtist(next,p)
  await write(next,null,background)
  for(const [i,e] of entries.entries()){
   e.status='saved';e.saved=changes[i].id;clearTimeout(e.timer);delete e.result
  }
 }
 async function runBatch(batch,subset,background=false){
  if(active)return
  active=batch
  const controller=batch.job=new AbortController()
  const {signal}=controller
  batch.error=''
  const began=Date.now()
  try{
   for(const e of subset){
    if(!background&&Date.now()-began>600000){
     batch.error='候補の期限が近いため一時停止しました。保存後に未処理分を再開してください。'
     break
    }
    if(signal.aborted)break
    const a=get(e.key)
    if(!a||a.sample!==e.sample)continue
    e.status='running';paint()
    try{
     const result=await identify(view(),a,read,signal)
     signal.throwIfAborted()
     e.result=result
     e.status=result.known?'known':result.auto?'ready':'review'
     if(!result.choices.length){e.status='failed';e.error='候補がありません。詳細画面から別名で検索してください。';delete e.result}
     if(e.result)expire(batch,e)
     if(background&&e.status==='ready'){
      try{await persist([e],true)}catch{batch.error='未保存の候補があります。内容を確認してください。'}
     }
    }catch(error){
     if(signal.aborted){e.status='pending';break}
     e.status='failed';e.error=error.message
     if(/トークン|再ログイン|接続設定|休止/.test(error.message)){batch.error=error.message;break}
    }
   }
  }finally{if(active===batch)active=null;paint()}
 }
 function discard(batch){
  if(!batch)return
  for(const e of batch.entries){clearTimeout(e.timer);delete e.result}
  batch.job?.abort()
  batches.delete(batch.scope)
 }
 function start(rows,background=false){
  if(active||!rows.length)return
  const scope=rows[0].sample
  let batch=batches.get(scope)
  const entries=rows.map(make)
  if(background&&batch){
   const prior=new Set(batch.entries.map(e=>e.key))
   const fresh=entries.filter(e=>!prior.has(e.key))
   batch.entries.push(...fresh)
   return runBatch(batch,fresh,true)
  }
  else{
   discard(batch)
   batch={scope,entries}
   batches.set(scope,batch)
  }
  return runBatch(batch,entries,background)
 }
 function mount(){
  const root=document.querySelector('#artistBatch')
  if(!root)return
  paint()
  root.onclick=async event=>{
   const button=event.target.closest('[data-fill]'),key=button?.dataset.fill
   if(!key)return
   const rows=view().artist,batch=batches.get(rows[0]?.sample)
   if(key==='stop'){batch?.job.abort();return}
   if(active)return
   if(key==='start')return start(rows.filter(remaining))
   if(!batch)return
   batch.error=''
   if(key==='dismiss'){discard(batch);paint();return}
   if(key==='retry'||key==='resume')return runBatch(batch,batch.entries.filter(e=>e.status===(key==='retry'?'failed':'pending')))
   const id=button.closest('details')?.dataset.key
   const e=batch.entries.find(x=>x.key===id)
   try{
    if(key==='choose'||key==='save'){
     button.disabled=true
     await persist(key==='choose'?[e]:batch.entries.filter(t=>t.status==='ready'))
    }else if(key.startsWith('pick-')){
     active=batch
     batch.job=new AbortController()
     paint()
     try{await pick(e,Number(key.slice(5)),batch.job.signal);expire(batch,e)}
     finally{active=null}
    }
   }catch(error){if(error.name!=='AbortError')batch.error=error.message}
   paint()

  }
 }
 const queue=new Set()
 let timer
 function enqueue(ids){
  ids.forEach(id=>queue.add(id))
  clearTimeout(timer)
  timer=setTimeout(function process(){
   if(active||document.hidden||!navigator.onLine||document.querySelector('dialog[open] #editor')){
    if(queue.size)timer=setTimeout(process,3000)
    return
   }
   const rows=[...queue].map(get).filter(a=>a&&!a.sample&&!artistSource(a))
   queue.clear()
   start(rows,true)
  },3000)
 }
 function clear(){
  clearTimeout(timer);queue.clear()
  for(const job of oneJobs)job.abort()
  for(const batch of batches.values())discard(batch)
  read.clear()
  for(const panel of document.querySelectorAll('.artistResult'))panel.replaceChildren()
  paint()
 }
 window.addEventListener('pagehide',clear)
 window.addEventListener('offline',clear)
 return {mount,single,mergeForm,enqueue,clear}
}
