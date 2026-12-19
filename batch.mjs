import {albumData,artistData,copyData,description,api,artwork,integrate,normalized} from './music.mjs'
import {record,duplicate,subset} from './model.mjs'
import {scanner} from './barcode.mjs'

const known=(d,k,id)=>id&&d[k].find(x=>x.mbid&&x.mbid.toLowerCase()===id.toLowerCase())
const lead=x=>x?.['artist-credit']?.[0]?.artist
const physical=x=>['CD','レコード','7インチ','12インチ'].includes(copyData(x).type)
const editedInfo=x=>[x.format,x.country,x.year,x.edition,x.publisher,x.catalog,x.barcode].filter(Boolean).join(' / ')
const message=e=>e instanceof TypeError?'通信できません。接続を確認してください。':e.message
const labels={album:'音楽ライブラリ',wish:'欲しいもの（購入予定）',copy:'所有コレクション'}
const button=(act,name,cls='')=>`<button type="button" class="${cls}" data-task="${act}">${name}</button>`
const find=(root,key)=>root.querySelector('[data-task="'+key+'"]')
const editFields={pressTitle:'盤のタイトル',edition:'版・プレス',country:'発売国',year:'発売年',publisher:'レーベル',catalog:'規格品番',barcode:'バーコード',format:'媒体の詳細',note:'備考'}

// Build one validated unit at a time against the last successful snapshot.
export async function appendItem(base,sample,item,mode,images,signal){
 const d=subset(base,sample),draft={}
 let {group,release,changes={}}=item
 if(mode==='copy'){
  if(!release?.id||!physical(release))throw Error('CD・レコードの版を選択してください。')
  if(known(d,'copy',release.id))throw Error('この版は登録済みです。')
  if(!group){
   let gid=release['release-group']?.id
   if(!gid)gid=(await api('copy',{id:release.id},signal))['release-group']?.id
   if(!gid)throw Error('作品を特定できません。個別登録してください。')
   group=known(d,'album',gid)?{id:gid}:await api('album',{id:gid},signal)
   if(group.id!==gid)throw Error('取得した作品が一致しません。')
  }
  if(release['release-group']?.id&&release['release-group'].id!==group.id)throw Error('作品と版が一致しません。')
 }
 if(!group?.id)throw Error('作品IDがありません。')
 let album=known(d,'album',group.id)
 if(album&&mode==='album')throw Error('登録済みの作品です。')
 if(!album){
  const artist=lead(group)||lead(release)||item.artist
  if(!artist?.id||!artist.name)throw Error('アーティストを確認してください。')
  let linked=known(d,'artist',artist.id)
  if(!linked&&item.link&&artist.id===item.artist.id){
   linked=d.artist.find(x=>x.id===item.link&&!x.mbid)
   if(!linked)throw Error('アーティストの登録内容が変わりました。再検索してください。')
  }
  if(!linked){
   if(d.artist.some(a=>!a.mbid&&normalized(a.name)===normalized(artist.name)))throw Error('同名の手入力アーティストがあります。個別登録で確認してください。')
   linked=draft.artist=record('artist',{sample,...artistData(artist)})
  }
  if(d.album.some(a=>!a.mbid&&a.artist===linked.id&&normalized(a.name)===normalized(group.title)))throw Error('同名の手入力作品があります。個別登録で確認してください。')
  album=draft.album=record('album',{sample,...albumData(group),artist:linked.id})
 }
 if(mode==='wish'){
  if(d.copy.some(x=>x.album===album.id&&x.status==='購入予定'))throw Error('購入予定に登録済みです。')
  draft.copy=record('copy',{sample,album:album.id,type:'',status:'購入予定'})
 }
 if(mode==='copy'){
  const row=draft.copy=record('copy',{sample,album:album.id,...copyData(release),...changes})
  if(duplicate(d,row))throw Error('同じ版が登録済みです。')
 }
 const key=mode==='copy'?'copy':'album'
 let warning=''
 if(images&&draft[key]){
  try{Object.assign(draft[key],await artwork(key,draft[key].mbid,signal))}
  catch{warning='画像の取得に失敗（画像なしで登録）'}
 }
 signal.throwIfAborted()
 return {next:integrate(base,draft,false),warning}
}

