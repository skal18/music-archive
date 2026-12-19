import {record,liveStats} from './model.mjs'

export const liveOrder=['name','type','status','date','end','days','venue','city','country','artists','shows','rate','note','photos','price','goods','seat','companions','ticket','links','sets','set','best']
export function parseTracks(text){
 let encore=false
 const tracks=[]
 for(const line of text.split(/\r?\n/)){
  const title=line.trim().replace(/^\d{1,3}[.)、]\s+/,'')
  if(!title)continue
  if(/^(?:アンコール|encore)\s*\d*[:：]?$/i.test(title)){encore=true;continue}
  tracks.push({title,encore,favorite:false,song:''})
 }
 return tracks
}
const shows=x=>Object.entries(x.shows).sort((a,b)=>a[1].position-b[1].position)
const button=(cls,text)=>`<button type="button" class="${cls}">${text}</button>`
export function liveEditor(form,x,d,{esc,opts}){
 const stages=form.querySelector('#stages'),days=form.querySelector('#days'),newArtists=[]
 const performers=form.querySelector('[data-live=artists] .checks')
 const people=()=>[...d.artist,...newArtists].map(a=>[a.id,a.name])
 const songs=d.song.map(s=>[s.id,s.name+' · '+d.artist.find(a=>a.id===s.artist).name])
 function day(value){
  const row=document.createElement('div')
  row.className='dateRow'
  row.innerHTML=`<input type="date" aria-label="参加日" name="day" required value="${esc(value)}">${button('removeDay','削除')}`
  row.querySelector('button').onclick=()=>row.remove()
  days.append(row)
 }
 for(const v of x.days)day(v)
 form.querySelector('.newDay').onclick=()=>day('')
 form.querySelector('.newArtist').onclick=()=>{
  const input=form.querySelector('#performer'),name=input.value.trim()
  if(!name)return input.focus()
  let a=[...d.artist,...newArtists].find(r=>r.name===name)
  if(!a){
   a=record('artist',{name,sample:x.sample})
   newArtists.push(a)
   performers.insertAdjacentHTML('beforeend',`<label><input type="checkbox" name="artists" value="${a.id}"> ${esc(name)}（同時登録）</label>`)
   for(const select of stages.querySelectorAll('.act'))select.add(new Option(name,a.id))
  }
  form.querySelector(`[name=artists][value="${a.id}"]`).checked=true
  input.value=''
 }
 function track(container,t={}){
  const row=document.createElement('div')
  row.className='trackEdit'
  row.innerHTML=`<input class="trackName" aria-label="曲名" placeholder="曲名" value="${esc(t.title)}">
   <select class="songLink" aria-label="ライブラリから選択"><option value="">楽曲と紐づける（任意）</option>${opts(songs,t.song)}</select>
   <div class="trackActions"><label><input type="checkbox" class="enc" ${t.encore?'checked':''}> アンコール</label>
   <label><input type="checkbox" class="fav" ${t.favorite?'checked':''}> ★</label>
   ${button('up','↑')+button('down','↓')+button('removeTrack','削除')}</div>`
  const get=s=>row.querySelector(s)
  get('.songLink').onchange=e=>{
   const song=d.song.find(s=>s.id===e.target.value)
   if(song)get('.trackName').value=song.name
  }
  get('.up').onclick=()=>row.previousElementSibling?.before(row)
  get('.down').onclick=()=>row.nextElementSibling?.after(row)
  get('.removeTrack').onclick=()=>row.remove()
  container.append(row)
 }
 function stage(id,p={}){
  const box=document.createElement('section')
  box.dataset.show=id;box.className='performance'
  const first=form.querySelector('[name=artists]:checked')?.value
  box.innerHTML=`<div class="line"><strong>ステージ ${stages.children.length+1}</strong>${button('removeShow danger','削除')}</div>
   <label>アーティスト<select class="act"><option value="">公演全体</option>${opts(people(),p.artist??first)}</select></label>
   <label>出演日<input type="date" class="when" value="${esc(p.day??form.querySelector('[name=day]')?.value??form.elements.date.value)}"></label>
   <label>ステージ名<input class="stageName" value="${esc(p.stage)}"></label>
   <label>評価<select class="stageRating">${opts([0,1,2,3,4,5].map(n=>[n,'★'.repeat(n)||'未評価']),p.rate||0)}</select></label>
   <label>感想<textarea class="stageMemo">${esc(p.note)}</textarea></label>
   <strong>セットリスト</strong><div class="tracks"></div>${button('addTrack','＋ 曲を追加')}
   <label>一括入力<textarea class="paste" placeholder="1行に1曲。アンコールは「Encore」の行から"></textarea></label>
   ${button('importTracks','末尾に一括追加')}`
  const get=s=>box.querySelector(s),tracks=get('.tracks')
  get('.removeShow').onclick=()=>{
   if(!confirm('このステージと曲を編集画面から削除しますか？'))return
   box.remove()
   ;[...stages.children].forEach((v,i)=>v.querySelector('strong').textContent='ステージ '+(i+1))
  }
  get('.act').onchange=e=>{
   if(e.target.value)form.querySelector(`[name=artists][value="${e.target.value}"]`).checked=true
  }
  get('.addTrack').onclick=()=>{track(tracks);tracks.lastChild.querySelector('input').focus()}
  get('.importTracks').onclick=()=>{
   for(const t of parseTracks(get('.paste').value))track(tracks,t)
   get('.paste').value=''
  }
  for(const t of p.tracks||[])track(tracks,t)
  stages.append(box)
 }
 for(const [id,p] of shows(x))stage(id,p)
 form.querySelector('.newShow').onclick=()=>stage(crypto.randomUUID())
 return (r,fd)=>{
  if(form.querySelector('#performer').value.trim())throw Error('入力したアーティストを追加してください。')
  r.days=fd.getAll('day').sort()
  r.shows={}
  for(const [position,box] of [...stages.children].entries()){
   const val=s=>box.querySelector(s).value.trim(),artist=val('.act')
   if(artist&&!r.artists.includes(artist))throw Error('ステージのアーティストを出演者に選択してください。')
   if(val('.paste'))throw Error('一括入力の曲を末尾に追加してください。')
   const tracks=[...box.querySelectorAll('.trackEdit')].map(row=>({
    title:row.querySelector('.trackName').value.trim(),song:row.querySelector('.songLink').value,
    favorite:row.querySelector('.fav').checked,encore:row.querySelector('.enc').checked
   }))
   if(tracks.some(t=>!t.title))throw Error('空の曲に曲名を入力するか、削除してください。')
   r.shows[box.dataset.show]={position,artist,day:val('.when'),stage:val('.stageName'),rate:+val('.stageRating'),note:val('.stageMemo'),tracks}
  }
  return newArtists.filter(a=>r.artists.includes(a.id))
 }
}

