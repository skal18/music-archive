import {genreEditor,readGenres,resolveGenres} from './album-genres.mjs'
import {attach,display} from './catalogue.mjs'
import {keyOf} from './batch.mjs'
import {record,validate,duplicate,fields} from './model.mjs'

const norm=s=>s.normalize('NFKC').trim().toLowerCase()
const clean=s=>norm(s).replace(/[\s-]/g,'')
const code=s=>clean(s).replace(/^0(?=\d{12}$)/,'')
// The snapshot is separate from personal overrides and private images.
export function register(all,sample,entries){
 const next={...all}
 for(const k of ['genre','artist','album','copy'])next[k]=[...all[k]]
 const index=new Map(),barcodes=new Set(),catalogs=new Set(),copies=new Map()
 function addKey(key,row){
  index.set(key,index.has(key)?null:row)
 }
 function track(k,raw){
  if(raw.sample!==sample)return
  const row=display(raw)
  if(row.discogs)addKey(k+':ref:'+keyOf(row.discogs),raw)
  if(k==='copy'){
   if(row.barcode)barcodes.add(code(row.barcode))
   if(row.catalog)catalogs.add(row.album+':'+clean(row.catalog))
   if(!copies.has(row.album))copies.set(row.album,[])
   copies.get(row.album).push(row)
  }else addKey(k+':name:'+(row.artist||row.parent||'')+':'+norm(row.name),raw)
 }
 for(const k of ['artist','genre','album','copy'])for(const row of next[k])track(k,row)
 function unique(key){
  const hit=index.get(key)
  if(hit===null)throw Error('同名の記録が複数あります。通常の編集画面で選択してください。')
  return hit
 }
 function add(k,values,ref){
  const x=attach(record(k,{sample,...values}),k,ref)
  track(k,x)
  next[k].unshift(x)
  return x
 }
 const saved=entries.map(({destination,artist,title,year,type,catalog,barcode,edition,genre,style,groups,tracklist,publisher,url,format,ref},i)=>{
  const fail=msg=>{throw Error((i+1)+'件目 · '+msg)}
  if(!artist||destination!=='artist'&&!title)fail('名前を入力してください。')
  const linked=k=>ref&&unique(k+':ref:'+keyOf(ref))
  if(destination==='copy'&&linked('copy'))fail('この発売盤は登録済みです。')
  let album=destination==='artist'?null:linked('album')
  let a=album?next.artist.find(r=>r.id===album.artist):linked('artist')||unique('artist:name::'+norm(artist))
  if(a&&destination==='artist')fail('同名アーティストが登録済みです。')
  a??=add('artist',{name:artist},ref)
  if(destination==='artist')return {kind:'artist',id:a.id}
  album??=unique('album:name:'+a.id+':'+norm(title))
  if(album&&ref?.entity==='master'&&album.discogs?.entity==='master'&&album.discogs.id!==ref.id)album=null
  if(album&&destination==='album')fail('この作品は登録済みです。')
  if(!album){
   if(style&&!genre)fail('サブジャンルの大分類を入力してください。')
   // Non-album forms keep their original single-value fields.
   function category(name,parent=''){
    return (unique('genre:name:'+parent+':'+norm(name))||add('genre',{name,parent})).id
   }
   const genres=groups?resolveGenres(next.genre,sample,groups):genre?[category(genre)]:[]
   if(!groups&&style)genres.push(category(style,genres[0]))
   album=add('album',{artist:a.id,name:title,year:year||'',status:'',type:'',genres,tracklist:tracklist||'',url:url||''},ref)
  }else if(genre||style||groups?.some(g=>g.genre.trim()||g.style.trim())||tracklist&&!ref?.keys.includes('tracklist')||url)fail('既存作品の追加情報は作品の編集画面で変更してください。')
  if(destination==='album')return {kind:'album',id:album.id,album:album.id}
  if(!['copy','wish'].includes(destination))fail('登録先を確認してください。')
  const row=record('copy',{sample,album:album.id,status:destination==='wish'?'購入予定':'所有中',
   format:format||'',publisher:publisher||'',type:type||'',catalog:catalog||'',barcode:barcode||'',edition:edition||'',year:year||''})
  if(barcodes.has(code(row.barcode))||catalogs.has(row.album+':'+clean(row.catalog))||
   copies.get(row.album)?.some(r=>duplicate({copy:[r]},row)&&!(ref?.entity==='release'&&r.discogs?.entity==='release'&&ref.id!==r.discogs.id)))
   fail('同じ盤が登録済みです。版を確認してください。')
  attach(row,'copy',ref?.entity==='release'?ref:null)
  track('copy',row)
  next.copy.unshift(row)
  return {kind:'copy',id:row.id,album:album.id}
 })
 return {next:validate(next),saved}
}

export function personalForm(item,destination,esc,rows=[]){
 const box=document.createElement('fieldset')
 const v=item.personal
 const copy=['copy','wish'].includes(destination)
 const input=(name,label,required=false)=>'<label>'+label+(required?' *':'')+'<input autocomplete="off" data-own="'+name+'" value="'+esc(v[name]||'')+'" '+(required?'required':'')+'></label>'
 box.innerHTML='<legend>'+({artist:'アーティスト',album:'ライブラリ',copy:'所有盤',wish:'購入予定'})[destination]+'</legend>'+
  input('artist','アーティスト',true)+(destination==='artist'?'':input('title','作品名',true)+input('year','発売年'))+
  (copy?'<label>媒体<select data-own="type"><option value="">未指定</option>'+fields.copy.type[1].filter(Boolean).map(t=>'<option>'+t+'</option>').join('')+'</select></label>'+
   input('barcode','バーコード')+input('catalog','規格品番')+input('edition','版・プレス')+input('publisher','レーベル')+input('format','媒体の詳細'):'')+
  (destination==='artist'?'':destination==='album'?'<div class="albumGenres"></div><label class="albumTracks">収録曲（1行1曲）<textarea autocomplete="off" data-own="tracklist">'+esc(v.tracklist||'')+'</textarea></label>':'<details><summary>新規作品の追加情報</summary>'+input('genre','ジャンル')+input('style','サブジャンル')+
   '<label>収録曲（1行1曲）<textarea autocomplete="off" data-own="tracklist">'+esc(v.tracklist||'')+'</textarea></label>'+
   input('url','自分で用意した外部リンク')+'<small>登録した作品・発売盤の画像をオンラインで取得します。外部リンクで別のDiscogs作品を指定できます。</small></details>')
 if(destination==='album')genreEditor(box.querySelector('.albumGenres'),rows,item.groups,groups=>{item.groups=groups})
 if(copy)box.querySelector('select').value=v.type||''
 for(const control of box.querySelectorAll('[data-own]'))control.oninput=()=>{item.touched?.add(control.dataset.own);v[control.dataset.own]=control.value}
 return box
}

export function readPersonal(box,destination){
 const values={destination}
 if(destination==='album')values.groups=readGenres(box)
 for(const c of box.querySelectorAll('[data-own]'))values[c.dataset.own]=c.value.trim()
 return values
}
