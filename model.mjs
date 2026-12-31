import {validSource,display} from './catalogue.mjs'
export const labels={artist:'アーティスト',album:'アルバム',song:'楽曲',genre:'ジャンル',copy:'コレクション',live:'ライブ'}
const rate=['評価','rate'],genres=['ジャンル','*genre'],note=['感想','memo'],url=['外部リンク','url'],artist=['アーティスト','@artist',true],album=['収録作品','@album',true],price=['購入価格（円）','number'],photo=['写真','image'],name=['名前','text',true]
export const fields={
 artist:{name,photo:['アーティスト画像','image'],country:['出身国'],era:['活動年代'],genres,rate:['お気に入り度','rate'],why:['好きになったきっかけ','memo'],note,url},
 album:{name:['作品名','text',true],artist,photo:['ジャケット','image'],year:['発売年','year'],genres,type:['作品種別',['アルバム','EP','シングル','ライブ盤','ベスト盤','その他']],rate,status:['試聴状況',['聴いた','聴きたい']],tracks:['お気に入り曲','memo'],note,url},
 song:{name:['曲名','text',true],artist,album:['収録アルバム','@album'],rate:['お気に入り度','rate'],genres,mood:['場面・気分'],note,url},
 genre:{name,parent:['大分類','@genre'],rate:['お気に入り度','rate']},
 copy:{album:['アルバム（任意）','@album'],type:['所有形態',['LP','EP','7インチ','12インチ','CD','その他']],edition:['版・プレス'],status:['所有状況',['所有中','購入予定','売却済み']],quality:['購入時',['未設定','新品','中古']],disc:['盤面の状態'],sleeve:['ジャケットの状態'],price,date:['購入日','date'],shop:['購入店舗'],photo,sale:['売却価格（円）','number'],note:['備考','memo']},
 live:{name:['公演名・ツアー名','text',true],date:['参加日','date'],artists:['アーティスト','*artist'],venue:['会場'],city:['都市'],type:['区分',['単独公演','フェス','対バン','その他']],status:['参加状況',['参加済み','参加予定']],price:['チケット代（円）','number'],rate,note,set:['セットリスト（自由記入）','memo'],best:['印象に残った曲'],photos:['ライブ写真','images'],ticket:['チケット画像','image'],sets:['出演者別の記録','sets']}
}
const mbid=['MusicBrainz ID'],links=['追加の外部リンク（1行に1件）','memo']
const extra={
 live:{end:['最終日','date'],days:['参加日','days'],country:['国'],goods:['グッズ代（円）','number'],seat:['座席・整理番号'],companions:['一緒に参加した人'],links:['関連リンク（1行に1件）','memo'],shows:['ステージ・セットリスト','shows']},
 artist:{begin:['活動開始年','year'],kind:['アーティスト種別'],subgenres:['サブジャンル'],links,mbid},
 album:{tracklist:['収録曲（1行に1曲）','memo'],credit:['アーティスト表記'],links,mbid,coverSource:['画像出典','url'],trackSource:['収録曲の版','url']},
 copy:{pressTitle:['盤のタイトル'],country:['発売国'],year:['発売年','year'],publisher:['レーベル'],catalog:['規格品番'],barcode:['バーコード'],format:['媒体の詳細'],mbid,coverSource:['画像出典','url']}
}
for(const [k,more] of Object.entries(extra))Object.assign(fields[k],more)
// Optional on v22 records. Do not migrate old rows just by viewing them.
export const copyFields={work:['作品名'],performer:['アーティスト名'],genre:['ジャンル'],style:['サブジャンル'],tracklist:['収録曲（1行1曲）','memo'],url:['外部リンク','url']}
Object.assign(fields.copy,copyFields)
fields.album.type[1].push('コンピレーション','')
fields.album.status[1].push('')
fields.copy.type[1].push('レコード','')
export const empty=()=>({version:1,bio:'',...Object.fromEntries(Object.keys(fields).map(k=>[k,[]]))})
export function record(k,values={}){
 const x={id:crypto.randomUUID(),sample:false}
 for(const [f,[,t='text']] of Object.entries(fields[k]))x[f]=Array.isArray(t)?t[0]:t.startsWith('*')||t==='images'?[]:t==='sets'||t==='shows'?{}:t==='days'?[]:t==='rate'?0:''
 return Object.assign(x,values)
}
export function validate(d){
 const check=(v,msg='形式が不正です')=>{if(!v)throw Error(msg)}
 const str=v=>typeof v==='string'&&v.length<=20000
 check(d.version===1&&str(d.bio)&&Object.keys(d).length===8)
 const ids=new Set()
 for(const [k,s] of Object.entries(fields)){
  const seen=new Set()
  check(Array.isArray(d[k]))
  for(const x of d[k]){
   check(typeof x.id==='string'&&/^[a-z0-9-]{1,60}$/i.test(x.id)&&!ids.has(x.id)&&typeof x.sample==='boolean')
   ids.add(x.id)
   for(const f of Object.keys(extra[k]||{}))if(!Object.hasOwn(x,f))x[f]=f==='shows'?{}:f==='days'?[]:''
   const linked=Object.hasOwn(x,'discogs')
   if(linked)check(validSource(k,x.discogs),'Discogs の登録情報を確認してください。')
   const second=k==='artist'&&Object.hasOwn(x,'artistRef')
   if(second)check(x.discogs&&x.discogs.entity!=='artist'&&validSource('artist',x.artistRef)&&x.artistRef.entity==='artist'&&!Object.keys(x.artistRef.values).length,'アーティストの取得元を確認してください。')
   const history=k==='song'?['formerArtist','formerAlbum','albumFavorite'].filter(f=>Object.hasOwn(x,f)):[]
   for(const f of history)check(f==='albumFavorite'?x[f]===true&&!x.album:str(x[f])&&!x[f==='formerArtist'?'artist':'album'])
   const missing=k==='copy'?Object.keys(copyFields).filter(f=>!Object.hasOwn(x,f)).length:0
   check(Object.keys(x).length+missing===Object.keys(s).length+2+Number(linked)+Number(second)+history.length)
   if(x.mbid){
    check(typeof x.mbid==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x.mbid),'MusicBrainz ID を確認してください')
    const key=x.sample+x.mbid.toLowerCase()
    check(!seen.has(key),'同じ MusicBrainz ID が登録済みです')
    seen.add(key)
   }
   for(const [f,[l,t='text',required]] of Object.entries(s)){
    if(k==='copy'&&Object.hasOwn(copyFields,f)&&!Object.hasOwn(x,f))continue
    const v=x[f],err=k==='song'&&['artist','album','genres'].includes(f)?'保存済みの曲「'+x.name+'」との関連を維持できません。参照先の削除や変更はできません。':labels[k]+'「'+l+'」を確認してください。関連する記録が残っている場合は先に変更してください。'
    const pic=p=>typeof p==='string'&&((x.sample&&/^(art[0-8]|gig)$/.test(p))||(/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+=*$/i.test(p)&&p.length<12000000))
    if(required&&!(k==='song'&&f==='artist'&&x.artist===''&&history.includes('formerArtist')&&!x.album))check(Array.isArray(v)?v.length:str(v)&&v.trim(),err)
    if(Array.isArray(t))check(t.includes(v)||k==='live'&&f==='status'&&v==='参加中止',err)
    else if('@*'.includes(t[0])){
     const a=t.startsWith('*')?v:v===''?[]:[v]
     check(Array.isArray(a)&&new Set(a).size===a.length&&a.every(id=>d[t.slice(1)].some(r=>r.id===id&&r.sample===x.sample)),err)
    }else if(t==='sets')check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.entries(v).every(([id,n])=>x.artists.includes(id)&&str(n)),err)
    else if(t==='days')check(Array.isArray(v)&&new Set(v).size===v.length&&v.every(day=>inRange(x,day)),err)
    else if(t==='shows'){
     check(v&&typeof v==='object'&&!Array.isArray(v),err)
     for(const [id,p] of Object.entries(v)){
      check(/^[a-z0-9-]{1,60}$/i.test(id)&&p&&Object.keys(p).length===7&&Number.isSafeInteger(p.position),err)
      check((p.artist===''||x.artists.includes(p.artist))&&str(p.stage)&&str(p.note)&&Number.isInteger(p.rate)&&p.rate>=0&&p.rate<=5,err)
      check(p.day===''||inRange(x,p.day)&&(!x.days.length||x.days.includes(p.day)),'セットリストの参加日を確認してください。')
      check(Array.isArray(p.tracks)&&p.tracks.every(r=>r&&Object.keys(r).length===4&&str(r.title)&&r.title.trim()&&typeof r.favorite==='boolean'&&typeof r.encore==='boolean'&&(r.song===''||d.song.some(y=>y.sample===x.sample&&y.id===r.song))),err)
     }
    }
    else if(t==='rate')check(Number.isInteger(v)&&v>=0&&v<=5,err)
    else if(t==='images')check(Array.isArray(v)&&v.every(pic),err)
    else if(t==='image')check(v===''||pic(v),err)
    else{
     check(str(v),err)
     if(f==='links')check(v.split('\n').every(u=>!u||(/^https?:\/\//i.test(u)&&URL.canParse(u))),err)
     if(v&&t==='url')check(/^https?:\/\//i.test(v)&&URL.canParse(v),err)
     if(v&&t==='year')check(/^[1-9]\d{3}$/.test(v),err)
     if(v&&t==='number')check(/^\d{1,12}$/.test(v),err)
     if(v&&t==='date')check(/^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(Date.parse(v))&&new Date(v).toISOString().startsWith(v),err)
    }
   }
   if(k==='live')check(!x.end||x.date&&x.date<=x.end,'最終日は初日以降の日付を指定してください。')
   if(k==='copy'&&!x.album)check(x.work?.trim()&&x.performer?.trim(),'作品名とアーティスト名を入力するか、アルバムを選んでください。')
   if(k==='song'&&x.album)check(d.album.find(a=>a.id===x.album).artist===x.artist,'楽曲とアルバムのアーティストが異なります')
   if(k==='genre'&&x.parent)check(!d.genre.find(g=>g.id===x.parent).parent,'ジャンルは大分類とサブジャンルの2階層です')
  }
 }
 return d
}
const trackKey=s=>s.trim().normalize('NFKC').toLowerCase()
const favoriteTitles=x=>x.tracks.split('\n').map(t=>t.trim()).filter(Boolean)
export function deletionImpact(d,k,x){
 if(!['album','artist'].includes(k))return ''
 if(k==='artist'){
  const albums=d.album.filter(a=>a.artist===x.id).length
  const events=d.live.filter(l=>l.artists.includes(x.id)||Object.hasOwn(l.sets,x.id)||Object.values(l.shows).some(p=>p.artist===x.id)).length
  if(albums||events)throw Error('アルバム '+albums+'件、ライブ・フェス '+events+'件から参照されているため削除できません。')
 }
 const count=d.song.filter(s=>s[k]===x.id).length
 const notes=[]
 if(count)notes.push('保存済みの曲 '+count+'件は関連だけを解除し、曲名・評価・感想を残します。')
 if(k==='album'){
  const copies=d.copy.filter(c=>c.album===x.id).length
  if(copies)notes.push('所有盤・購入予定 '+copies+'件は独立した記録として残します。')
  if(favoriteTitles(x).length)notes.push('お気に入り曲は内部記録に残します。')
 }
 if(notes.length)notes.push('ライブとセットリストは変更しません。')
 return notes.join('\n')
}
function releaseSongs(d,k,x){
 // Do not convert a timed API title to a permanent personal name.
 const former=Object.hasOwn(x.discogs?.values||{},'name')?'':x.name
 const favorites=new Map(k==='album'?favoriteTitles(x).map(t=>[trackKey(t),t]):[])
 const songs=d.song.map(s=>{
  if(s[k]!==x.id)return s
  if(k==='artist')return {...s,artist:'',formerArtist:former}
  const favorite=favorites.delete(trackKey(s.name))
  return {...s,album:'',formerAlbum:former,...(favorite?{albumFavorite:true}:{})}
 })
 // Free-form album favorites may have no corresponding archived song.
 for(const name of favorites.values())songs.push(record('song',{name,artist:x.artist,sample:x.sample,formerAlbum:former,albumFavorite:true}))
 return songs
}
export function change(d,k,x,remove=false){
 const a=d[k].filter(r=>r.id!==x.id)
 if(!remove)a.splice(Math.max(0,d[k].findIndex(r=>r.id===x.id)),0,x)
 if(remove&&['album','artist'].includes(k)){
  const raw=find(d,k,x.id)
  if(!raw)throw Error('削除対象が見つかりません。')
  deletionImpact(d,k,raw)
  const copy=k==='album'?d.copy.map(c=>c.album===raw.id?detach(d,c):c):d.copy
  return validate({...d,[k]:a,copy,song:releaseSongs(d,k,raw)})
 }
 return validate({...d,[k]:a})
}
export function subset(d,sample=false){
 return {...d,...Object.fromEntries(Object.keys(fields).map(k=>[k,d[k].filter(x=>x.sample===sample)]))}
}
// Only copy raw personal values. Inherited API fields keep a timed snapshot.
export function detach(d,c){
 const album=find(d,'album',c.album)
 if(!album)return c
 const artist=find(d,'artist',album.artist)
 const out={...c,album:''}
 if(!out.url&&album.url&&/^https:\/\/(?:www\.)?discogs\.com\/(?:[a-z]{2}\/)?(?:master|release)\/[1-9]/i.test(album.url)&&!c.discogs)out.url=album.url
 const ref=c.discogs||album.discogs||(!c.performer&&artist.discogs?.values.name!==undefined?artist.discogs:null)
 if(ref)out.discogs={...ref,values:c.discogs?{...ref.values}:{}}
 for(const [key,source] of [['work',album],['performer',artist]]){
  if(out[key])continue
  if(!Object.hasOwn(source.discogs?.values||{},'name')){
   out[key]=source.name
   continue
  }
  out[key]='名称を更新待ち'
  const from=source.discogs
  if(!ref)throw Error('アーティスト名を入力してから紐づけを解除してください。')
  // A different edition must be looked up by its own ID.
  const same=from.id===ref.id&&from.entity===ref.entity
  out.discogs.values[key]=same?from.values.name:''
  out.discogs.checked=same?Math.min(out.discogs.checked,from.checked):1
 }
 return out
}
export const performer=(d,x)=>x.performer||find(d,'artist',find(d,'album',x.album)?.artist)?.name||''
const canon=v=>(v||'').normalize('NFKC').trim().toLowerCase().replace(/[\s-]/g,'')
const barcode=v=>canon(v).replace(/^0(?=[0-9]{12}$)/,'')
export function duplicate(d,x){
 return d.copy.some(raw=>{
  if(x.id===raw.id||x.sample!==raw.sample)return false
  const r=display(raw)
  const releases=x.discogs?.entity==='release'&&r.discogs?.entity==='release'
  if(releases&&x.discogs.id===r.discogs.id)return true
  if(x.mbid&&r.mbid)return x.mbid.toLowerCase()===r.mbid.toLowerCase()
  if(x.barcode&&r.barcode)return barcode(x.barcode)===barcode(r.barcode)
  if(releases||x.type!==r.type)return false
  if(x.catalog&&r.catalog)return canon(x.catalog)===canon(r.catalog)&&canon(performer(d,x))===canon(performer(d,r))
  if(canon(x.edition)!==canon(r.edition))return false
  if(x.album&&x.album===r.album)return true
  if([x,r].some(v=>v.work==='名称を更新待ち'))return false
  return canon(title(d,'copy',x))===canon(title(d,'copy',r))&&canon(performer(d,x))===canon(performer(d,r))
 })
}
export const media=x=>x.type==='CD'?'CD':!x.type||x.type==='その他'?'その他':'レコード'
export const favorites=a=>a.filter(x=>x.rate>=4).sort((x,y)=>y.rate-x.rate)
export const counts=a=>Object.entries(a.reduce((m,k)=>{m[k]=(m[k]||0)+1;return m},Object.create(null))).sort((a,b)=>b[1]-a[1])
export const find=(d,k,id)=>d[k].find(r=>r.id===id)
export const title=(d,k,x)=>k==='copy'?x.work||find(d,'album',x.album)?.name||'名称を更新待ち':x.name
// Prefer actual attendance over the old event range, without rewriting the record.
export const attendance=x=>x.days?.length?[...x.days].sort():x.date?[x.date]:[]
export const liveDate=x=>attendance(x)[0]||''
const searchKey=s=>String(s||'').normalize('NFKC').trim().toLowerCase()
const genreNames=(d,x)=>x?.genres?.map(id=>find(d,'genre',id)?.name).filter(Boolean)||[]
// This index belongs to the projected view. Never write inherited names to a record.
export function collectionIndex(d){
 const albums=new Map(d.album.map(x=>[x.id,x])),artists=new Map(d.artist.map(x=>[x.id,x]))
 const genres=new Map(d.genre.map(g=>[g.id,g]))
 const people=new Map(),categories=new Map(),entries=new Map()
 for(const x of d.copy){
  const album=albums.get(x.album),artist=artists.get(album?.artist)
  const who=x.performer||artist?.name||'',name=x.work||album?.name||'名称を更新待ち'
  const tags=[x.genre,x.style].filter(Boolean).flatMap(v=>v.split(/\s*[,、;／]\s*|\s+\/\s+/))
  for(const id of [...(album?.genres||[]),...(artist?.genres||[])]){
   const g=genres.get(id)
   if(g)tags.push(g.name,genres.get(g.parent)?.name)
  }
  if(who)people.set(searchKey(who),who)
  const keys=new Set()
  for(const v of tags)if(v?.trim()){categories.set(searchKey(v),v.trim());keys.add(searchKey(v))}
  const text=searchKey([name,who,x.type,media(x),x.year,x.publisher,x.catalog,x.barcode,...keys,x.tracklist,x.quality,x.disc,x.sleeve,x.price].join(' '))
  entries.set(x,{name,who,keys,text})
 }
 const sorted=m=>[...m].sort((a,b)=>a[1].localeCompare(b[1],'ja',{numeric:true}))
 return {entries,people:sorted(people),categories:sorted(categories)}
}
export function list(d,k,q={},order='',index){
 if(k==='copy'){
  const {entries}=index||collectionIndex(d)
  const query=searchKey(q.text),person=searchKey(q.performer),category=searchKey(q.category)
  const a=d.copy.filter(x=>{
   const r=entries.get(x)
   return (!query||r.text.includes(query))&&(!q.media||media(x)===q.media)&&
    (!q.status||x.status===q.status)&&(!person||searchKey(r.who)===person)&&
    (!category||r.keys.has(category))
  })
  if(order){
   const f=order.replace(/^-/,'')
   const value=x=>f==='name'?entries.get(x).name:['artist','performer'].includes(f)?entries.get(x).who:x[f]
   const collator=new Intl.Collator('ja',{numeric:true,sensitivity:'base'})
   a.sort((x,y)=>collator.compare(value(x),value(y))*(order.startsWith('-')?-1:1))
  }
  return a
 }
 const value=(x,f)=>k==='live'&&f==='date'?liveDate(x):f==='name'?title(d,k,x):f==='artist'?find(d,'artist',x.artist)?.name||'':f==='genres'?x.genres.map(g=>find(d,'genre',g).name).sort().join():x[f]
 let a=d[k].filter(x=>Object.entries(q).every(([f,v])=>{
  if(!v)return true
  if(f==='text'&&k==='live')return [x.name,x.type,x.status,x.venue,x.note,...attendance(x),...x.artists.map(id=>find(d,'artist',id).name),...Object.values(x.shows).flatMap(p=>[p.stage,p.note,...p.tracks.map(t=>t.title)])].join(' ').normalize('NFKC').toLowerCase().includes(v.normalize('NFKC').toLowerCase())
  if(f==='text')return [title(d,k,x),...genreNames(d,x),value(x,'artist'),...(x.artists||[]).map(id=>find(d,'artist',id).name),...Object.keys(fields[k]).filter(key=>!['image','images','sets','shows'].includes(fields[k][key][1])).map(key=>value(x,key))].join(' ').normalize('NFKC').toLowerCase().includes(v.normalize('NFKC').toLowerCase())
  if(f==='media')return media(x)===v
  if(f==='liveYear')return attendance(x).some(day=>day.startsWith(v))
  return Array.isArray(x[f])?x[f].includes(v):String(x[f])===v
 }))
 if(order){
  const f=order.replace('-','')
  a.sort((a,b)=>String(value(a,f)).localeCompare(String(value(b,f)),'ja',{numeric:true})*(order.startsWith('-')?-1:1))
 }
 return a
}
export function stats(d){
 const owned=d.copy.filter(x=>x.status==='所有中'),past=d.live.filter(x=>x.status==='参加済み')
 return {owned,past,vinyl:owned.filter(x=>media(x)==='レコード').length,cd:owned.filter(x=>media(x)==='CD').length,
 total:d.copy.filter(x=>x.status!=='購入予定').reduce((s,x)=>s+Number(x.price),0),
 genres:counts(d.album.flatMap(x=>x.genres.map(id=>find(d,'genre',id).name))),
 decades:counts(d.album.filter(x=>x.year).map(x=>x.year.slice(0,3)+'0年代')),
 ratings:counts(d.album.map(x=>x.rate?'★ '+x.rate:'未評価')),years:counts(past.map(liveDate).filter(Boolean).map(day=>day.slice(0,4))).sort().reverse()}
}
export function favoriteGenres(d){
 const chosen=favorites(d.genre)
 if(chosen.length)return chosen
 return counts(favorites(d.album).flatMap(x=>x.genres)).map(([id])=>find(d,'genre',id))
}
export function profile(d,mode,allowed){
 const s=stats(d),names=k=>favorites(d[k]).slice(0,mode===0?1:5).map(x=>x.name).join('、')
 const lines=[]
 if(allowed.bio&&d.bio)lines.push(d.bio)
 if(allowed.artist&&names('artist'))lines.push('特に好きなのは'+names('artist')+'です。')
 const genres=favoriteGenres(d)
 if(allowed.genre&&genres.length)lines.push(genres.slice(0,3).map(x=>x.name).join('、')+'が好きです。')
 if(allowed.song){
  const titles=d.album.flatMap(x=>x.tracks.split('\n')).concat(d.song.filter(s=>s.albumFavorite).map(s=>s.name),favorites(d.song).map(x=>x.name))
  const unique=new Map()
  for(const title of titles){
   const key=title.trim().normalize('NFKC').toLowerCase()
   if(key&&!unique.has(key))unique.set(key,title.trim())
   if(unique.size===(mode===0?1:5))break
  }
  if(unique.size)lines.push('おすすめの曲は「'+[...unique.values()].join('、')+'」です。')
 }
 if(mode>0&&allowed.album&&names('album'))lines.push('好きな作品は『'+names('album')+'』です。')
 if(mode===2&&allowed.trend&&s.decades.length)lines.push('登録作品は'+s.decades[0][0]+'が最多です。')
 if(mode===2&&allowed.copy&&s.owned.length)lines.push('手元には'+s.owned.slice(0,3).map(x=>'『'+title(d,'copy',x)+'』の'+x.type+'盤').join('、')+'があります。')
 if(allowed.live&&s.past.length)lines.push('これまでにライブ・フェスに'+s.past.length+'回参加しました。最近の参加公演は「'+list(d,'live',{status:'参加済み'},'-date')[0].name+'」です。')
 return lines.join(mode?'\n':'')
}


function inRange(x,day){
 return typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&!isNaN(Date.parse(day))&&new Date(day).toISOString().startsWith(day)&&(!x.date||day>=x.date&&day<=(x.end||x.date))
}
export function liveStats(d){
 const past=stats(d).past,years=new Map(),songs=new Map()
 for(const x of past){
  const year=liveDate(x).slice(0,4)||'未定'
  if(!years.has(year))years.set(year,{year,events:0,fests:0,tickets:0})
  const a=years.get(year)
  a.events++;a.fests+=Number(x.type==='フェス');a.tickets+=Number(x.price)
  for(const p of Object.values(x.shows))for(const t of p.tracks){
   const artist=find(d,'artist',p.artist)?.name||''
   // Old linked and new freely entered performances share a count per performer.
   const key=JSON.stringify([p.artist||'',t.title.trim().normalize('NFKC').toLowerCase()])
   const song=songs.get(key)||{...t,artist,count:0}
   song.count++;song.favorite||=t.favorite;songs.set(key,song)
  }
 }
 return {years:[...years.values()].sort((a,b)=>b.year.localeCompare(a.year)),songs:[...songs.values()],venues:counts(past.map(x=>x.venue).filter(Boolean)),top:favorites(past)}
}