export function liveDetail(x,d,{esc,btn,preview,cards,yen}){
 const artist=id=>d.artist.find(a=>a.id===id)?.name
 const hero=x.photos[0]||d.artist.find(a=>x.artists.includes(a.id)&&a.photo)?.photo
 const linked=new Set()
 const lineup=shows(x).map(([,p])=>{
  let encore=false
  const tracks=p.tracks.map((t,i)=>{
   const song=d.song.find(s=>s.id===t.song)
   if(song?.album)linked.add(song.album)
   const section=t.encore!==encore?`<h4>${t.encore?'ENCORE':'MAIN SET'}</h4>`:''
   encore=t.encore
   return section+`<div class="played"><span>${String(i+1).padStart(2,'0')}</span>${song?btn('view:song:'+song.id,esc(t.title),'link'):esc(t.title)}${t.favorite?'<em>★</em>':''}</div>`
  }).join('')
  return `<section class="performance"><small>${esc([p.day,p.stage].filter(Boolean).join(' · '))}</small><h3>${esc(artist(p.artist)||'公演全体')} <span class="score">${'★'.repeat(p.rate)}</span></h3>
   ${p.note?`<article>${esc(p.note)}</article>`:''}${tracks}</section>`
 }).join('')
 const albums=d.album.filter(a=>linked.has(a.id)||x.artists.includes(a.artist)).sort((a,b)=>Number(linked.has(b.id))-Number(linked.has(a.id)))
 return `<div class="concert">${hero?preview(hero):''}<div class="concertInfo">
  <span>${esc(x.status)}　/　${esc(x.type)}</span><h2>${esc([x.date,x.end].filter(Boolean).join(' — ')||'日程未定')}</h2>
  ${esc([x.venue,x.city,x.country].filter(Boolean).join(' · '))}
  ${x.days.length?'<small>参加日　'+x.days.map(esc).join(' / ')+'</small>':''}
  <div class="score">${'★'.repeat(x.rate)}</div></div></div>
  ${x.artists.map(id=>btn('view:artist:'+id,esc(artist(id)),'chip')).join('')}
  ${x.note?'<article>'+esc(x.note)+'</article>':''}
  ${lineup?'<h3 class="concertHeading">ステージ・セットリスト</h3>'+lineup:''}
  ${x.photos.length>1?'<h3 class="concertHeading">フォトギャラリー</h3><div class="gallery">'+x.photos.map(preview).join('')+'</div>':''}
  ${x.price||x.goods?`<p>チケット ${x.price?yen(x.price):'—'}　グッズ ${x.goods?yen(x.goods):'—'}　合計 ${yen(+x.price+ +x.goods)}</p>`:''}
  ${x.seat||x.companions||x.ticket?`<details class="private"><summary>非公開メモ・チケット</summary><p>${esc([x.seat,x.companions].filter(Boolean).join(' · '))}</p>${x.ticket?preview(x.ticket):''}</details>`:''}
  ${albums.length?'<details><summary>関連アルバム · '+albums.length+'</summary>'+cards('album',albums,true)+'</details>':''}`
}

export function reportLives(d,{esc,chart,btn,yen,cards}){
 const {years,songs,venues,top}=liveStats(d)
 return `<h2 class="concertHeading">ライブ・フェス</h2><p>参加済みの公演を初日の年で集計。複数日でも1公演です。</p>
 <div class="annual">${years.map(a=>`<div class="panel"><h3>${a.year}　${a.events} 公演</h3><small>うちフェス ${a.fests} 回</small><p>チケット ${yen(a.tickets)}<br>グッズ ${yen(a.goods)}</p><b>合計 ${yen(a.tickets+a.goods)}</b></div>`).join('')}</div>
 ${chart('会場別の参加回数',venues)}
 <h3 class="concertHeading">高評価の公演</h3>${cards('live',top,true)}
 <h3 class="concertHeading">生演奏で聴いた曲 · ${songs.length}</h3>
 ${songs.map(t=>`<div class="played">${t.favorite?'★ ':''}${t.song?btn('view:song:'+t.song,esc(t.title),'link'):esc(t.title)}<small>${esc(t.artist)} · ${t.count} 回</small></div>`).join('')||'<p>ステージに曲を追加すると表示されます。</p>'}`
}
