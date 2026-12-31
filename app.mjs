import {genreEditor,initialGroups,readGenres,resolveGenres} from './album-genres.mjs'
import {artistTools} from './artist-fill.mjs'
import {backup,projectArchive,personalEdit,refresh,kinds,fresh,lifetime} from './catalogue.mjs'
import {credit,keyOf} from './batch.mjs'
import {detailsFor} from './covers.mjs'
import {register} from './registration.mjs'
import {artwork,rememberCover} from './covers.mjs'
import {liveType,liveTypes,liveOrder,liveEditor,liveDetail,reportLives} from './live.mjs'
import {readRoute,routeHash,sortFields,libraryKinds} from './routes.mjs'
import {entity,searchPanel,bindSearch} from './music.mjs'
import {detach,performer,attendance,liveDate,fields,collectionIndex,labels,record,validate,change,deletionImpact,subset,duplicate,favorites,find,title,list,stats} from './model.mjs'
import {session,hosted,login,logout,cloudAPI} from './cloud.mjs'
import {exchange} from './sync.mjs'
let checkpoint,timer,syncing=false,retries=0,syncLabel='ローカル保存',syncReason=''
import {openArchive,save,photo,demo,localValue,backupOnce,ensureCurrent,revision} from './store.mjs'
const $=s=>document.querySelector(s),main=$('main'),modal=$('#modal'),zoom=$('#zoom')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const paths={barcode:'M3 3v18M6 3v18M10 3v18M12 3v18M16 3v18M21 3v18',home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',artist:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',album:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 12a7 7 0 0 1 7-7',genre:'M3 3h9l10 10-9 9L3 12ZM8 8h.1',copy:'M4 4v16M9 4v16M14 5l6 15',live:'M4 9v6M8 5v14M12 2v20M16 7v10M20 9v6',analysis:'M4 20V9M10 20V4M16 20v-7M22 20H2',profile:'M2 4h20v16H2zM14 10h5m-5 4h3M6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 16q3-5 6 0',settings:'M3 6h8m4 0h6M3 17h3m4 0h11M11 3h4v6h-4ZM6 14h4v6H6Z',more:'M3 12h2m6 0h2m6 0h2',grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',rows:'M3 5h18M3 12h18M3 19h18',plus:'M12 3v18M3 12h18',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'}
const icon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const pages={home:'ホーム',copy:'コレクション',live:'ライブ・フェス',album:'ライブラリ',artist:'ライブラリ',settings:'設定',analysis:'集計'}
const sections=['home','copy','live','album','settings']
const btn=(a,l,c='')=>`<button type="button" data-a="${a}" class="${c}">${l}</button>`
const nav=k=>btn('go:'+k,icon(k)+'<span>'+pages[k]+'</span>',(page==='artist'?'album':page==='analysis'?'settings':page)===k?'active':'')
const scanButton=()=>btn('scanCopy',icon('barcode')+'バーコード','scanAction')
const tabs=(items,selected,prefix)=>'<div class="switchTabs">'+items.map(([v,n])=>btn(prefix+v,n,selected===v?'active':'')).join('')+'</div>'
let shelf
const heading=(l,k)=>`<div class="line"><h2>${l}</h2>${k?btn('go:'+k,'すべて見る　→','link'):''}</div>`
let all,d,sample,page='home',q={},order='',rows=false,pictures=[],current
const artists=artistTools({view:()=>d,raw:()=>all,write:saveArtistLinks,esc})
async function saveArtistLinks(next,id,background){
 if(busy||syncing||checking||$('#editor,#basket,.confirmation')&&modal.open||hosted()&&!session()||background&&editingArchive())throw Error('入力・同期の完了後に再試行してください。')
 if(next===all)return
 busy=true
 try{
  await save(next)
  all=next
  if(session()){report('変更を端末に保存 · 同期待ち');schedule()}
  if(page==='artist'&&!$('#editor'))render()
  else{d=projectArchive(subset(all,sample));if(page==='copy')shelf=collectionIndex(d)}
  if(id&&opened?.id===id&&modal.open&&!$('#editor'))showDetail('artist',id)
 }finally{busy=false}
}
const hiddenCopy=new Set(['edition','status','shop','sale','date','note','pressTitle','country','coverSource','format'])
const copyOrder=['work','performer','type','album','year','publisher','catalog','barcode','quality','price','disc','sleeve','photo','genre','style','tracklist','url']
const hiddenAlbum=new Set(['status','url','credit','links','coverSource','trackSource'])
const yen=v=>'¥'+Number(v).toLocaleString('ja-JP')
const lookups=new WeakMap()
function by(k,id){
 if(!id)return
 const rows=d[k]
 if(!lookups.has(rows))lookups.set(rows,new Map(rows.map(x=>[x.id,x])))
 return lookups.get(rows).get(id)
}
const label=(k,x)=>title(d,k,x)
function sources(x){
 const album=by('album',x.album)
 const refs=[x,x.artistRef?{discogs:x.artistRef}:null,album,by('artist',x.artist||album?.artist),...(x.artists||[]).map(id=>by('artist',id))]
 return [...new Map(refs.filter(t=>t?.discogs).map(t=>[keyOf(t.discogs),t.discogs])).values()]
}
function credits(x){
 return sources(x).map(ref=>'<small data-refkey="'+keyOf(ref)+'" class="catalogueSource">'+credit(ref)+'</small>').join('')
}
const name=(k,id)=>by(k,id)?.name||''
const art=x=>x.photo||x.photos?.[0]||by('album',x.album)?.photo||by('artist',x.artist||x.artists?.[0])?.photo
function image(src){
 if(!src)return '<span class="pic missing">'+icon('album')+'</span>'
 if(src==='gig')return '<span class="pic gig"></span>'
 if(src.startsWith('art')){let n=+src[3];return `<span class="pic art" style="background-position:${n%3*50}% ${Math.floor(n/3)*50}%"></span>`}
 return `<img class="pic" loading="lazy" src="${esc(src)}" alt="">`
}
function preview(src){return src?btn('zoom:'+ (pictures.push(src)-1),image(src),'preview'):image(src)}
const dates=x=>attendance(x).map(t=>t.replaceAll('-','.')).join(' / ')||'日程未定'
// Keep large data URLs out of list HTML and fetch the visible record only on approach.
const localPictures=new IntersectionObserver(items=>{
 for(const {target,isIntersecting} of items){
  if(!isIntersecting||!target.isConnected)continue
  const {kind,id}=target.dataset
  const row=by(kind,id)
  if(!row)continue
  const source=kind==='live'?row.photos[0]:art(row)
  if(source?.startsWith('data:image/')){
   const img=new Image()
   img.loading='lazy';img.decoding='async';img.alt='';img.src=source
   target.replaceChildren(img)
  }
  localPictures.unobserve(target)
 }
},{rootMargin:'240px'})
customElements.define('archive-photo',class extends HTMLElement{
 connectedCallback(){localPictures.observe(this)}
 disconnectedCallback(){localPictures.unobserve(this)}
})
const cardPicture=(k,x,source)=>source?.startsWith('data:image/')?
 '<archive-photo class="pic" data-kind="'+k+'" data-id="'+x.id+'"></archive-photo>':image(source)
function card(k,x){
 let body='',css='card '+k
 if(k==='live'){
  const photo=x.photos[0],people=x.artists.map(id=>name('artist',id)).join(' / ')
  if(!photo)css+=' noPhoto'
  body=`${photo?cardPicture(k,x,photo):''}<span class="caption">
   <span class="showDate">${esc(dates(x))}</span>
   <strong>${esc(x.name)}</strong><small>${esc(x.venue)}</small>
   ${page==='live'&&people?'<small class="lineup">'+esc(people)+'</small>':''}
   ${x.note&&page==='live'?'<span class="memory">'+esc(x.note)+'</span>':''}
   <span class="showMeta">${esc(liveType(x))} · ${esc(x.status)} ${x.rate?'<span class="score">'+'★'.repeat(x.rate)+'</span>':''}</span>
  </span>`
 }else{
  const album=k==='album'?x:by('album',x.album)
  const pic=artwork(k,x,album,cardPicture(k,x,art(x)))
  const who=k==='copy'?x.performer||name('artist',album?.artist):name('artist',x.artist)
  const sub=k==='artist'?x.genres.map(id=>name('genre',id)).join(' · '):k==='copy'?who:[who,x.year,x.status].filter(Boolean).join(' · ')
  const titleText=k==='copy'?x.work||album?.name||'名称を更新待ち':x.name
  const format=k==='copy'?'<span class="format">'+esc(x.type||'その他')+'</span>':''
  const extra=k==='copy'?[x.year,x.catalog,x.status==='所有中'?'':x.status].filter(Boolean).join(' · '):''
  body=`${pic}${format}<span class="caption"><strong title="${esc(titleText)}">${esc(titleText)}</strong><small title="${esc(sub)}">${esc(sub)}</small>${extra&&page!=='home'?'<small class="catalog">'+esc(extra)+'</small>':''}${x.rate?'<span class="score">★ '+x.rate+'</span>':''}</span>`
 }
 const button=btn('view:'+k+':'+x.id,body,css)
 const links=credits(x)
 return links?'<div class="linkedRecord">'+button+links+'</div>':button
}
const cards=(k,a,compact=false)=>a.length?`<div class="cards ${compact?'rows':''} ${k}">${a.map(x=>card(k,x)).join('')}</div>`:'<p class="empty">該当する記録はありません</p>'
const metrics=s=>`<div class="metrics"><div>レコード<b>${s.vinyl} 枚</b></div><div>CD<b>${s.cd} 枚</b></div><div>所有合計<b>${s.owned.length} 枚</b></div><div>購入累計<b>${yen(s.total)}</b></div></div>`
function home(){
 const s=stats(d)
 const upcoming=d.live.filter(x=>x.status==='参加予定').sort((a,b)=>(liveDate(a)||'9999').localeCompare(liveDate(b)||'9999'))
 const latest=[...s.past].sort((a,b)=>(attendance(b).at(-1)||'').localeCompare(attendance(a).at(-1)||'')).slice(0,3)
 const metric=(target,key,label,n,unit)=>btn('jump:'+target,icon(key)+'<span>'+label+'</span><b>'+n.toLocaleString('ja-JP')+'<small>'+unit+'</small></b>','metric')
 const titleRow=(label,to)=>'<div class="line"><h2>'+label+'</h2>'+btn('jump:'+to,'すべて見る →','link')+'</div>'
 const add=(kind,label)=>btn('new:'+kind,icon('plus')+label,'quickAdd')
 const next=x=>{
  const date=liveDate(x)
  return btn('view:live:'+x.id,`<span class="when">${date?date.slice(5).replace('-','/'): '未定'}<small>${date.slice(0,4)}</small></span><span class="eventBody"><strong>${esc(x.name)}</strong><small>${esc([attendance(x).length>1?dates(x):'',x.venue].filter(Boolean).join(' · '))}</small></span><span aria-hidden="true">›</span>`,'upcoming')
 }
 return `<div class="overview">${metric('vinyl','album','レコード',s.vinyl,'枚')}${metric('cd','copy','CD',s.cd,'枚')}${metric('past','live','ライブ・フェス',s.past.length,'回')}</div>
 <section class="recent">${titleRow('最近追加したコレクション','copy')}
 ${s.owned.length?cards('copy',s.owned.slice(0,6)):'<p class="empty">最初の1枚を登録しましょう。</p>'}
 <div class="quick">${add('copy','コレクションに追加')}${scanButton()}</div></section>
 <section class="nextShows">${titleRow('参加予定のライブ','upcoming')}
 ${upcoming.length?upcoming.map(next).join(''):'<small>参加予定はありません</small>'}</section>
 <section class="recentShows">${titleRow('最近参加したライブ','live')}
 ${latest.length?cards('live',latest):'<small>参加した公演を記録できます。</small>'}
 <div class="quick">${add('live','ライブ・フェスを記録')}</div></section>`
}
const opts=(a,v)=>a.map(r=>{const [id,n]=Array.isArray(r)?r:[r,r];return `<option value="${esc(id)}" ${String(id)===String(v)?'selected':''}>${esc(n)}</option>`}).join('')
const choices=k=>d[k].map(x=>[x.id,label(k,x)+(k==='album'?' / '+name('artist',x.artist):'')])
function library(){
 const k=page,live=k==='live',copy=k==='copy',lib=k==='artist'||k==='album'
 const uniq=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'))
 const years=uniq(d.live.flatMap(x=>attendance(x).map(day=>day.slice(0,4)))).reverse()
 if(copy)shelf=collectionIndex(d)
 const filters={album:{artist:choices('artist'),genres:choices('genre'),year:uniq(d.album.map(x=>x.year)).reverse(),rate:[5,4,3,2,1,0],status:fields.album.status[1]},
  live:{liveYear:years,artists:choices('artist'),venue:uniq(d.live.map(x=>x.venue)),type:[...liveTypes,...fields.live.type[1].slice(2).filter(t=>d.live.some(x=>x.type===t))],status:fields.live.status[1]},
  copy:{performer:shelf?.people,category:shelf?.categories,status:fields.copy.status[1],media:['レコード','CD','その他']},artist:{genres:choices('genre')}}[k]
 const labelsFor={media:'媒体',performer:'アーティスト',category:'ジャンル',liveYear:'参加年',artists:'アーティスト',name:'作品名',artist:'アーティスト'}
 const caption=f=>labelsFor[f]||fields[k][f]?.[0]||f
 const select=([f,values])=>`<select data-filter="${f}" aria-label="${caption(f)}"><option value="">${caption(f)}</option>${opts(values,q[f])}</select>`
 const sorts=sortFields(k)
 const sort=`<select id="order" aria-label="並べ替え"><option value="">${live?'タイムライン':'登録順'}</option>${opts(sorts.flatMap(f=>['','-'].map(p=>[p+f,(f==='name'&&!['copy','album'].includes(k)?'名前':caption(f))+(p?' ↓':' ↑')])),order)}</select>`
 let top=''
 if(lib)top=tabs([['album','アルバム'],['artist','アーティスト']],k,'go:')
 if(copy){
  const s=stats(d)
  top=`<div class="inventory"><span>所有 <b>${s.owned.length}</b> 枚</span><span>購入累計 <b title="売却済みを含み、購入予定を除く">${yen(s.total)}</b></span>${scanButton()}</div>
   <div class="shelfTabs">${tabs([['all','すべて'],['レコード','レコード'],['CD','CD']],q.media||'all','medium:')}${btn('wish','購入予定',q.status==='購入予定'?'chip active':'chip')}</div>`
 }
 if(live)top='<div class="liveTabs">'+[['all','すべて'],['参加予定','参加予定'],['参加済み','参加済み'],['フェス','フェス']].map(([id,n])=>btn('liveFilter:'+id,n,(q.status||q.type||'all')===id?'active':'')).join('')+'</div>'
 const list=Object.entries(filters)
 const placeholder=copy?'アーティスト・作品名・品番・バーコード':live?'公演名・会場・出演者・演奏曲':labels[k]+'を検索'
 const view=(key,text,on)=>btn(key,icon(key)+'<span class="sr">'+text+'</span>',on?'active':'')
 return `${top}${k==='artist'?'<section id="artistBatch" class="artistFill"></section>':''}
 <div class="finder">
  <div class="searchRow"><label>${icon('search')}<input type="search" id="search" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(q.text)}"></label>
  <div class="views">${view('grid','グリッド',!rows)}${view('rows','リスト',rows)}</div></div>
  <div class="filters">${list.slice(0,2).map(select).join('')}${sort}
  ${list.length>2?'<details '+(list.slice(2).some(([f])=>q[f])?'open':'')+'><summary>詳細条件</summary><div>'+list.slice(2).map(select).join('')+'</div></details>':''}
  ${btn('reset','リセット','link')}</div></div><section id="results"></section>`
}
function results(){
 const a=list(d,page,q,order,shelf)
 const reset=main.querySelector('.filters [data-a=reset]')
 if(reset)reset.hidden=!order&&!Object.values(q).some(Boolean)
 if(page==='live'&&a.length){
  const dir=order==='date'||!order&&q.status==='参加予定'?1:-1
  const date=x=>attendance(x).find(v=>!q.liveYear||v.startsWith(q.liveYear))||''
  if(['','date','-date'].includes(order))a.sort((x,y)=>date(x)&&date(y)?dir*date(x).localeCompare(date(y)):Number(!date(x))-Number(!date(y)))
  const groups=new Map()
  for(const row of a){
   const year=date(row).slice(0,4)||'日程未定'
   if(!groups.has(year))groups.set(year,[])
   groups.get(year).push(row)
  }
  $('#results').innerHTML=[...groups].sort(([a],[b])=>a==='日程未定'?1:b==='日程未定'?-1:dir*a.localeCompare(b)).map(([year,events])=>{
   const attended=events.filter(x=>x.status==='参加済み').length
   const planned=events.filter(x=>x.status==='参加予定').length
   return `<section class="timeline"><h2>${year} <small>${[attended?'参加 '+attended+' 回':'',planned?'予定 '+planned+' 件':'',events.length>attended+planned?'その他 '+(events.length-attended-planned)+' 件':''].filter(Boolean).join('　')}</small></h2>${cards('live',events,rows)}</section>`
  }).join('')
  return
 }
 const hint=page==='copy'&&a.length&&a.length!==d.copy.length?'　所有 '+a.filter(x=>x.status==='所有中').length+' 枚':''
 $('#results').innerHTML='<p class="resultCount">'+a.length+' 件'+hint+'</p>'+cards(page,a,rows)
}
function chart(l,a){
 const max=Math.max(...a.map(x=>x[1]),1)
 return `<section class="panel"><h3>${l}</h3>${a.map(([n,v])=>`<div class="bar"><span>${esc(n)}</span><div><i style="width:${v/max*100}%"></i></div>${v}</div>`).join('')||'データなし'}</section>`
}
function analysis(){
 const s=stats(d),n=s.vinyl+s.cd
 return metrics(s)+`<p>登録作品からの集計です。再生履歴や再生頻度は含みません。ジャンルは複数計上します。</p>
 <h2>${esc([s.genres[0]?.[0],s.decades[0]?.[0]].filter(Boolean).join(' ・ '))||'記録を追加してください'}</h2><p>作品数が最も多いジャンルと年代</p>
 <div class="split">${chart('ジャンル別作品数',s.genres)}${chart('発売年代',s.decades)}${chart('アルバム評価',s.ratings)}${chart('所有比率（%）',n?[['レコード',Math.round(s.vinyl/n*100)],['CD',100-Math.round(s.vinyl/n*100)]]:[])}${chart('年別ライブ参加回数',s.years)}${chart('出演者別の参加回数',d.artist.map(x=>[x.name,s.past.filter(y=>y.artists.includes(x.id)).length]).filter(x=>x[1]))}</div>`+reportLives(d,{esc,chart,btn,yen,cards})+heading('お気に入りアーティスト')+cards('artist',favorites(d.artist),true)
}
const hasDemo=()=>Object.keys(fields).some(k=>all[k].some(x=>x.sample))
function settings(){
 return cloudPanel()+btn('go:analysis','統計を見る','chip')+`<section class="panel"><h2>ローカル保存</h2><p>このブラウザの IndexedDB に保存しています。端末変更や履歴消去の前にバックアップしてください。画像・個人メモ・サンプルを含む暗号化されていない JSON です。</p>
 ${btn('export','JSON を保存','primary')}<label>バックアップから全件復元<input id="restore" type="file" accept=".json"></label>${btn('restore','内容を確認して復元')}</section>
 <section class="panel"><h2>架空のサンプル</h2><p>サンプルの編集内容も一括削除の対象になります。個人の記録は残ります。</p>${hasDemo()?btn('clear','サンプルを一括削除','danger'):btn('demo','サンプルを追加')}</section>`
}
function render(){
 shelf=undefined
 if(hosted()&&!session()){
  modal.close();zoom.close()
  $('aside').innerHTML=$('nav').innerHTML=$('header').innerHTML=''
  main.innerHTML='<h1>My Music Archive</h1>'+cloudPanel()
  bindCloud()
  return
 }
 d=projectArchive(subset(all,sample))
 scheduleCatalogue()
 $('aside').innerHTML=`<div class="brand"><img src="brand.png" alt="">My Music<br>Archive</div>${sections.map(nav).join('')}<footer><i></i> ローカル保存</footer>`
 $('nav').innerHTML=sections.map(nav).join('')
 $('header').innerHTML=`<h2>${pages[page]}</h2><div>${hasDemo()?btn('switch',sample?'サンプル表示中 ⇄':'自分の記録 ⇄','switch'):''}${btn('search',icon('search')+'<span class="sr">横断検索</span>','plain')}${fields[page]||page==='home'?btn('new:'+(fields[page]?page:''),icon('plus')+' 追加','primary'):''}</div>`
 main.dataset.page=page
 main.innerHTML=fields[page]?library():({home,analysis,settings})[page]()
 if(fields[page])results()
 if(page==='artist')artists.mount()
 bindCloud()
}
// The base page stays mounted beneath detail and search dialogs.
let opened=null,search=null,activeHash='',scrollTimer,pendingDetail=false
// Remember one list per library in this tab, separately for sample and personal views.
const lists={...history.state?.lists}
const listKey=()=>Number(sample)+'/'+page
history.scrollRestoration='manual'
const hashForView=()=>routeHash({page,detail:opened,q,order,rows,sample,search})
function storeView(push=false,position={}){
 clearTimeout(scrollTimer)
 scrollTimer=null
 const hash=hashForView()
 if(fields[page]&&!opened&&search===null)lists[listKey()]=hash
 const state={...(push?{}:history.state),lists,y:scrollY,top:modal.open?modal.scrollTop:0,...position}
 history[push?'pushState':'replaceState'](state,'',hash)
 activeHash=hash
}
function remember(){
 if(all&&activeHash===location.hash&&(!hosted()||session()))storeView()
}
function onScroll(){
 // A reload may capture the history entry before pagehide or the trailing timer.
 if(!scrollTimer)remember()
 clearTimeout(scrollTimer)
 scrollTimer=setTimeout(()=>{
  scrollTimer=null
  const saved=history.state
  if(saved?.y!==scrollY||saved?.top!==(modal.open?modal.scrollTop:0))remember()
 },150)
}
window.addEventListener('scroll',onScroll,{passive:true})
modal.addEventListener('scroll',onScroll,{passive:true})
window.addEventListener('pagehide',remember)
document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()})
function showRoute(waitForPull=false){
 clearTimeout(scrollTimer)
 const pos=history.state||{}
 const route=readRoute(location.hash,sample,all)
 if(hosted()&&!session()){render();return}
 zoom.close()
 modal.close()
 page=route.page
 q=route.q
 order=route.order
 rows=route.rows
 sample=route.sample&&hasDemo()
 opened=route.detail
 search=route.search
 pendingDetail=false
 if(opened&&!all[opened.kind].some(x=>x.id===opened.id&&x.sample===sample)){
  if(waitForPull&&!sample&&session())pendingDetail=true
  else{
   if(page!==opened.kind){q={};order=''}
   page=opened.kind
   opened=null
  }
 }
 render()
 if(opened&&!pendingDetail&&by(opened.kind,opened.id))showDetail(opened.kind,opened.id)
 else if(search!==null)showSearch()
 scrollTo(0,pos.y||0)
 if(modal.open)modal.scrollTop=pos.top||0
 storeView(false,{overlay:!!pos.overlay&&!!(opened||search!==null)})
}
function navigateHistory(){
 if(!all)return
 if(modal.open&&$('#editor,#basket,.confirmation')&&!confirm('入力内容を保存せずに移動しますか？')){
  storeView(true)
  return
 }
 showRoute()
}
window.addEventListener('popstate',navigateHistory)
window.addEventListener('hashchange',()=>{if(location.hash!==activeHash)navigateHistory()})
function go(k,nextSample=sample,filter){
 remember()
 sample=nextSample
 page=k;opened=null;search=null;pendingDetail=false
 const saved=readRoute(lists[listKey()]||'',sample)
 q=filter??saved.q;order=filter?'':saved.order
 rows=saved.page===page&&saved.rows
 modal.close();render();scrollTo(0,0)
 storeView(hashForView()!==activeHash,{overlay:false})
}
function detail(kind,id){
 if(opened?.kind!==kind||opened.id!==id){
  remember()
  opened={kind,id};search=null;pendingDetail=false
  storeView(true,{overlay:true,top:0})
 }
 showDetail(kind,id)
}
function closeView(){
 if($('#editor,#basket,.confirmation')&&modal.open&&!confirm('入力内容を保存せずに閉じますか？'))return
 if(opened||search!==null){
  if(history.state?.overlay){remember();modal.close();history.back();return}
  opened=null;search=null;pendingDetail=false
  storeView(false,{overlay:false,top:0})
 }
 modal.close()
}
function showSearch(){
 dialog('アーカイブを検索','<input type="search" autofocus id="global" placeholder="名前・曲名・感想など"><section id="hits"></section>')
 $('#global').value=search
 if(search)showHits()
}
function showHits(){
 $('#hits').innerHTML=libraryKinds.map(k=>{
  const a=list(d,k,{text:search});return a.length?heading(labels[k])+cards(k,a,true):''
 }).join('')||'該当なし'
}
function dialog(h,body){
 modal.innerHTML=`<div class="line"><h2>${esc(h)}</h2>${btn('close','閉じる ×','link')}</div>${body}`
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
function showDetail(k,id){
 const x=by(k,id)
 pictures=[]
 let html=`<div class="actions">${btn('new:'+k+':'+id,'編集','primary')}${btn('delete:'+k+':'+id,'削除','danger')}${k==='copy'&&x.status==='購入予定'?btn('buy:'+id,'購入済みにする'):''}</div>`
 const related=(l,j,a)=>a.length?heading(l+'（'+a.length+'）')+cards(j,a,true):''
 for(const ref of sources(x)){
  if(k==='artist'&&ref.entity==='artist'&&!Object.keys(ref.values).length){
   html+='<div class="catalogueSource">'+credit(ref)+' · #'+ref.id+' · 照合 '+new Date(ref.checked).toLocaleString('ja-JP')+'</div>'
   continue
  }
  html+='<div data-refkey="'+keyOf(ref)+'" class="catalogueSource">'+credit(ref)+' · '+(fresh(ref)?'確認済み':'再確認待ち')+' '+new Date(ref.checked).toLocaleString('ja-JP')+' '+btn('recheck:'+keyOf(ref),'再取得','link')+'</div>'
 }
 if(k==='copy')html+='<p class="copyArtist">'+esc(performer(d,x))+'</p>'
 if(k==='live')html+=liveDetail(x,d,{esc,btn,preview,cards,yen})
 if(k==='artist')html+='<section class="artistFill artistSingle"></section>'
 if(k==='artist')html+=btn('works:'+id,'作品をまとめて確認')+'<p>ライブ参加 '+list(d,'live',{artists:id,status:'参加済み'}).length+' 回</p>'
 if((k==='copy'||k==='album')&&!x.photo)html+=artwork(k,x,k==='album'?x:by('album',x.album),k==='copy'?preview(art(x)):'')
 for(const [f,[l,t='text']] of Object.entries(fields[k])){
 if(k==='live'||k==='album'&&hiddenAlbum.has(f)||k==='copy'&&(hiddenCopy.has(f)||f==='work'||f==='performer'))continue
 const v=x[f]
 if(f==='mbid'||f==='name'||!v||!String(v).length)continue
 if(t==='image'||t==='images'){html+=(t==='images'?v:[v]).map(preview).join('');continue}
 const link=u=>`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)} ↗</a>`
 const value=f==='genres'?v.map(a=>'<span class="chip">'+esc(name('genre',a))+'</span>').join(''):f==='links'?v.split('\n').filter(Boolean).map(link).join('\n'):t==='url'?link(v):t==='rate'?'★'.repeat(v):t==='number'?yen(v):typeof t==='string'&&'@*'.includes(t[0])?[v].flat().map(a=>btn('view:'+t.slice(1)+':'+a,esc(name(t.slice(1),a)),'chip')).join(''):esc(v)
 html+=`<div class="field"><small>${l}</small><article>${value}</article></div>`
 }
 if(k==='artist'){
 const match=r=>r.artist===id
 html+=related('アルバム','album',d.album.filter(match))
 if(k==='artist')html+=related('所有作品','copy',d.copy.filter(r=>r.status==='所有中'&&r.album&&match(by('album',r.album))))+related('参加履歴 · '+list(d,'live',{artists:id,status:'参加済み'}).length+' 回','live',list(d,'live',{artists:id,status:'参加済み'},'-date'))+related('参加予定','live',list(d,'live',{artists:id,status:'参加予定'},'date'))
 }
 if(k==='album'){
  // Show legacy titles without writing them into the user's or Discogs' tracklist.
  const listed=new Set(x.tracklist.split('\n').map(t=>t.trim().normalize('NFKC').toLowerCase()))
  const older=d.song.filter(r=>r.album===id&&!listed.has(r.name.trim().normalize('NFKC').toLowerCase()))
  if(older.length)html+='<div class="field"><small>'+(x.tracklist?'関連する曲':'収録曲')+'</small><article>'+older.map(r=>esc(r.name)+(r.rate>=4?' ★':'')).join('\n')+'</article></div>'
  html+=related('コレクション','copy',d.copy.filter(r=>r.album===id))
 }
 if(x.coverSource||k==='copy'&&!x.photo&&by('album',x.album)?.coverSource)html+='<small>画像提供 Cover Art Archive · 著作権は各権利者に帰属します。</small>'
 dialog(label(k,x)+(sample?' ・ サンプル':''),html)
 if(k==='artist')artists.single($('#modal .artistSingle'),x)
}
function edit(k,id,confirmed=false){
 if(sample&&!id&&!confirmed)return dialog('追加先を選択','<p>サンプルは一括削除の対象です。自分の記録は別のライブラリに保存されます。</p>'+btn('personal:'+(k||''),'自分の記録に追加','primary')+btn('practice:'+(k||''),'サンプルで試す'))
 const dep=k==='album'?'artist':null
 const searchable=!id&&entity[k]
 function connect(){
  if(!searchable)return
  bindSearch($('#music'),k,esc,d,async(entries,refs,until)=>{
   const {next,saved}=register(all,sample,entries)
   const added=next.artist.filter(a=>!a.sample&&!all.artist.some(old=>old.id===a.id)&&next.album.some(b=>b.artist===a.id)).map(a=>a.id)
   await commit(next)
   if(added.length)artists.enqueue(added)
   saved.forEach(({id,album},i)=>{
    rememberCover(id,refs[i],until)
    if(album&&album!==id)rememberCover(album,refs[i],until)
   })
   const {kind,id}=saved[0]
   if(saved.length===1)detail(kind,id)
   else go(kind)
  },sample)
 }
 if(dep&&!d[dep].length){
 dialog(labels[k]+'を追加',(searchable?searchPanel(k):'')+'<p>手入力の場合は先に'+labels[dep]+'を登録してください。</p>'+btn('practice:'+dep,labels[dep]+'を登録','primary'))
 return connect()
 }
 if(!k)return dialog('記録を追加',libraryKinds.map(j=>btn('practice:'+j,icon(j)+labels[j])).join(''))
 current=id?by(k,id):record(k,k==='album'?{sample,status:''}:{sample})
 const x=current
 let h=''
 for(const [f,[l,t='text',req]] of k==='live'?liveOrder.map(f=>[f,fields.live[f]]):k==='copy'?copyOrder.map(f=>[f,fields.copy[f]]):Object.entries(fields[k])){
 if(f==='mbid'||k==='album'&&hiddenAlbum.has(f))continue
 const v=x[f]??'',attr='name="'+f+'" '+(req?'required':'')
 let control
 if(k==='copy'&&f==='album')control='<select name="album"><option value="">紐づけなし</option>'+opts(choices('album'),v)+'</select>'
 else if(k==='album'&&f==='genres')control='<div class="albumGenres"></div>'
 else if(t==='days')control='<div id="days"></div>'
 else if(k==='live'&&f==='type')control=`<select ${attr}>${opts(t.slice(2).includes(v)?[...liveTypes,v]:liveTypes,v)}</select>`
 else if(k==='live'&&f==='status'&&v==='参加中止')control=`<div class="legacyStatus">参加中止 <button type="button" class="changeStatus">変更</button></div><select ${attr} hidden disabled>${opts(t,v)}</select>`
 else if(t==='shows')control='<div id="stages"></div><button type="button" class="newShow">＋ セットリストを追加</button>'
 else if(Array.isArray(t))control=`<select ${attr}>${opts(t,v)}</select>`
 else if(t.startsWith('@'))control=`<select ${attr}><option value="">選択してください</option>${opts(choices(t.slice(1)).filter(([a])=>a!==id),v)}</select>`
 else if(t.startsWith('*'))control=`<div class="checks">${choices(t.slice(1)).map(([a,n])=>`<label><input type="checkbox" name="${f}" value="${a}" ${v.includes(a)?'checked':''}> ${esc(n)}</label>`).join('')||(k==='live'?'':f==='genres'?'アルバムで設定したジャンルを選べます':'先に'+labels[t.slice(1)]+'を登録してください')}</div>`
 else if(t==='memo')control=`<textarea ${attr}>${esc(v)}</textarea>`
 else if(t==='rate')control=`<select ${attr}>${opts([0,1,2,3,4,5].map(n=>[n,'★'.repeat(n)||'未評価']),v)}</select>`
 else if(t.startsWith('image'))control=`<input ${attr} type="file" accept="image/jpeg,image/png,image/webp" ${t==='images'?'multiple':''}>${[v].flat().filter(Boolean).map((p,i)=>`<label>${image(p)}<input type="checkbox" name="drop${f}" value="${i}"> この画像を削除</label>`).join('')}`
 else control=`<input ${attr} type="${t==='year'?'number':t}" value="${esc(v)}">`
 if(f==='artists')control+='<div class="dateRow"><input id="performer" placeholder="未登録のアーティスト名"><button type="button" class="newArtist">追加</button></div>'
 const caption=k==='live'&&f==='shows'?'':`<b>${l}${req?' *':''}</b>`
 if(k==='copy'&&f==='genre')h+='<details class="copyExtra"'+(x.genre||x.style||x.url||x.tracklist?' open':'')+'><summary>その他の情報</summary>'
 h+=`<div class="input" data-live="${f}">${caption}${control}</div>`
 if(k==='copy'&&f==='url')h+='</details>'
 }
 dialog(labels[k]+(id?'を編集':'を追加')+(sample?' ・ サンプル':''),credits(x)+(searchable?searchPanel(k):'')+`<form id="editor"${k==='live'?' class="liveEditor"':k==='album'?' class="albumEditor"':k==='copy'?' class="copyEditor"':''}>${h}<div class="save"><button class="primary">保存する</button></div></form>`)
 connect()
 if(k==='artist'&&id){
  $('#editor').insertAdjacentHTML('beforebegin','<section class="artistFill artistSingle"></section>')
  artists.single($('#modal .artistSingle'),x,$('#editor'))
 }
 if(k==='copy'){
  const f=$('#editor').elements
  function hints(){
   const a=by('album',f.album.value||x.album)
   f.work.placeholder=a?.name||'作品名を入力'
   f.performer.placeholder=name('artist',a?.artist)||'アーティスト名を入力'
  }
  hints()
  f.album.onchange=hints
 }
 let albumDirty=false
 if(k==='album')genreEditor($('#editor .albumGenres'),d.genre,initialGroups(d.genre,x.genres),()=>{albumDirty=true})
 const collect=k==='live'?liveEditor($('#editor'),x,d,{esc,opts}):null
 for(const block of modal.querySelectorAll('.input')){
 const input=block.querySelector('input:not([type=checkbox]),textarea,select')
 if(input&&!input.closest('.albumGenres')&&block.querySelector('b'))input.setAttribute('aria-label',block.querySelector('b').textContent)
 }
 $('#editor').onsubmit=async e=>{
 e.preventDefault()
 const form=e.currentTarget,fd=new FormData(form),r={...x},base=all
 form.querySelector('.save button').disabled=true
 try{
 for(const [f,[,t='text']] of Object.entries(fields[k])){
 if(f==='mbid'||k==='copy'&&hiddenCopy.has(f)||k==='album'&&(hiddenAlbum.has(f)||f==='genres')||k==='live'&&(!liveOrder.includes(f)||f==='status'&&!fd.has(f)))continue
 if(t==='days'||t==='shows')continue
 if(t==='images'||t==='image'){
 const old=[x[f]].flat().filter((p,i)=>p&&!fd.getAll('drop'+f).includes(String(i)))
 const added=[]
 for(const file of fd.getAll(f))if(file.size)added.push(await photo(file))
 r[f]=t==='images'?old.concat(added):added[0]||old[0]||''
 }
 else r[f]=String(t).startsWith('*')?fd.getAll(f):t==='rate'?Number(fd.get(f)):fd.get(f).trim()
 }
 for(const c of form.querySelectorAll('[data-expired]'))r[c.name]=x[c.name]
 if(k==='copy'){
  if(!r.album&&!x.album&&(!r.work||!r.performer))throw Error('作品名とアーティスト名を入力してください。')
  if(duplicate(d,r)&&!confirm('同じ盤が登録済みです。別の1枚として保存しますか？'))return
 }
 if(all!==base||!form.isConnected||!modal.open)return
 if(r.coverSource&&x.photo!==r.photo)r.coverSource=''
 const additions=collect?.(r,fd)||[]
 const raw=all[k].find(t=>t.id===r.id)
 let prepared=additions.length?{...all,artist:[...all.artist,...additions]}:all
 if(albumDirty){
  prepared={...prepared,genre:[...all.genre]}
  r.genres=resolveGenres(prepared.genre,sample,readGenres(form))
 }
 let edited=personalEdit(raw,x,r)
 if(k==='artist'&&raw)edited=artists.mergeForm(form,edited)
 if(k==='copy'&&x.album&&!r.album)edited=detach(all,{...edited,album:x.album})
 const next=change(prepared,k,edited)
 await commit(next)
 if(k==='live'&&!sample&&additions.length)artists.enqueue(additions.map(a=>a.id))
 detail(k,r.id)
 }catch(err){alert(err.message)}finally{form.querySelector('.save button').disabled=false}
 }
}

let busy=false,checking=false,catalogueTimer,expires=Infinity
const cooldown=new Map()
function refsInUse(){
 return kinds.flatMap(k=>all[k].filter(x=>x.sample===sample&&x.discogs&&(x.discogs.entity!=='artist'||Object.keys(x.discogs.values).length)).map(x=>x.discogs))
}
function editingArchive(){
 return busy||syncing||document.activeElement?.matches('input,textarea,select')||!!$('#editor,#basket,.confirmation')&&modal.open||!!$('#restore')?.files.length
}
function scheduleCatalogue(){
 clearTimeout(catalogueTimer)
 const refs=refsInUse()
 expires=Infinity
 for(const ref of refs)if(fresh(ref))expires=Math.min(expires,ref.checked+lifetime)
 if(refs.length)catalogueTimer=setTimeout(checkCatalogue,Math.max(50,Math.min(5000,expires-Date.now())))
}
function checkCatalogue(){
 if(!all||!d||hosted()&&!session())return
 if(Date.now()>=expires){
  if(modal.open&&$('#editor,#basket')){
   const expired=kinds.flatMap(k=>d[k].filter(x=>x.discogs&&!fresh(x.discogs)))
   for(const x of expired){
    if(x.id===current?.id){
     for(const [f,v] of Object.entries(x.discogs.values)){
      const control=$('#editor')?.elements.namedItem(f)
      if(control&&control.value===v){
       control.value=['name','work','performer'].includes(f)?'名称を更新待ち':''
       control.dataset.expired='1'
       control.addEventListener('input',()=>delete control.dataset.expired,{once:true})
      }
     }
    }
    for(const option of modal.querySelectorAll('option')){
     const album=by('album',option.value)
     if(option.value===x.id||album?.artist===x.id)option.textContent='再確認待ち'
    }
    const form=$('.copyEditor')
    if(form){
     const a=by('album',form.elements.album.value||current?.album)
     if(a?.id===x.id)form.elements.work.placeholder='再確認待ち'
     if(a?.artist===x.id)form.elements.performer.placeholder='再確認待ち'
    }
   }
   if(expired.some(x=>x.id===current?.id))$('#modal h2').textContent='記録を編集'
   render()
  }else if($('#restore')){
   d=projectArchive(subset(all,sample))
   scheduleCatalogue()
  }else showRoute()
 }

 const due=new Set(refsInUse().filter(r=>!fresh(r)&&(cooldown.get(keyOf(r))||0)<=Date.now()).map(keyOf))
 let stale
 if(due.size){
  for(const node of (modal.open?modal:main).querySelectorAll('[data-refkey]')){
   if(!due.has(node.dataset.refkey))continue
   const rect=(node.closest('.linkedRecord')||node).getBoundingClientRect()
   if(rect.bottom>=0&&rect.top<=innerHeight&&rect.height){stale=node.dataset.refkey;break}
  }
 }
 if(stale&&!checking&&!editingArchive()&&navigator.onLine&&!document.hidden)updateCatalogue(stale,false)
 else scheduleCatalogue()
}
async function updateCatalogue(key,manual){
 if(checking||editingArchive()){if(manual)alert('保存・同期後に再試行してください。');return}
 const ref=refsInUse().find(r=>keyOf(r)===key)
 if(!ref)return
 checking=true
 const base=all,started=Date.now(),library=sample
 cooldown.set(key,started+60000)
 try{
  const {row,checked,until}=await detailsFor(ref,manual)
  if(keyOf(row)!==key)throw Error('候補が一致しません。')
  if(library!==sample||base!==all||editingArchive()||hosted()&&!session())return
  const next=refresh(all,row,checked,library)
  busy=true
  try{
   await save(next)
   all=next
   for(const k of kinds)for(const x of next[k])if(x.sample===library&&x.discogs&&keyOf(x.discogs)===key)rememberCover(x.id,row,until)
   if(session())schedule()
   if(!(modal.open&&$('#editor,#basket'))&&!document.activeElement?.matches('input,textarea,select')){remember();showRoute()}
  }finally{busy=false}
 }catch(err){if(manual)alert('更新できませんでした。'+err.message)}
 finally{checking=false;scheduleCatalogue()}
}
window.addEventListener('online',checkCatalogue)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkCatalogue()})
async function commit(next,restored=false){
 if(busy)throw Error('保存中です')
 busy=true
 try{
  await save(next,restored?null:undefined)
  if(restored){
   artists.clear()
   checkpoint=null
   for(const key of Object.keys(lists))delete lists[key]
  }
  all=next
  if(session()){report(navigator.onLine?'変更を端末に保存 · 同期待ち':'オフライン · 端末に保存済み');schedule()}
  if(!hasDemo()&&sample){
   sample=false
   q={};order=''
   storeView()
  }
  modal.close()
  render()
 }finally{busy=false}
}
modal.addEventListener('cancel',e=>{e.preventDefault();closeView()})
document.addEventListener('click',async e=>{
 const action=e.target.closest('[data-a]')?.dataset.a
 if(!action||busy)return
 const [a,k,id]=action.split(':')
 if(k==='song'||k==='genre'||k==='profile')return
 try{
 switch(a){
 case 'recheck':await updateCatalogue(k+':'+id,true);break
 case 'go':go(k);break
 case 'jump':{
  const dest={vinyl:['copy',{media:'レコード',status:'所有中'}],cd:['copy',{media:'CD',status:'所有中'}],past:['live',{status:'参加済み'}],copy:['copy',{}],upcoming:['live',{status:'参加予定'}],live:['live',{status:'参加済み'}]}[k]
  go(dest[0],sample,dest[1]);break
 }
 case 'medium':q.media=k==='all'?'':k;render();storeView();break
 case 'scanCopy':
  if(sample)dialog('追加先を選択',btn('scanOwn','自分の記録に追加','primary')+btn('scanDemo','サンプルで試す'))
  else{edit('copy');$('#scan .camera')?.click()}
  break
 case 'scanOwn':case 'scanDemo':
  if(a==='scanOwn')go('copy',false)
  edit('copy',null,true);$('#scan .camera')?.click();break
 case 'switch':go('home',!sample);break
 case 'view':detail(k,id);break
 case 'close':closeView();break
 case 'zoom':zoom.innerHTML=btn('unzoom','閉じる ×')+image(pictures[+k]);zoom.showModal();break
 case 'unzoom':zoom.close();break
 case 'personal':go('home',false);edit(k);break
 case 'practice':edit(k,null,true);break
 case 'works':{
  const artist=by('artist',k)
  edit('artist',null,true)
  $('#music').open=true
  $('#music [name=artist]').value=artist.name
  $('#lookup').click()
  break
 }
 case 'new':edit(k,id);break
 case 'delete':{
  const impact=deletionImpact(all,k,by(k,id))
  if(confirm('「'+label(k,by(k,id))+'」を削除しますか？ 元に戻せません。'+(impact?'\n'+impact:''))){
   await commit(change(all,k,by(k,id),true))
   showRoute()
  }
  break
 }
 case 'buy':
  if(!by('copy',k).type){
   alert('所有形態を選んで保存してから、購入済みにしてください。')
   edit('copy',k);break
  }
  if(!confirm('所有中に変更しますか？ 価格は編集画面から記録できます。'))return;await commit(change(all,'copy',{...all.copy.find(x=>x.id===k),status:'所有中'}));detail('copy',k);break
 case 'liveFilter':
  delete q.status;delete q.type
  if(k==='フェス')q.type=k
  else if(k!=='all')q.status=k
  order='';render();storeView();break
 case 'reset':q={};order='';render();storeView();break
 case 'grid':case 'rows':rows=a==='rows';render();storeView();break
 case 'wish':q={status:q.status==='購入予定'?'':'購入予定'};render();storeView();break
 case 'clear':if(confirm('すべてのサンプルを削除しますか？'))await commit(subset(all));break
 case 'demo':{
 const next=demo()
 for(const j in fields)next[j].push(...all[j])
 next.bio=all.bio;await commit(next);go('home',true);break
 }
 case 'sync':await syncNow();break
 case 'logout':{
  if(!confirm('この端末からログアウトします。端末の記録はオフライン用に残ります。'))return
  clearTimeout(timer)
  artists.clear()
  await logout()
  location.reload()
  break
 }
 case 'initialBackup':
 case 'export':{
 const data=a==='export'?all:await localValue('before-cloud')
 if(!data)throw Error('まだ初回同期を開始していません')
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify(backup(data))],{type:'application/json'}))
 link.download='music-archive-'+Date.now()+'.json';link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);break
 }
 case 'restore':{
 const file=$('#restore').files[0]
 if(!file)throw Error('JSON ファイルを選択してください')
 const base=all,next=validate(JSON.parse(await file.text()))
 for(const j in fields)for(const x of next[j])for(const p of [x.photo,x.ticket,...(x.photos||[])])if(p?.startsWith('data:')){
 const test=new Image();test.src=p;await test.decode()
 }
 if(base===all&&confirm(Object.keys(fields).map(j=>(j==='song'?'保存済みの曲（内部データ）':labels[j])+' '+next[j].length+'件').join(' / ')+' に全件置換します。現在のデータは失われます。続行しますか？')){
 await commit(next,true);go('home',hasDemo()&&!Object.keys(fields).some(j=>next[j].some(x=>!x.sample)))
 }
 break
 }
 case 'search':remember();search='';opened=null;storeView(true,{overlay:true,top:0});showSearch();break
 }
 }catch(err){alert(err.message)}
})
document.addEventListener('input',({target:t})=>{
 if(t.id==='search'){q.text=t.value;results();storeView()}
 if(t.id==='global'){search=t.value;showHits();storeView()}
})
document.addEventListener('change',({target:t})=>{
 if(t.dataset.filter){q[t.dataset.filter]=t.value;if(page==='copy'&&['status','media'].includes(t.dataset.filter))render();else results();storeView();if(page==='live')for(const b of document.querySelectorAll('.liveTabs button'))b.classList.toggle('active',b.dataset.a==='liveFilter:'+(q.status||q.type||'all'))}
 if(t.id==='order'){order=t.value;results();storeView()}
})
try{
 all=await openArchive()
 checkpoint=await localValue('cloud')
 if(session())syncLabel='同期準備中'
 sample=hasDemo()&&!Object.keys(fields).some(k=>all[k].some(x=>!x.sample))&&!all.bio
 showRoute(true)
 if(session())schedule(200)
 if('serviceWorker'in navigator){
  const sw=navigator.serviceWorker
  if(sw.controller)sw.addEventListener('controllerchange',()=>{
   const notice=document.createElement('p')
   notice.setAttribute('role','status')
   notice.textContent='新版があります。入力を保存してからページを再読み込みしてください。'
   main.before(notice)
  },{once:true})
  sw.register('./sw.js',{updateViaCache:'none'}).catch(console.warn)
 }
}catch(err){main.textContent='起動できません。ブラウザの保存設定を確認してください。 '+err.message}
function cloudPanel(){
 const signed=!!session()
 return `<section class="panel cloud"><h2>クラウド同期</h2><small>v25 ・ すべての端末で最新版を使用してください。</small>
 <p class="syncText"></p>
 ${signed?btn('sync','今すぐ同期','primary')+' '+btn('logout','ログアウト'):`
 <p>My Dashboard と共通の本人アカウントでログインします。初回同期前にこの端末へバックアップを作成します。サンプルは同期しません。</p>
 <form id="login"><label>メールアドレス<input name="email" type="email" autocomplete="username" required></label>
 <label>パスワード<input name="password" type="password" autocomplete="current-password" required></label>
 <button class="primary">ログインして同期</button></form>`}
 ${!hosted()||signed?btn('initialBackup','移行前の JSON を保存','link'):''}</section>`
}
function report(message,reason=''){
 syncLabel=message
 syncReason=reason
 const details=[message,reason,checkpoint?.time?'最終同期 '+new Date(checkpoint.time).toLocaleString('ja-JP'):'',
 checkpoint?.bytes!=null?'画像予約済み '+(checkpoint.bytes/1048576).toFixed(2)+' / 100 MiB':''].filter(Boolean).join(' · ')
 for(const el of document.querySelectorAll('.syncText'))el.textContent=details
 if($('footer'))$('footer').textContent=message
 if($('#syncBar')){
  $('#syncBar').hidden=!session()
  $('#syncBar').textContent=message+(reason?' · '+reason:'')
 }
}
function bindCloud(){
 report(syncLabel,syncReason)
 const form=$('#login')
 if(!form)return
 form.onsubmit=async e=>{
  e.preventDefault()
  const fd=new FormData(form)
  form.querySelector('button').disabled=true
  report('本人確認中…')
  try{
   const user=await login(fd.get('email').trim(),fd.get('password'))
   if(checkpoint&&checkpoint.uid!==user.uid){await logout();throw Error('端末の同期先が異なります')}
   report('同期準備中')
   if(hosted()&&location.hash)showRoute(true)
   else go('settings')
   schedule(0)
  }catch(e){report('ログイン失敗',e.message)}
  finally{form.querySelector('button').disabled=false}
 }
}
function schedule(ms=1200){
 clearTimeout(timer)
 if(!session())return
 timer=setTimeout(syncNow,ms)
}
function conflict(key,f,left,right,title){
 const kind=key.split(':')[0]
 const label=fields[kind]?.[f]?.[0]||(!f?'削除と変更':'自己紹介')
 const show=v=>v?.discogs||f==='discogs'?'Discogs 連携記録':v===undefined?'削除':JSON.stringify(v).slice(0,180)
 const result=prompt((title||labels[kind]||'プロフィール')+' ・ '+label+' が両方で変更されました。\n1  この端末　'+show(left)+'\n2  クラウド　'+show(right)+'\n1 または 2 を入力（キャンセルで保留）')
 if(!['1','2'].includes(result))throw Error('競合の選択を保留しました')
 return result==='1'
}
async function syncNow(){
 const user=session()
 if(!user||syncing)return
 if(!navigator.onLine){report('オフライン · 端末に保存済み');return}
 const editing=()=>busy||!!$('#editor,#basket,.confirmation')&&modal.open||!!$('#restore')?.files.length
 if(editing()){report('入力後に同期します');schedule(5000);return}
 syncing=true
 const original=all
 const guard=()=>{
  if(all!==original||editing()||session()?.uid!==user.uid)throw Error('端末の変更を保存後に再試行します')
 }
 let nextDelay=120000
 try{
  if(checkpoint&&checkpoint.uid!==user.uid)throw Error('端末の同期先が異なります')
  report('同期中…')
  await ensureCurrent()
  if(!checkpoint)await backupOnce(original)
  const api=cloudAPI(user.uid)
  const send=api.sync
  api.sync=async(rev,changes)=>{
   if(changes.length){await ensureCurrent();guard()}
   return send(rev,changes)
  }
  const result=await exchange(original,checkpoint,api,conflict,guard,checkpoint?.localRev===revision())
  guard()
  if(!checkpoint||checkpoint.localRev!==revision()||checkpoint.rev!==result.state.rev||result.changed){
   busy=true
   try{
    await save(result.changed?result.next:original,result.state)
    if(result.changed){
     all=result.next
     if(sample&&!checkpoint&&['home','settings'].includes(page)&&!opened&&search===null){
      sample=false
      storeView()
     }
     showRoute()
    }
   }finally{busy=false}
  }
  if(pendingDetail)showRoute()
  checkpoint={...result.state,localRev:revision()}
  retries=0
  report('同期済み')
 }catch(e){
  nextDelay=Math.min(120000,5000*2**Math.min(5,retries++))
  if(e.message.includes('保留'))nextDelay=0
  report('同期保留',e.message)
  if(hosted()&&!session())render()
 }finally{
  syncing=false
  if(nextDelay)schedule(nextDelay)
 }
}
window.addEventListener('online',()=>schedule(100))
window.addEventListener('offline',()=>{if(session())report('オフライン · 端末に保存済み')})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session())schedule(500)})
window.addEventListener('storage',e=>{if(e.key==='mma:auth:v1'&&(!e.newValue||!e.oldValue))location.reload()})
