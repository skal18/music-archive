import {showGenres} from './album-genres.mjs'
import {fill,attribution} from './catalogue.mjs'
import {personalForm,readPersonal} from './registration.mjs'
import {thumbnail} from './covers.mjs'
import {scanner,valid,expand} from './barcode.mjs'
import {NOTICE,lookup,identifierNote} from './providers.mjs'
import {record} from './model.mjs'
import {basket,addCandidate,draftOf,enrich,credit,keyOf,kindOf,visibleRows} from './batch.mjs'
export const entity={artist:'artist',album:'master',copy:'release'}
export const normalized=s=>s.normalize('NFKC').trim().toLowerCase()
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

export function searchPanel(k){
 return `${k==='copy'?'<section id="scan"></section><label><input type="checkbox" id="continuous"> 連続読み取り</label>':''}${k==='album'||k==='copy'?'':'<small class="pendingNotice">Discogs 検索・詳細表示が利用できます。基本情報は自動入力されます。画像・ジャンル・発売国などは参照専用です。</small>'}<div id="basket"></div><details id="music"${k==='album'?' class="albumSearch" open':''}><summary>Discogs で検索・確認</summary>
 <small>${NOTICE}</small>
 ${k==='artist'?'':'<input maxlength="120" placeholder="作品名" aria-label="作品名で検索" name="title">'}
 <input maxlength="120" placeholder="アーティスト名" aria-label="アーティスト名で検索" name="artist">
 ${k==='copy'?'<input maxlength="24" inputmode="numeric" name="barcode" aria-label="バーコード検索" placeholder="バーコード番号"><input maxlength="120" name="catalog" placeholder="規格品番のみで検索" aria-label="規格品番検索"><select name="media" aria-label="媒体"><option value="">すべての媒体</option><option>レコード</option><option>CD</option></select>':''}
 <button type="button" class="primary" id="lookup">検索</button>
 <button type="button" class="cancelMusic" hidden>キャンセル</button>
 <small role="status"></small>
 <button type="button" class="retryMusic" hidden>再試行</button><button class="manual">手入力へ</button><div class="draft"></div><div class="matches"></div></details>`
}