export function batchUI({modal,esc,dialog,read,commit,sample,allow,review}){
 const data=()=>subset(read(),sample)
 const $=s=>modal.querySelector(s)
 let camera,resetSearch
 const cart=[]
 function watch(root,dispose){
  const observer=new MutationObserver(()=>{
   if(root.isConnected&&modal.open)return
   observer.disconnect();dispose()
  })
  observer.observe(modal,{childList:true,attributes:true,attributeFilter:['open']})
 }
 function connect(accept,reset){
  resetSearch=reset
  const root=$('#scan')
  camera=scanner(root,accept)
  watch(root,()=>camera.dispose())
  const box=$('#continuous')
  box.onchange=()=>{
   if(!box.checked&&cart.length&&!confirm('候補リストを破棄しますか？'))box.checked=true
   if(!box.checked)cart.length=0
   basket()
  }
 }
 function basket(note=''){
  const root=$('#basket')
  root.innerHTML=$('#continuous').checked?`<small class="success" role="status">${esc(note)}　登録候補 ${cart.length} 件</small>${button('next','次を読み取る')} ${cart.length?button('review','一覧を確認','primary'):''}`:''
  if(!root.children.length)return
  find(root,'next').onclick=()=>{resetSearch();camera.start();modal.scrollTop=0}
  if(cart.length)find(root,'review').onclick=()=>{
   if(!allow())return
   camera.stop()
   confirmList(cart,'copy',()=>basket())
  }
 }
 function pick(x){
  if(!$('#continuous')?.checked)return false
  let note
  if(!physical(x))note='CD・レコードを選択してください。'
  else if(known(data(),'copy',x.id)||cart.some(i=>i.release.id===x.id))note='この版は登録済み、または候補に追加済みです。'
  else{
   cart.push({release:x,changes:{}})
   note='✓ '+x.title+' を追加しました。'
   resetSearch()
  }
  basket(note);modal.scrollTop=0
  return true
 }
 function artist(a){
  if(!allow())return
  const id=(a.mbid||a.id).toLowerCase()
  const manual=data().artist.filter(x=>!x.mbid&&normalized(x.name)===normalized(a.name))
  let link
  if(!known(data(),'artist',id)&&manual.length){
   if(manual.length>1){alert('同名の手入力アーティストが複数あります。対象の編集画面で MusicBrainz ID を設定してください。');return}
   if(!confirm('手入力済みの「'+manual[0].name+'」に今回の作品を紐づけますか？ アーティストの記録は変更しません。'))return
   link=manual[0].id
  }
  dialog(a.name+' の作品',`<section id="editor" class="batch">
   <small>MusicBrainz · 画像提供 Cover Art Archive（各権利者に帰属）</small>
   <div class="actions"><select aria-label="作品種別" id="types"><option value="">すべての種別</option>${['アルバム','EP','シングル','ライブ盤','コンピレーション','その他'].map(t=>'<option>'+t+'</option>').join('')}</select>
   <select aria-label="並べ替え" id="sortWorks"><option>発売年順</option><option>作品名順</option></select></div>
   <div class="actions">${button('all','表示中を選択')}${button('none','選択解除')}</div>
   <div class="works"></div><small role="status"></small>${button('more','さらに表示')}
   <div class="foot"><small></small><select aria-label="登録先" id="destination">${Object.entries(labels).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select> ${button('check','確認へ','primary')}</div></section>`)
  const root=$('.batch'),list=$('.works'),status=$('.batch [role]'),more=find(root,'more'),dest=$('#destination')
  const selected=new Set(),items=new Map(),controller=new AbortController(),{signal}=controller
  const thumbs=new IntersectionObserver(entries=>{
   for(const {target,isIntersecting} of entries)if(isIntersecting&&target.isConnected){
    thumbs.unobserve(target)
    const item=items.get(target.dataset.group)
    if(item.registered?.photo?.startsWith('data:image/')){
     const img=new Image();img.src=item.registered.photo;img.alt='';target.append(img)
     continue
    }
    artwork('album',item.group.id,signal).then(({photo})=>{
     if(photo&&target.isConnected){const img=new Image();img.src=photo;img.alt='';target.append(img)}
    }).catch(()=>{})
   }
  },{root:modal})
  watch(root,()=>{controller.abort();thumbs.disconnect()})
  let offset=0,visible=[]
  function count(){
   $('.foot small').textContent=`${visible.length} 件表示 · ${selected.size} 件選択中${dest.value==='copy'?' ・ 作品ごとに版を選択':''}`
   find(root,'check').disabled=!selected.size||dest.value==='copy'&&[...selected].some(x=>!x.release)
  }
  function draw(){
   thumbs.disconnect();list.replaceChildren()
   const filter=$('#types').value,sort=$('#sortWorks').selectedIndex
   visible=[...items.values()].filter(x=>!filter||x.meta.type===filter||filter==='アルバム'&&x.group['primary-type']==='Album'||filter==='コンピレーション'&&x.group['secondary-types']?.includes('Compilation'))
   visible.sort((a,b)=>(sort?0:(a.meta.year||9999)-(b.meta.year||9999))||a.meta.name.localeCompare(b.meta.name,'ja'))
   for(const item of visible){
    const {meta,group,registered}=item
    const row=document.createElement('div')
    row.className='work'
    const disabled=dest.value==='album'&&registered||dest.value==='wish'&&item.wished
    row.innerHTML=`<label><span class="thumb">♪</span><span><b>${esc(meta.name)}</b><small>${esc([meta.year,meta.type,group.disambiguation].filter(Boolean).join(' · '))}</small><small class="${registered?'success':''}">${registered?'登録済み':'未登録'}${item.wished?' · 購入予定':''}</small></span><input type="checkbox" ${selected.has(item)?'checked':''} ${disabled?'disabled':''}></label>`
    const thumb=row.querySelector('.thumb')
    thumb.dataset.group=group.id;thumbs.observe(thumb)
    const box=row.querySelector('input')
    box.onchange=()=>{if(box.checked)selected.add(item);else selected.delete(item);draw()}
    if(dest.value==='copy'&&selected.has(item)){
     const area=document.createElement('div')
     row.append(area)
     editions(item,area)
    }
    list.append(row)
   }
   count()
  }
  function editions(item,area){
   area.innerHTML=`<small>${item.release?esc(description('copy',item.release)):'CD・レコードの版を指定してください。'}</small>${button('editions',item.release?'版を変更':'版を選ぶ')}<div></div>`
   const b=find(area,'editions'),out=area.lastChild
   let pos=0
   b.onclick=async()=>{
    b.disabled=true;b.textContent='取得中…'
    try{
     const result=await api('copy',{q:'rgid:'+item.group.id,offset:pos},signal)
     if(!area.isConnected)return
     for(const r of result.releases){
      if(!physical(r)||r['release-group']?.id&&r['release-group'].id!==item.group.id)continue
      const opt=document.createElement('button')
      opt.className='candidate';opt.disabled=!!known(data(),'copy',r.id)
      opt.textContent=description('copy',r)+' · '+r.id.slice(0,8)+(opt.disabled?' 登録済み':'')
      opt.onclick=()=>{item.release=r;item.changes={};editions(item,area);count()}
      out.append(opt)
     }
     pos+=result.releases.length
     b.hidden=!result.releases.length||pos>=result.count||pos>9990
     b.textContent='さらに版を表示'
     if(b.hidden&&!out.children.length)out.textContent='該当する盤がありません。コレクションから手入力できます。'
    }catch(e){b.textContent=message(e)+' 再試行'}
    finally{b.disabled=false}
   }
  }
  $('#types').onchange=$('#sortWorks').onchange=draw
  dest.onchange=()=>{for(const i of selected)if(dest.value==='album'&&i.registered||dest.value==='wish'&&i.wished)selected.delete(i);draw()}
  for(const key of ['all','none'])find(root,key).onclick=()=>{
   list.querySelectorAll('.work input').forEach((box,i)=>{if(key==='all'&&!box.disabled)selected.add(visible[i]);else selected.delete(visible[i])})
   draw()
  }
  find(root,'check').onclick=()=>{
   root.hidden=true
   const picked=[...selected]
   confirmList(picked,dest.value,()=>{
    selected.clear()
    for(const item of picked)selected.add(item)
    root.hidden=false;draw()
   })
  }
  more.onclick=async()=>{
   more.disabled=true;status.textContent='作品を取得中…'
   try{
    const result=await api('album',{q:'arid:'+id,offset},signal)
    if(!root.isConnected)return
    const rows=result['release-groups'],d=data()
    for(const group of rows){
     if(items.has(group.id))continue
     const registered=known(d,'album',group.id)
     items.set(group.id,{group,meta:albumData(group),artist:a,link,registered,wished:registered&&d.copy.some(x=>x.album===registered.id&&x.status==='購入予定')})
    }
    offset+=rows.length
    more.hidden=!rows.length||offset>=result.count||offset>9990
    more.textContent='さらに表示'
    status.textContent=offset?`${offset} / ${result.count} 件取得 · 読み込み済み作品を絞り込み`:'作品がありません。'
    draw()
   }catch(e){
    status.textContent=message(e)
    if(e.message.includes('連絡先')&&!root.querySelector('.contact')){
     const input=document.createElement('input')
     input.className='contact';input.placeholder='連絡先 URL またはメール'
     input.onchange=()=>{if(/^[!-~]+$/.test(input.value)&&/^(https?:\/\/|[^@]+@[^@]+\.)/.test(input.value))sessionStorage.setItem('mb-contact',input.value)}
     more.before(input)
    }
    more.textContent='再試行'
   }finally{more.disabled=false}
  }
  more.click()
 }

 function confirmList(items,mode,back){
  const root=document.createElement('section')
  root.className='batch confirmation'
  modal.append(root);modal.scrollTop=0
  const ctrl=new AbortController()
  watch(root,()=>ctrl.abort())
  root.innerHTML=`<h3>${labels[mode]}に登録</h3>
  <p>${sample?'サンプルに保存します。':''}未登録の作品・アーティストも同時登録します。既存の記録は変更しません。${mode==='copy'?'選択した版を所有中として保存します。':mode==='wish'?'実物の版は未指定の購入予定として保存します。':'実物の所有記録は作りません。'}</p>
  <label><input type="checkbox" checked> ジャケットを保存する</label><div class="summary"></div>
  <div class="foot"><small role="status"></small>${button('back','戻る')} ${button('save','登録する','primary')} ${button('stop','中止')}</div>`
  const summary=root.querySelector('.summary'),save=find(root,'save'),prev=find(root,'back'),stop=find(root,'stop'),status=root.querySelector('[role]')
  stop.hidden=true
  prev.onclick=()=>{root.remove();back();modal.scrollTop=0}
  const title=i=>mode==='copy'?i.changes?.pressTitle||i.release.title:i.group.title
  function render(){
   summary.replaceChildren()
   for(const item of items){
    const row=document.createElement('div'),r=mode==='copy'?item.release:null
    row.className='work'
    row.innerHTML=`<b>${esc(title(item))}</b><small>${esc(description(r?'copy':'album',r||item.group))}</small>${button('remove','削除','link')}`
    find(row,'remove').onclick=()=>{items.splice(items.indexOf(item),1);render()}
    if(r){
     const values={...copyData(r),...item.changes}
     if(Object.keys(item.changes).length)row.querySelector('small').textContent=editedInfo(values)
     row.insertAdjacentHTML('beforeend',`<details><summary>内容を編集</summary>${Object.entries(editFields).map(([k,l])=>`<label>${l}<input data-edit="${k}" value="${esc(values[k])}"></label>`).join('')}</details>`)
     row.oninput=e=>{
      item.changes[e.target.dataset.edit]=e.target.value.trim()
      row.querySelector('b').textContent=title(item)
      const edited={...values,...item.changes}
      row.querySelector('small').textContent=editedInfo(edited)
     }
    }
    summary.append(row)
   }
   save.disabled=!items.length
   status.textContent=items.length+' 件を確認'
  }
  render()
  save.onclick=async()=>{
   const base=read(),ok=[],failed=[],images=root.querySelector('input').checked
   let next=base
   for(const el of root.querySelectorAll('input,button'))el.disabled=true
   stop.disabled=false;stop.hidden=false;stop.onclick=()=>{ctrl.abort();root.remove();back()}
   for(const [index,item] of items.entries()){
    status.textContent=`${index+1} / ${items.length} 件を準備中 · ${title(item)}`
    try{
     if(index%5===0)await new Promise(resolve=>setTimeout(resolve,0))
     ctrl.signal.throwIfAborted()
     const result=await appendItem(next,sample,item,mode,images,ctrl.signal)
     next=result.next
     ok.push(title(item)+(result.warning?' · '+result.warning:''))
    }catch(e){failed.push({item,error:message(e)})}
    if(ctrl.signal.aborted||!root.isConnected||!modal.open)return
   }
   stop.hidden=true
   try{
    if(base!==read())throw Error('データが変更されました。再確認してください。')
    if(ok.length)await commit(next)
   }catch(e){
    for(const el of root.querySelectorAll('input,button'))el.disabled=false
    status.textContent='保存失敗 · '+message(e)
    return
   }
   dialog('登録結果',`<p>${labels[mode]} · 端末に ${ok.length} 件保存 / 失敗 ${failed.length} 件</p>
    ${failed.map(({item,error})=>`<p class="danger">${esc(title(item))} · ${esc(error)}</p>`).join('')}
    ${failed.length?button('retry','失敗した項目だけ再試行','primary'):''}
    ${mode==='copy'?button('again','次を読み取る'):''}
    ${ok.map(t=>`<small>✓ ${esc(t)}</small>`).join('')}`)
   if(failed.length)find(modal,'retry').onclick=()=>confirmList(failed.map(f=>f.item),mode,()=>{})
   if(mode==='copy')find(modal,'again').onclick=()=>review()
  }
 }
 return {connect,pick,artist,stop:()=>camera?.stop()}
}
