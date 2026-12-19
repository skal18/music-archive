import {valid,expand} from './barcode.mjs'
import {musicFetch} from './cloud.mjs'
import {record,validate} from './model.mjs'
import {photo} from './store.mjs'

export const entity={artist:'artist',album:'release-group',copy:'release'}
export const source=(k,id)=>'https://musicbrainz.org/'+entity[k]+'/'+id
const endpoint=params=>'./api/music?'+new URLSearchParams(params)
const cover=(k,id)=>endpoint({kind:entity[k],id,cover:1})
const year=date=>date?.match(/^[1-9]\d{3}/)?.[0]||''
const join=items=>[...new Set(items.filter(Boolean))].join(' / ')
const credits=x=>(x['artist-credit']||[]).map(c=>c.name+(c.joinphrase||'')).join('')
const formats=x=>(x.media||[]).map(m=>m.format).filter(Boolean).join(' + ')
const labels=x=>join((x['label-info']||[]).map(l=>l.label?.name))
const catalog=x=>join((x['label-info']||[]).map(l=>l['catalog-number']))
export const normalized=s=>s.normalize('NFKC').trim().toLowerCase()
const existing=(d,k,id)=>d[k].find(x=>x.mbid&&x.mbid.toLowerCase()===id)
const matchManual=(d,k,name,artist)=>d[k].filter(x=>!x.mbid&&normalized(x.name)===normalized(name)&&x.artist===artist)
const quote=s=>'"'+s.replace(/["\\]/g,'\\$&')+'"'
export function query(k,{title='',artist='',barcode='',media='',catalog=''}){
 const parts=[]
 if(catalog){
  if(title||artist||barcode)throw Error('規格品番は作品名・アーティスト名・バーコードを空にして検索してください。')
  parts.push('catno:'+quote(catalog))
 }
 if(title)parts.push((k==='album'?'releasegroup':'release')+':'+quote(title))
 if(artist)parts.push('artist:'+quote(artist))
 if(barcode){
  const code=barcode.replace(/[\s-]/g,'')
  if(!/^\d{6,18}$/.test(code))throw Error('バーコード番号を確認してください')
  parts.push('barcode:'+code)
 }
 if(!parts.length)throw Error('検索語を入力してください')
 if(media)parts.push(media==='CD'?'format:CD':'format:(vinyl OR 12vinyl OR 7vinyl OR 10vinyl)')
 return parts.join(' AND ')
}
// One in-flight fetch per URL. A thumbnail and its editor can share the same image.
const cache=new Map(),pending=new Map()
function cached(url,ttl,signal,load){
 signal.throwIfAborted()
 const hit=cache.get(url)
 if(hit?.expires>Date.now()){
  cache.delete(url);cache.set(url,hit)
  return Promise.resolve(hit.value)
 }
 let entry=pending.get(url)
 if(!entry||entry.controller.signal.aborted){
  const controller=new AbortController()
  entry={controller,users:0}
  pending.set(url,entry)
  entry.promise=load(controller.signal).then(value=>{
   controller.signal.throwIfAborted()
   cache.set(url,{expires:Date.now()+ttl,value})
   if(cache.size>60)cache.delete(cache.keys().next().value)
   return value
  }).finally(()=>{if(pending.get(url)===entry)pending.delete(url)})
 }
 entry.users++
 return new Promise((resolve,reject)=>{
  const cancel=()=>reject(signal.reason)
  signal.addEventListener('abort',cancel,{once:true})
  entry.promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel))
 }).finally(()=>{
  if(!--entry.users)entry.controller.abort()
 })
}
export function api(k,params,signal){
 const url=endpoint({kind:entity[k],...params})
 return cached(url,params.id?1800000:300000,signal,async shared=>{
  const contact=globalThis.sessionStorage?.getItem('mb-contact')
  const res=await musicFetch(url,{signal:shared,headers:contact?{'X-Music-Contact':contact}:{}})
  if(res.status===428)throw Error('MusicBrainz 用の連絡先を設定してください。')
  if([429,503].includes(res.status))throw Error('混雑中です。'+(res.headers.get('Retry-After')||10)+' 秒後に再試行してください。')
  if(!res.ok)throw Error('取得できません（HTTP '+res.status+'）。接続を確認してください。')
  return res.json()
 })
}
const lookup=(k,id,signal)=>api(k,{id},signal)
export function artwork(k,id,signal){
 const url=cover(k,id)
 return cached(url,3600000,signal,async shared=>{
  const res=await musicFetch(url,{signal:shared})
  if(res.status===404)return {}
  if(!res.ok)throw Error('画像を取得できません。')
  return {photo:await photo(await res.blob()),coverSource:'https://coverartarchive.org/'+entity[k]+'/'+id+'/front-250'}
 })
}
function metadata(x){
 const relations=[...(x.relations||[])].sort((a,b)=>Number(b.type==='official homepage')-Number(a.type==='official homepage'))
 const urls=[...new Set(relations.map(r=>r.url?.resource).filter(u=>/^https?:\/\//i.test(u)&&URL.canParse(u)))]
 const genres=(x.genres||[]).filter(g=>g.count>0).sort((a,b)=>b.count-a.count).map(g=>g.name)
 return {mbid:x.id,url:urls.shift()||'',links:urls.join('\n'),genres}
}
export function artistData(x){
 const info=metadata(x)
 // A person's life-span begins at birth, not at the start of a career.
 return {...info,name:x.name,country:x.country||'',kind:x.type||'',
  begin:['Group','Choir','Orchestra'].includes(x.type)?year(x['life-span']?.begin):'',
  subgenres:info.genres.filter(g=>info.genres.some(p=>g.endsWith(' '+p))).join(', ')}
}
export function albumData(x,release){
 const secondary=x['secondary-types']||[]
 const type=secondary.includes('Live')?'ライブ盤':secondary.includes('Compilation')?'コンピレーション':({Album:'アルバム',EP:'EP',Single:'シングル',Other:'その他'})[x['primary-type']]||''
 const tracklist=(release?.media||[]).flatMap(m=>(m.tracks||[]).map(t=>t.title||t.recording?.title)).filter(Boolean).join('\n')
 return {...metadata(x),type,name:x.title,status:'',year:year(x['first-release-date']),credit:credits(x),tracklist,trackSource:tracklist?source('copy',release.id):''}
}
export function copyData(x){
 const format=formats(x)
 const type=/vinyl/i.test(format)?(/7["″]/.test(format)?'7インチ':/12["″]/.test(format)?'12インチ':'レコード'):/CD/.test(format)?'CD':format?'その他':''
 return {mbid:x.id,type,format,edition:x.disambiguation||'',country:x.country||'',year:year(x.date),publisher:labels(x),catalog:catalog(x),barcode:x.barcode||'',pressTitle:x.title||''}
}
// Create editable records from search hits. Jobs return patches, never mutate the archive.
export function planImport(k,item,d,sample,ask=message=>confirm(message)){
 const old=existing(d,k,item.id)
 if(old)return {old}
 const draft={},jobs=[]
 const make=(key,values)=>draft[key]=record(key,{sample,...values})
 const useManual=(key,name,artist)=>matchManual(d,key,name,artist).find(r=>ask('同名の「'+name+'」'+(r.country||r.year||'')+' に紐づけますか？ キャンセルで別の候補または新規登録に進みます。'))
 const job=(key,label,fields,run)=>jobs.push({key,label,fields:fields.split(' '),run})
 function addArtist(lead){
  const artist=make('artist',lead?artistData(lead):{})
  if(lead?.id)job('artist','アーティスト情報','country kind begin genres subgenres url links',async signal=>artistData(await lookup('artist',lead.id,signal)))
  return artist
 }
 function addCover(key,id){
  job(key,key==='copy'?'盤の画像':'ジャケット','photo coverSource',signal=>artwork(key,id,signal))
 }
 function linkAlbum(group,loaded){
  const lead=group['artist-credit']?.[0]?.artist
  let artist=lead&&(existing(d,'artist',lead.id)||useManual('artist',lead.name))
  if(!artist){
   if(!ask('「'+(lead?.name||'アーティスト未設定')+'」を同時登録しますか？ 保存前に編集できます。'))return
   artist=addArtist(lead)
  }
  if(k==='copy'){
   const manual=useManual('album',group.title,artist.id)
   if(manual)return manual
  }
  const album=make('album',{...albumData(group),artist:artist.id})
  addCover('album',group.id)
  const details=signal=>lookup('album',group.id,signal)
  if(!loaded)job('album','作品情報','year type genres url links',async signal=>{
   const {tracklist,trackSource,...values}=albumData(await details(signal))
   return values
  })
  job('album','収録曲','tracklist trackSource',async signal=>{
   let ref=item
   if(k==='album'){
    const releases=(await details(signal)).releases||[]
    const official=releases.filter(r=>r.status==='Official'||!r.status)
    ref=official.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999'))[0]||releases[0]
   }
   const {tracklist,trackSource}=albumData(group,ref&&await lookup('copy',ref.id,signal))
   return {tracklist,trackSource}
  })
  return album
 }
 if(k==='artist')addArtist(item)
 if(k==='album'&&!linkAlbum(item,false))return
 if(k==='copy'){
  const copy=make('copy',copyData(item))
  addCover('copy',item.id)
  job('copy','盤の情報','country year publisher catalog format barcode edition',async signal=>copyData(await lookup('copy',item.id,signal)))
  const gid=item['release-group']?.id
  const album=gid&&existing(d,'album',gid)
  if(album)copy.album=album.id
  else job('copy','収録作品','album',async signal=>{
   const id=gid||(await lookup('copy',item.id,signal))['release-group']?.id
   if(!id)throw Error('作品を特定できません。手入力で登録してください。')
   const known=existing(d,'album',id)
   const group=!known&&await lookup('album',id,signal)
   signal.throwIfAborted()
   const linked=known||linkAlbum(group,true)
   if(!linked)throw Error('同時登録を中止しました。')
   return {album:linked.id}
  })
 }
 return {draft,jobs}
}

export function withTracks(d,album){
 const songs=[...d.song]
 const known=new Set(songs.filter(s=>s.album===album.id).map(s=>normalized(s.name)))
 for(const name of album.tracklist.split('\n').map(s=>s.trim()).filter(Boolean)){
  if(known.has(normalized(name)))continue
  known.add(normalized(name))
  songs.push(record('song',{name,artist:album.artist,album:album.id,sample:album.sample,genres:[...album.genres]}))
 }
 return songs
}

export function integrate(base,draft,bulk){
 const next={...base,genre:[...base.genre]}
 for(const [k,row] of Object.entries(draft)){
  const x={...row}
  if(x.genres){
   x.genres=[...new Set(x.genres.map(name=>{
    let genre=next.genre.find(g=>g.sample===x.sample&&normalized(g.name)===normalized(name))
    if(!genre){genre=record('genre',{name,sample:x.sample});next.genre.unshift(genre)}
    return genre.id
   }))]
  }
  next[k]=[x,...base[k]]
  if(k==='album'&&bulk)next.song=withTracks(next,x)
 }
 return validate(next)
}
export function searchPanel(k){
 return `${k==='copy'?'<section id="scan"></section><label><input type="checkbox" id="continuous"> 連続読み取り</label><div id="basket"></div>':''}<details id="music"><summary>MusicBrainz で検索</summary>
 <small>検索語を MusicBrainz に送信します。画像は Cover Art Archive 提供。著作権は各権利者に帰属します。</small>
 ${k==='artist'?'':'<input maxlength="120" placeholder="作品名" aria-label="作品名で検索" name="title">'}
 <input maxlength="120" placeholder="アーティスト名" aria-label="アーティスト名で検索" name="artist">
 ${k==='copy'?'<input maxlength="24" inputmode="numeric" name="barcode" aria-label="バーコード検索" placeholder="バーコード番号"><input maxlength="120" name="catalog" placeholder="規格品番のみで検索" aria-label="規格品番検索"><select name="media" aria-label="媒体"><option value="">すべての媒体</option><option>レコード</option><option>CD</option></select>':''}
 <button type="button" class="primary" id="lookup">検索</button>
 <button type="button" class="cancelMusic" hidden>キャンセル</button>
 <small role="status"></small>
 <input hidden class="contact" aria-label="MusicBrainz に送信する連絡先（タブ内で保持）" placeholder="送信する連絡先 URL またはメール（タブ内で保持）">
 <button type="button" class="retryMusic" hidden>再試行</button><div class="matches"></div></details>`
}
export function description(k,x){
 if(k==='artist')return join([x.type,x.country,x['life-span']?.begin&&(x.type==='Person'?'生年月日 ':'開始 ')+x['life-span'].begin,x.disambiguation])
 if(k==='album')return join([credits(x),x['first-release-date'],x['primary-type'],...(x['secondary-types']||[]),x.disambiguation])
 return join([credits(x),formats(x),x.country,x.date,x.disambiguation,labels(x),catalog(x),x.barcode,x.status])
}
export function bindSearch(panel,k,d,sample,esc,onPick,bulk){
 const out=panel.querySelector('.matches'),status=panel.querySelector('small[role]'),button=panel.querySelector('button')
 const modal=panel.closest('dialog')
 const cancel=panel.querySelector('.cancelMusic'),retry=panel.querySelector('.retryMusic')
 const contact=panel.querySelector('.contact')
 let controller,last
 const thumbs=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
   if(!isIntersecting||!target.isConnected)continue
   thumbs.unobserve(target)
   const signal=controller.signal
   artwork(k,target.dataset.id,signal).then(({photo})=>{
    if(photo&&target.isConnected&&!signal.aborted){
     const img=new Image()
     img.alt='';img.src=photo;target.append(img)
    }
   }).catch(()=>{})
  }
 },{root:modal,rootMargin:'150px'})
 const observer=new MutationObserver(()=>{
  if(!panel.isConnected||!modal.open){controller?.abort();thumbs.disconnect();observer.disconnect()}
 })
 observer.observe(modal,{childList:true,attributes:true,attributeFilter:['open']})
 function toggle(busy){
  cancel.hidden=!busy
  button.disabled=busy
  for(const el of panel.querySelectorAll('input,select'))el.disabled=busy
  for(const b of out.querySelectorAll('button'))b.disabled=busy
 }
 cancel.onclick=()=>{
  controller?.abort()
  toggle(false)
  status.textContent='検索を中止しました。'
  retry.hidden=false
 }
 retry.onclick=()=>run(last)
 async function run(fn){
  if(button.disabled)return
  if(!contact.hidden){
   const value=contact.value.trim()
   if(!/^[!-~]+$/.test(value)||!(/^https?:\/\//.test(value)&&URL.canParse(value)||/^[^@]+@[^@]+\.[^@]+$/.test(value))){
    status.textContent='連絡先の URL またはメールアドレスを入力してください。'
    return
   }
   sessionStorage.setItem('mb-contact',value)
  }
  last=fn
  retry.hidden=true
  if(!controller||controller.signal.aborted)controller=new AbortController()
  const {signal}=controller
  toggle(true)
  try{await fn(signal)}catch(e){
   if(signal.aborted)return
   if(e.message.includes('連絡先'))contact.hidden=false
   retry.hidden=false
   status.textContent=e instanceof TypeError||e instanceof SyntaxError?'通信できません。接続を確認するか、手入力で登録してください。':e.message
  }finally{if(!signal.aborted)toggle(false)}
 }
 async function search(signal,q,offset=0){
  status.textContent='検索中…'
  if(!offset){thumbs.disconnect();out.replaceChildren()}
  let data=await api(k,{q,offset},signal)
  // Some releases are indexed with a padded GTIN or expanded UPC.
  if(k==='copy'&&!offset&&!data.count&&/^barcode:\d+$/.test(q)){
   const code=q.slice(8)
   const alternate=code.length===8?expand(code):code.length===12?'0'+code:code.startsWith('0')?code.slice(1):''
   if(valid(alternate)){
    q='barcode:'+alternate
    data=await api(k,{q,offset},signal)
   }
  }
  signal.throwIfAborted()
  const rows=data[entity[k]+'s']||[]
  out.querySelector('.moreMusic')?.remove()
  for(const x of rows){
   const row=document.createElement('button')
   row.type='button'
   row.className='candidate'
   row.innerHTML=`${k==='artist'?'':'<span class="thumb">♪</span>'}<span>${esc(x.name||x.title)} ${existing(d,k,x.id)?'・登録済み':''}<small>${esc(description(k,x))}</small><small>MBID · ${esc(x.id.slice(0,8))}</small></span>`
   if(k!=='artist'){
    row.firstChild.dataset.id=x.id
    thumbs.observe(row.firstChild)
   }
   row.onclick=()=>{
    if(bulk?.pick(x))return
    const plan=planImport(k,x,d,sample)
    if(plan)onPick(plan)
   }
   out.append(row)
   if(k==='artist'&&bulk){
    const b=document.createElement('button')
    b.textContent='作品をまとめて登録'
    b.onclick=()=>bulk.artist(x)
    out.append(b)
   }
  }
  const end=offset+rows.length
  status.textContent=rows.length?end+' 件を表示中 / '+data.count+' 件':'候補がありません。別の条件で検索するか手入力してください。'
  if(rows.length&&end<data.count&&end<=9990){
   const more=document.createElement('button')
   more.type='button';more.className='moreMusic';more.textContent='さらに表示'
   more.onclick=()=>run(signal=>search(signal,q,end))
   out.append(more)
  }
 }
 button.onclick=()=>{
  bulk?.stop()
  controller?.abort()
  const inputs=Object.fromEntries([...panel.querySelectorAll('[name]')].map(i=>[i.name,i.value.trim()]))
  run(signal=>search(signal,query(k,inputs)))
 }
 if(k==='copy'){
  panel.querySelector('summary').addEventListener('click',()=>panel.classList.remove('scanned'))
  const change=document.createElement('button')
  change.type='button';change.className='changeSearch';change.textContent='作品名・規格品番で検索'
  change.onclick=()=>{panel.classList.remove('scanned');barcode.value='';panel.querySelector('[name=title]').focus()}
  out.before(change)
  const barcode=panel.querySelector('[name=barcode]')
  const other=()=>panel.querySelectorAll('[name=artist],[name=title],[name=catalog]')
  barcode.oninput=()=>{if(barcode.value)for(const input of other())input.value=''}
  for(const input of other())input.oninput=()=>{
   if(!input.value)return
   barcode.value=''
   for(const f of other())if((f.name==='catalog')!==(input.name==='catalog'))f.value=''
  }
  bulk?.connect(code=>{
   if(button.disabled)cancel.click()
   panel.classList.add('scanned')
   panel.open=true
   barcode.value=code;barcode.oninput()
   panel.querySelector('[name=media]').value=''
   button.click()
  },()=>{controller?.abort();toggle(false);out.replaceChildren();status.textContent='';barcode.value='';panel.open=false;panel.classList.remove('scanned')})
 }
 panel.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input')){e.preventDefault();button.click()}}
}