const labels={title:'名前・作品名',artist:'アーティスト',year:'発売年',genres:'ジャンル',styles:'スタイル',tracks:'収録曲',country:'発売国',label:'レーベル',media:'媒体',catalog:'規格品番',barcode:'バーコード',profile:'プロフィール'}
export function bindSearch(panel,k,esc,archive,savePersonal,sample){
 const modal=panel.closest('dialog'),el=s=>panel.querySelector(s)
 const status=el('[role=status]'),list=el('.matches'),detail=el('.draft')
 const cancel=el('.cancelMusic'),retry=el('.retryMusic'),continuous=modal.querySelector('#continuous')
 let editorChanged=false
 const edited=()=>{editorChanged=true}
 modal.querySelector('#editor')?.addEventListener('input',edited)
 const drafts=new Map(),cache=new Map(),selected=new Set()
 const {queue,render}=basket(modal.querySelector('#basket'),esc,inspect,checkout,()=>{stop();detail.replaceChildren()})
 let until=0,active,camera,timer,previous,rows=[],args,filter='',sort='year',destination=k==='copy'?'copy':'album'
 for(const field of panel.querySelectorAll('input'))field.autocomplete='off'
 const draft=x=>{
  const id=keyOf(x)
  if(!drafts.has(id)){
   const item=draftOf(x)
   const q=args?.versions?previous:args
   item.personal={artist:q?.artist||el('[name=artist]').value.trim(),title:q?.title||'',barcode:q?.barcode||'',catalog:q?.catalog||'',type:q?.media||''}
   item.checked=until-900000
   if(q?.barcode)item.touched.add('barcode')
   if(q?.catalog)item.touched.add('catalog')
   fill(item)
   drafts.set(id,item)
  }
  return drafts.get(id)
 }
 function stop(){
  active?.abort();active=null
  if(el('.personal'))delete el('.personal').dataset.waiting
  const pending=el('.loading')
  if(pending?.textContent.startsWith('詳細取得中'))pending.textContent='詳細未取得 · 再選択で取得できます。'
  cancel.hidden=retry.hidden=true
  status.textContent=''
 }
 function clear(){
  stop();camera?.stop();clearTimeout(timer);timer=null
  until=0;drafts.clear();cache.clear();queue.clear();selected.clear();render()
  previous=args=null;rows=[];list.replaceChildren();detail.replaceChildren()
  retry.onclick=null
 }
 function closed(){if(!modal.open)dispose()}
 function dispose(){
  clear();camera?.dispose();observer.disconnect()
  modal.removeEventListener('close',closed)
  window.removeEventListener('pagehide',clear)
 }
 const observer=new MutationObserver(()=>{if(!panel.isConnected)dispose()})
 observer.observe(modal,{childList:true})
 modal.addEventListener('close',closed)
 window.addEventListener('pagehide',clear)
 cancel.onclick=stop
 el('.manual').onclick=()=>{
  stop();camera?.stop();panel.open=false
  const first=modal.querySelector('#editor input,#editor select,button[data-a^="practice:"]')
  first?.focus();first?.scrollIntoView({block:'center'})
 }
 async function request(query,done){
  const key=new URLSearchParams(query).toString()
  if(active?.key===key)return
  stop()
  if(cache.has(key))return done(cache.get(key))
  const job=active=new AbortController()
  job.key=key
  cancel.hidden=false
  status.textContent='Discogs から取得中… 手入力もできます。'
  try{
   const result=await lookup(query,job.signal,n=>status.textContent=n+'秒後に再試行します。')
   if(job!==active)return
   stop()
   until||=Date.now()+900000
   timer??=setTimeout(()=>{
    const own=detail.querySelector('.personal')
    if(own){
     own.querySelectorAll('.reference').forEach(n=>n.remove())
     own.dispatchEvent(new Event('unlink'))
    }
    clear()
    if(own)detail.append(own)
    status.textContent='候補の確認時間が終了しました。本人の入力は保存できます。'
   },900000)
   cache.set(key,result)
   if(cache.size>50)cache.delete(cache.keys().next().value)
   done(result)
  }catch(e){
   if(job!==active) return
   stop()
   if(el('.personal'))delete el('.personal').dataset.waiting
   if(el('.loading'))el('.loading').textContent='詳細未取得 · 本人の入力は保存できます。'
   status.textContent=(e instanceof TypeError?'通信を確認してください。':e.message)+' 手入力もできます。'
   retry.hidden=false
   retry.onclick=()=>request(query,done)
  }
 }
 function add(items){
  if(detail.querySelector(".personal.batch"))detail.replaceChildren()
  let count=0
  for(const x of items)if(addCandidate(queue,draft(x),destination))count++
  render()
  status.textContent=count+' 件を確認リストに追加（未保存）'+(items.length>count?' · 重複または発売盤未選択を除外':'')
 }
 function enqueue(hit){
  stop()
  const before=queue.size
  add([hit])
  if(continuous?.checked&&queue.size>before){
   detail.replaceChildren();list.replaceChildren()
   modal.scrollTop=0
   camera.start()
  }
 }
 function personal(root,items){
  const form=document.createElement('form')
  form.className='personal'
  form.innerHTML='<strong>'+(sample?'サンプル':'自分の記録')+'に登録</strong><small>自動入力した基本情報を確認してください。変更した欄は本人の入力として保持します。同名の記録は再利用します。</small>'
  if(k==='copy')form.querySelector('small').textContent='アルバムを作成せずに登録できます。'
  if(k==='album')form.querySelector('small').textContent='変更した欄は自分の入力として保存します。'
  for(const {draft,destination} of items){
   if(draft.row&&items.length>1)form.insertAdjacentHTML('beforeend','<div class="reference">'+thumbnail(draft.row)+esc(draft.row.title)+' '+credit(draft.row)+'</div>')
   const box=personalForm(draft,destination,esc,archive.genre,archive.album,archive.artist)
   form.append(box)
   showGenres(box,draft.original)
  }
  form.insertAdjacentHTML('beforeend','<small role="alert"></small><button type="submit" class="primary">'+(items.length>1?items.length+'件をまとめて':'')+'保存する</button>')
  form.addEventListener('unlink',()=>{
   for(const [i,box] of [...form.querySelectorAll('fieldset')].entries()){
    const item=items[i].draft
    showGenres(box,null)
    if(item.original)for(const c of box.querySelectorAll('[data-own]'))if(!item.touched.has(c.dataset.own))c.value=''
   }
   items=items.map(({destination})=>({destination,draft:{}}))
  })
  form.onsubmit=async e=>{
   e.preventDefault()
   const submit=form.querySelector('button[type="submit"]')
   if(submit.disabled)return
   submit.disabled=true
   try{
    const entries=[...form.querySelectorAll('fieldset')].map((box,i)=>{
     const {draft,destination}=items[i],entry=readPersonal(box,destination)
     if(['copy','wish'].includes(destination)&&draft.original?.entity==='release')entry.format=draft.autofilled?.format||''
     entry.ref=attribution(draft,entry)
     return entry
    })
    if(form.dataset.waiting&&!confirm('詳細を取得中です。現在の入力内容だけで登録しますか？'))return
    if(editorChanged&&!confirm('通常フォームにも未保存の入力があります。今回の登録欄だけを保存して閉じますか？'))return
    const otherRows=!form.classList.contains('batch')&&[...queue.values()].some(v=>v.draft!==items[0].draft)
    if(otherRows&&!confirm('この1件を保存すると、確認リストを閉じます。続けますか？'))return
    await savePersonal(entries,items.map(v=>v.draft.row),until)
   }catch(error){form.querySelector('[role=alert]').textContent=error.message}
   finally{submit.disabled=false}
  }
  root.append(form)
 }
 async function checkout(items){
  stop();camera?.stop();panel.open=true;detail.replaceChildren()
  personal(detail,items)
  const form=detail.querySelector('form')
  form.classList.add('batch')
  detail.scrollIntoView()
  const boxes=form.querySelectorAll('fieldset')
  const job=active=new AbortController()
  form.dataset.waiting='1'
  cancel.hidden=false
  let failed=0
  for(const [i,{draft:item}] of items.entries()){
   if(item.loaded)continue
   status.textContent='詳細を取得中 '+(i+1)+' / '+items.length
   const x=item.row,query={kind:kindOf(x),id:x.id}
   try{
    const key=new URLSearchParams(query).toString()
    const data=cache.get(key)||await lookup(query,job.signal)
    if(job!==active||!form.isConnected)break
    enrich(item,data);fill(item,boxes[i]);showGenres(boxes[i],item.original)
   }catch{if(job!==active)break;failed++}
  }
  delete form.dataset.waiting
  if(job===active){
   stop()
   status.textContent=failed?failed+'件の詳細を取得できません。入力内容を確認してください。':'詳細取得済み'
  }
  detail.scrollIntoView()
 }
 function inspect(item){
  const x=item.row
  if(active?.key===new URLSearchParams({kind:kindOf(x),id:x.id}).toString())return
  stop();panel.open=true
  const fields=x.entity==='artist'?['title','profile']:Object.keys(labels).filter(f=>!(k==='copy'&&['country','media'].includes(f))&&f!=='profile'&&(x.entity==='release'||!['country','label','catalog','barcode'].includes(f)))
  detail.innerHTML=`<p>一時編集 · 保存されません　${credit(x)}</p><small class="loading"></small>
    ${fields.map(f=>`<label>${labels[f]}${['tracks','profile'].includes(f)?`<textarea autocomplete="off" data-key="${f}"></textarea>`:`<input autocomplete="off" data-key="${f}">`}</label>`).join('')}
    <button class="return">候補へ戻る</button>`
  el('.draft p').className='reference'
  function summary(){
   el('.reference').innerHTML=thumbnail(x)+'<span>'+esc([x.artist,x.title,x.year,x.label,x.catalog].filter(Boolean).join(' · '))+'</span>'+credit(x)
  }
  summary()
  const dest=x.entity==='artist'?'artist':queue.get(keyOf(x))?.destination||destination
  const info=document.createElement('details')
  info.innerHTML='<summary>Discogs の詳細を確認・一時編集</summary>'
  info.append(...detail.querySelectorAll('label'))
  detail.append(info)
  if(dest!=='copy'||x.entity==='release')personal(detail,[{draft:item,destination:dest}])
  const form=detail.querySelector('form')
  const controls=[...detail.querySelectorAll('[data-key]')]
  for(const input of controls){
   const f=input.dataset.key
   input.value=x[f]||''
   input.oninput=()=>{item.edited.add(f);x[f]=input.value;render()}
  }
  el('.return').onclick=()=>{stop();detail.replaceChildren();list.scrollIntoView()}
  if(x.entity!=='artist'&&!queue.has(keyOf(x))){
   const action=document.createElement('button')
   if(x.entity==='master'&&destination==='copy'){
    action.textContent='発売盤を選ぶ'
    action.onclick=()=>{previous=args;search({kind:'copy',versions:x.id})}
   }else{
    action.textContent='確認リストに追加'
    action.onclick=()=>{enqueue(x);action.disabled=true}
   }
   detail.prepend(action)
  }
  detail.scrollIntoView({block:'start'})
  function ready(){
   if(form){delete form.dataset.waiting;fill(item,form);showGenres(form,item.original)}
   for(const input of controls)if(!item.edited.has(input.dataset.key))input.value=x[input.dataset.key]||''
   el('.loading').textContent='詳細取得済み'
   summary()
   render()
  }
  if(item.loaded)return ready()
  el('.loading').textContent='詳細取得中… 入力した項目は維持します。'
  const loading=request({kind:kindOf(x),id:x.id},data=>{enrich(item,data);ready()})
  if(form&&active)form.dataset.waiting='1'
  return loading
 }
 function show(){
  const works=!!args.works,versions=!!args.versions
  const visible=works?visibleRows(rows,filter,sort):rows
  list.replaceChildren()
  function button(parent,css,label,fn){
   const b=document.createElement('button')
   b.className=css;b.textContent=label;b.onclick=fn;parent.append(b)
   return b
  }
  function menu(name,items,value,change){
   const select=document.createElement('select')
   select.setAttribute('aria-label',name)
   for(const [id,label] of items)select.add(new Option(label,id))
   select.value=value;select.onchange=()=>{change(select.value);show()}
   list.append(select)
  }
  if(versions&&previous)button(list,'backWorks','作品に戻る',()=>{destination=previous.works?'copy':'album';search(previous)})
  if(works){
   menu('種別',[['','すべて'],['Album','アルバム'],['EP','EP'],['Single','シングル'],['Live','ライブ'],['Comp','コンピレーション']],filter,v=>filter=v)
   menu('順序',[['year','発売年順'],['title','作品名順']],sort,v=>sort=v)
   menu('登録先',[['album','ライブラリ'],['wish','欲しいもの'],['copy','所有盤']],destination,v=>{destination=v;selected.clear()})
   button(list,'all','表示中を選択',()=>{for(const x of visible)if(destination!=='copy'||x.entity==='release'){draft(x);selected.add(keyOf(x))}show()})
   button(list,'none','選択解除',()=>{selected.clear();show()})
   button(list,'collect','選択を確認リストへ ('+selected.size+')',()=>{
    stop();add([...selected].map(id=>drafts.get(id).row));selected.clear();show()
   }).disabled=!selected.size
  }
  if(!visible.length)status.textContent='候補がありません。条件を変えるか手入力へ進んでください。'
  for(const hit of visible){
   const div=document.createElement('div'),id=keyOf(hit)
   div.className='result'
   list.append(div)
   if(works){
    const box=document.createElement('input')
    box.type='checkbox';box.checked=selected.has(id);box.setAttribute('aria-label',hit.title)
    box.disabled=destination==='copy'&&hit.entity!=='release'
    box.onchange=()=>{draft(hit);box.checked?selected.add(id):selected.delete(id);show()}
    div.append(box)
   }
   const note=identifierNote(args,[hit.catalog],hit.barcodes)
   const name=hit.title.split(' - ').at(-1)
   const known=hit.entity==='release'?archive.copy.some(r=>r.discogs?.entity==='release'&&r.discogs.id===hit.id):archive[hit.entity==='artist'?'artist':'album'].some(r=>normalized(r.name)===normalized(name))
   const b=button(div,'candidate','',()=>inspect(draft(hit)))
   b.innerHTML=`<span>${esc(hit.title)}<small>${esc([hit.info,note,known?(hit.entity==='release'?'登録済み':'同名登録あり'):''].filter(Boolean).join(' · '))}</small></span>`
   b.insertAdjacentHTML('afterbegin',thumbnail(hit))
   div.insertAdjacentHTML('beforeend',credit(hit))
   if(hit.entity==='artist')button(div,'works','作品をまとめて確認',()=>{selected.clear();destination='album';search({kind:'album',works:hit.id})})
   if(hit.entity==='master')button(div,'versions','発売盤を選ぶ',()=>{previous=args;if(destination!=='copy')selected.clear();destination='copy';search({kind:'copy',versions:hit.id})})
   if(!works&&hit.entity!=='artist')button(div,'add','確認リストに追加',()=>enqueue(hit))
  }
  const page=Number(args.page||1)
  if(page>1)button(list,'prev','前へ',()=>search({...args,page:page-1}))
  if(rows.length===10&&page<1000)button(list,'next','次へ',()=>search({...args,page:page+1}))
 }
 function search(query){
  panel.open=true
  detail.replaceChildren();list.replaceChildren()
  request(query,data=>{
   args=query;rows=data;show()
   if(!detail.childElementCount)status.scrollIntoView({block:'nearest'})
  })
 }
 function submit(){
  const query={kind:k}
  for(const input of panel.querySelectorAll('[name]'))if(input.value.trim())query[input.name]=input.value.trim()
  if(query.barcode){
   const code=query.barcode.replace(/[\s-]/g,'')
   query.barcode=!valid(code)&&valid(expand(code))?expand(code):code
  }
  selected.clear();filter='';previous=null
  destination=k==='copy'?'copy':'album'
  if(!query.title&&!query.artist&&!query.catalog&&!query.barcode){stop();status.textContent='検索条件を入力してください。';return}
  search(query)
 }
 const own=document.createElement('button')
 own.type='button';own.textContent='検索条件から登録'
 own.onclick=()=>{
  stop();camera?.stop();detail.replaceChildren()
  const value=n=>el('[name='+n+']')?.value.trim()||''
  const draft={personal:{artist:value('artist'),title:value('title'),type:value('media'),barcode:value('barcode'),catalog:value('catalog')}}
  personal(detail,[{draft,destination:k}])
  detail.scrollIntoView()
 }
 el('.manual').after(own)
 for(const input of panel.querySelectorAll('[name]'))input.addEventListener('input',()=>{
  stop();detail.replaceChildren();list.replaceChildren()
 })
 el('#lookup').onclick=submit
 panel.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.name){e.preventDefault();submit()}}
 if(continuous)camera=scanner(modal.querySelector('#scan'),code=>{
  for(const input of panel.querySelectorAll('[name]'))input.value=input.name==='barcode'?code:''
  submit()
 })
}
