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
import {detach,performer,attendance,liveDate,fields,favoriteGenres,labels,record,validate,change,deletionImpact,subset,duplicate,favorites,find,title,list,stats,profile} from './model.mjs'
import {session,hosted,login,logout,cloudAPI} from './cloud.mjs'
import {exchange} from './sync.mjs'
let checkpoint,timer,syncing=false,retries=0,syncLabel='ローカル保存',syncReason=''
import {openArchive,save,photo,demo,localValue,backupOnce,ensureCurrent,revision} from './store.mjs'
const $=s=>document.querySelector(s),main=$('main'),modal=$('#modal'),zoom=$('#zoom')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const paths={home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',artist:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',album:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 12a7 7 0 0 1 7-7',genre:'M3 3h9l10 10-9 9L3 12ZM8 8h.1',copy:'M4 4v16M9 4v16M14 5l6 15',live:'M4 9v6M8 5v14M12 2v20M16 7v10M20 9v6',analysis:'M4 20V9M10 20V4M16 20v-7M22 20H2',profile:'M2 4h20v16H2zM14 10h5m-5 4h3M6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 16q3-5 6 0',settings:'M3 6h8m4 0h6M3 17h3m4 0h11M11 3h4v6h-4ZM6 14h4v6H6Z',more:'M3 12h2m6 0h2m6 0h2',grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',rows:'M3 5h18M3 12h18M3 19h18',plus:'M12 3v18M3 12h18',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'}
const icon=k=>`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const pages={home:'ホーム',...Object.fromEntries(libraryKinds.map(k=>[k,labels[k]])),analysis:'分析',profile:'音楽プロフィール',settings:'設定・バックアップ',more:'その他'}
const btn=(a,l,c='')=>`<button type="button" data-a="${a}" class="${c}">${l}</button>`
const nav=k=>btn('go:'+k,icon(k)+pages[k],page===k?'active':'')
const heading=(l,k)=>`<div class="line"><h2>${l}</h2>${k?btn('go:'+k,'すべて見る　→','link'):''}</div>`
let all,d,sample,page='home',q={},order='',rows=false,pictures=[],current,mode=1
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
  else d=projectArchive(subset(all,sample))
  if(id&&opened?.id===id&&modal.open&&!$('#editor'))showDetail('artist',id)
 }finally{busy=false}
}
const hiddenCopy=new Set(['edition','status','shop','sale','date','note','pressTitle','country','coverSource','format'])
const copyOrder=['work','performer','type','album','year','publisher','catalog','barcode','quality','price','disc','sleeve','photo','genre','style','tracklist','url']
const hiddenAlbum=new Set(['status','url','credit','links','coverSource','trackSource'])
const allow={live:false,artist:true,album:true,song:true,genre:true,trend:true,copy:false,bio:false}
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
function card(k,x){
 const sub={album:[name('artist',x.artist),page==='home'?'':x.year,page==='home'?'':x.status].filter(Boolean).join(' · '),artist:x.genres?.map(id=>name('genre',id)).join(' · '),copy:[performer(d,x),x.type,x.year,x.catalog,x.status].filter(Boolean).join(' · '),live:[liveDate(x),x.venue,x.artists?.map(id=>name('artist',id)).join(' / ')].filter(Boolean).join(' · '),genre:name('genre',x.parent)||'大分類'}[k]
 const button=btn('view:'+k+':'+x.id,`${k==='genre'?icon('genre'):artwork(k,x,k==='album'?x:by('album',x.album),image(art(x)))}${k==='live'?'<span class="liveTag">'+esc(x.status)+' · '+esc(liveType(x))+'</span>':''}<span class="caption"><strong>${esc(label(k,x))}</strong><small>${esc(sub)}</small></span>${page!=='home'&&x.rate?'<span class="score">★ '+x.rate+'</span>':''}`,'card '+k)
 const links=credits(x)
 return links?'<div class="linkedRecord">'+button+links+'</div>':button
}
const cards=(k,a,compact=false)=>a.length?`<div class="cards ${compact?'rows':''} ${k}">${a.map(x=>card(k,x)).join('')}</div>`:'<p class="empty">該当する記録はありません</p>'
const metrics=s=>`<div class="metrics"><div>レコード<b>${s.vinyl} 枚</b></div><div>CD<b>${s.cd} 枚</b></div><div>所有合計<b>${s.owned.length} 枚</b></div><div>購入累計<b>${yen(s.total)}</b></div></div>`
function home(){
 const s=stats(d),recent=list(d,'live',{status:'参加済み'},'-date'),next=list(d,'live',{status:'参加予定'},'date'),hero=recent.find(x=>x.photos.length)
 return `<section class="hero">${image(hero?.photos[0]||'gig')}<div class="story"><div class="kicker"><i></i> ${hero?'LIVE ARCHIVE':'MY MUSIC ARCHIVE'}</div><h1>${hero?esc(hero.name):'My Music Archive'}</h1><p>${hero?esc([liveDate(hero).replaceAll('-','.'),hero.venue].filter(Boolean).join('　 /　 ')):'好きな音楽とライブの記憶を、ひとつの場所に。'}</p>${hero?btn('view:live:'+hero.id,'ライブ記録を見る　↗','white'):btn('new:artist','最初のアーティストを登録','white')}</div></section>
 ${heading('お気に入りアルバム','album')}${cards('album',favorites(d.album).slice(0,6))}
 <div class="split"><section>${heading('お気に入りアーティスト','artist')}${cards('artist',favorites(d.artist).slice(0,4),true)}</section>
 <section>${heading('今後のライブ','live')}${next.length?next.slice(0,3).map(x=>btn('view:live:'+x.id,`<b>${liveDate(x).slice(5).replace('-','/')||'未定'}<small>${liveDate(x).slice(0,4)}</small></b><span>${esc(x.name)}<small>${esc(x.venue)}</small></span>↗`,'event')).join(''):'<p>予定はありません</p>'}
 ${heading('お気に入りジャンル','genre')}${favoriteGenres(d).slice(0,6).map(g=>btn('view:genre:'+g.id,esc(g.name),'chip')).join('')||'<p>★4 以上のジャンル・作品から表示</p>'}</section></div>
 ${heading('最近追加した作品','album')}${cards('album',d.album.slice(0,6))}
 ${heading('最近のライブ記録','live')}${cards('live',recent.slice(0,3),true)}
 ${heading('コレクション','copy')}${metrics(s)}${btn('go:profile','音楽プロフィールを作成　→','primary')}`
}
const opts=(a,v)=>a.map(r=>{const [id,n]=Array.isArray(r)?r:[r,r];return `<option value="${esc(id)}" ${String(id)===String(v)?'selected':''}>${esc(n)}</option>`}).join('')
const choices=k=>d[k].map(x=>[x.id,label(k,x)+(k==='album'?' / '+name('artist',x.artist):'')])
function library(){
 const k=page,s=stats(d)
 const filters={album:{year:[...new Set(d.album.map(x=>x.year).filter(Boolean))].sort().reverse(),artist:choices('artist'),genres:choices('genre'),rate:[5,4,3,2,1,0],status:fields.album.status[1]},live:{type:[...liveTypes,...fields.live.type[1].slice(2).filter(t=>d.live.some(x=>x.type===t))],venue:[...new Set(d.live.map(x=>x.venue).filter(Boolean))].sort(),liveYear:[...new Set(d.live.flatMap(x=>attendance(x).map(day=>day.slice(0,4))).filter(Boolean))].sort().reverse(),artists:choices('artist'),status:fields.live.status[1]},copy:{media:['レコード','CD','その他'],status:fields.copy.status[1]},artist:{genres:choices('genre')}}[k]||{}
 const sorts=sortFields(k)
 const live=k==='live'
 return `${k==='copy'?metrics(s)+'<p>購入累計は売却済みを含みます。購入予定は除外します。</p>'+btn('wish','欲しい作品','chip'):k==='live'?'<div class="liveTabs">'+[['all','すべて'],['参加予定','参加予定'],['参加済み','参加済み'],['フェス','フェス']].map(([id,n])=>btn('liveFilter:'+id,n,(q.status||q.type||'all')===id?'active':'')).join('')+'</div>':''}
 ${k==='artist'?'<section id="artistBatch" class="artistFill"></section>':''}
 <div class="tools ${live?'liveTools':''}"><input type="search" id="search" placeholder="${labels[k]}を検索" value="${esc(q.text)}">
 ${live?'<details '+(q.liveYear||q.venue||q.artists||order?'open':'')+'><summary>絞り込み・並べ替え</summary><div class="tools">':''}
 ${Object.entries(filters).map(([f,a])=>`<select data-filter="${f}" aria-label="${fields[k][f]?.[0]||f}"><option value="">${fields[k][f]?.[0]||(f==='media'?'媒体':'参加年')}</option>${opts(a,q[f])}</select>`).join('')}
 <select id="order" aria-label="並べ替え"><option value="">${live?'タイムライン':'追加順'}</option>${opts(sorts.flatMap(f=>['','-'].map(p=>[p+f,(f==='name'?'名前':fields[k][f][0])+(p?' ↓':' ↑')])),order)}</select>
 ${btn('reset','リセット')}${live?'</div></details>':''}${btn('grid',icon('grid')+' グリッド',rows?'':'active')}${btn('rows',icon('rows')+' リスト',rows?'active':'')}</div><section id="results"></section>`
}
function results(){
 const a=list(d,page,q,order)
 if(page==='live'&&a.length&&['','date','-date'].includes(order)){
  const dir=order==='date'||!order&&q.status==='参加予定'?1:-1
  const date=x=>attendance(x).find(v=>!q.liveYear||v.startsWith(q.liveYear))||''
  a.sort((x,y)=>date(x)&&date(y)?dir*date(x).localeCompare(date(y)):Number(!date(x))-Number(!date(y)))
  const groups=new Map()
  for(const row of a){
   const year=date(row).slice(0,4)||'日程未定'
   if(!groups.has(year))groups.set(year,[])
   groups.get(year).push(row)
  }
  $('#results').innerHTML=[...groups].map(([year,events])=>`<section class="timeline"><h2>${year} <small>${events.length} 公演</small></h2>${cards('live',events,rows)}</section>`).join('')
  return
 }
 $('#results').innerHTML='<p>'+a.length+' 件</p>'+cards(page,a,rows)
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
function intro(){
 return `<p>★4 以上の記録とアルバムのお気に入り曲をおすすめに使用します。共有する項目を選び、文章を確認してください。</p>
 ${sample?'':`<label>自己紹介<textarea id="bio">${esc(d.bio)}</textarea></label>${btn('bio','自己紹介を保存')}`}
 <div class="panel"><select id="mode">${opts([[0,'日常会話向け'],[1,'音楽好き向け'],[2,'詳しい紹介']],mode)}</select>
 <div class="checks">${Object.entries({artist:'アーティスト',genre:'ジャンル',song:'おすすめ曲',live:'参加回数と直近の公演名',...(mode>0?{album:'作品'}:{}),...(mode===2?{trend:'年代',copy:'所有盤'}:{}),...(!sample?{bio:'自己紹介'}:{})}).map(([k,n])=>`<label><input type="checkbox" data-allow="${k}" ${allow[k]?'checked':''}> ${n}</label>`).join('')}</div>
 <p id="output"></p>${btn('copyText','文章をコピー','primary')}</div><p>価格・感想・画像は含みません。自動公開されません。</p>`
}
function updateText(){
 $('#output').textContent=(sample?'【架空サンプル】\n':'')+(profile(d,mode,{...allow,bio:!sample&&allow.bio})||'紹介できる記録がありません。')
}
const hasDemo=()=>Object.keys(fields).some(k=>all[k].some(x=>x.sample))
function settings(){
 return cloudPanel()+`<section class="panel"><h2>ローカル保存</h2><p>このブラウザの IndexedDB に保存しています。端末変更や履歴消去の前にバックアップしてください。画像・個人メモ・サンプルを含む暗号化されていない JSON です。</p>
 ${btn('export','JSON を保存','primary')}<label>バックアップから全件復元<input id="restore" type="file" accept=".json"></label>${btn('restore','内容を確認して復元')}</section>
 <section class="panel"><h2>架空のサンプル</h2><p>サンプルの編集内容も一括削除の対象になります。個人の記録は残ります。</p>${hasDemo()?btn('clear','サンプルを一括削除','danger'):btn('demo','サンプルを追加')}</section>`
}
function render(){
 if(hosted()&&!session()){
  modal.close();zoom.close()
  $('aside').innerHTML=$('nav').innerHTML=$('header').innerHTML=''
  main.innerHTML='<h1>My Music Archive</h1>'+cloudPanel()
  bindCloud()
  return
 }
 d=projectArchive(subset(all,sample))
 scheduleCatalogue()
 const sections=Object.keys(pages).filter(k=>k!=='more')
 $('aside').innerHTML=`<div class="brand"><img src="brand.png" alt="">My Music<br>Archive</div>${sections.map(k=>(k==='artist'?'<h4>LIBRARY</h4>':k==='analysis'?'<h4>PERSONAL</h4>':'')+nav(k)).join('')}<footer><i></i> ローカル保存</footer>`
 $('nav').innerHTML=['home','album','copy','live','more'].map(nav).join('')
 $('header').innerHTML=`<h2>${pages[page]}</h2><div>${hasDemo()?btn('switch',sample?'サンプル表示中 ⇄':'自分の記録 ⇄','switch'):''}${btn('search',icon('search')+'<span class="sr">横断検索</span>','plain')}${btn('new:'+(fields[page]?page:''),icon('plus')+' 追加','primary')}</div>`
 main.innerHTML=fields[page]?library():({home,analysis,profile:intro,settings,more:()=>sections.slice(1).map(nav).join('')})[page]()
 if(fields[page])results()
 if(page==='artist')artists.mount()
 if(page==='profile')updateText()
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
function go(k,nextSample=sample){
 remember()
 sample=nextSample
 page=k;opened=null;search=null;pendingDetail=false
 const saved=readRoute(lists[listKey()]||'',sample)
 q=saved.q;order=saved.order
 if(saved.page===page)rows=saved.rows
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
 const value=f==='links'?v.split('\n').filter(Boolean).map(link).join('\n'):t==='url'?link(v):t==='rate'?'★'.repeat(v):t==='number'?yen(v):typeof t==='string'&&'@*'.includes(t[0])?[v].flat().map(a=>btn('view:'+t.slice(1)+':'+a,esc(name(t.slice(1),a)),'chip')).join(''):esc(v)
 html+=`<div class="field"><small>${l}</small><article>${value}</article></div>`
 }
 if(k==='artist'||k==='genre'){
 const match=r=>k==='artist'?r.artist===id:r.genres.includes(id)
 if(k==='genre')html+=related('サブジャンル','genre',d.genre.filter(g=>g.parent===id))+related('アーティスト','artist',d.artist.filter(match))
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
 else if(t.startsWith('*'))control=`<div class="checks">${choices(t.slice(1)).map(([a,n])=>`<label><input type="checkbox" name="${f}" value="${a}" ${v.includes(a)?'checked':''}> ${esc(n)}</label>`).join('')||(k==='live'?'':'先に'+labels[t.slice(1)]+'を登録してください')}</div>`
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
 return busy||syncing||document.activeElement?.matches('input,textarea,select')||!!$('#editor,#basket,.confirmation')&&modal.open||($('#bio')&&$('#bio').value!==all.bio)||!!$('#restore')?.files.length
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
  }else if($('#bio')||$('#restore')){
   d=projectArchive(subset(all,sample))
   if($('#output'))updateText()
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
 if(k==='song')return
 try{
 switch(a){
 case 'recheck':await updateCatalogue(k+':'+id,true);break
 case 'go':go(k);break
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
 case 'liveFilter':q=k==='all'?{}:k==='フェス'?{type:k}:{status:k};order='';render();storeView();break
 case 'reset':q={};order='';render();storeView();break
 case 'grid':case 'rows':rows=a==='rows';render();storeView();break
 case 'wish':q={status:'購入予定'};render();storeView();break
 case 'bio':await commit({...all,bio:$('#bio').value});alert('保存しました');break
 case 'copyText':await navigator.clipboard.writeText($('#output').textContent);alert('コピーしました');break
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
 if(t.dataset.filter){q[t.dataset.filter]=t.value;results();storeView();if(page==='live')for(const b of document.querySelectorAll('.liveTabs button'))b.classList.toggle('active',b.dataset.a==='liveFilter:'+(q.status||q.type||'all'))}
 if(t.id==='order'){order=t.value;results();storeView()}
 if(t.dataset.allow){allow[t.dataset.allow]=t.checked;updateText()}
 if(t.id==='mode'){mode=+t.value;const bio=$('#bio')?.value;render();if($('#bio'))$('#bio').value=bio}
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
 return `<section class="panel cloud"><h2>クラウド同期</h2><small>v24 ・ すべての端末で最新版を使用してください。</small>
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
 const editing=()=>busy||!!$('#editor,#basket,.confirmation')&&modal.open||($('#bio')&&$('#bio').value!==all.bio)||!!$('#restore')?.files.length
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
