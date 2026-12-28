import {record} from './model.mjs'

// Same parent, same normalized name. Never rename shared genre records.
export const genreKey=s=>s.normalize('NFKC').trim().toLowerCase()
 .replace(/[‐‑‒–—―−]/g,'-').replace(/[\s\u3000・･_-]+/gu,'')
const parts=s=>s.split(/[,，、;；\n]+/).map(t=>t.trim()).filter(Boolean)
const same=(a,b)=>genreKey(a)===genreKey(b)
export function resolveGenres(rows,sample,groups){
 const ids=new Set()
 function split(value,parent=''){
  // Older categories may contain punctuation used as a separator today.
  return rows.some(r=>r.sample===sample&&r.parent===parent&&same(r.name,value))?[value.trim()]:parts(value)
 }
 function get(name,parent=''){
  if(!genreKey(name))throw Error('ジャンル名を確認してください。')
  let row=rows.find(r=>r.sample===sample&&r.parent===parent&&same(r.name,name))
  if(!row){
   row=record('genre',{sample,parent,name:name.trim()})
   rows.unshift(row)
  }
  ids.add(row.id)
  return row.id
 }
 for(const group of groups){
  const names=split(group.genre),styles=parts(group.style)
  if(styles.length&&names.length!==1)throw Error('サブジャンルの親を1つ指定してください。別の親は「ジャンルを追加」で入力できます。')
  for(const name of names){
   const id=get(name)
   for(const style of split(group.style,id))get(style,id)
  }
 }
 return [...ids]
}

export function initialGroups(rows,ids){
 const groups=new Map()
 for(const id of ids){
  const x=rows.find(r=>r.id===id)
  const parent=x.parent?rows.find(r=>r.id===x.parent):x
  if(!groups.has(parent.id))groups.set(parent.id,{genre:parent.name,style:''})
  const group=groups.get(parent.id)
  if(x.parent)group.style=[group.style,x.name].filter(Boolean).join('、')
 }
 return [...groups.values()]
}

const widgets=new WeakMap()
export function genreEditor(root,rows,groups,onChange){
 const prefix='category-'+crypto.randomUUID()
 root.innerHTML='<div class="genreHints"></div><div class="genreRows"></div><button type="button" class="moreGenre link">＋ ジャンルを追加</button>'
 const list=root.querySelector('.genreRows'),hints=root.querySelector('.genreHints')
 function options(input,names){
  const data=document.createElement('datalist')
  data.id=prefix+'-'+crypto.randomUUID()
  for(const name of new Set(names))data.append(new Option(name,name))
  input.setAttribute('list',data.id)
  input.after(data)
  return data
 }
 function read(){
  return [...list.children].map(row=>({genre:row.querySelector('.mainGenre').value,style:row.querySelector('.subGenre').value}))
 }
 function change(){onChange(read())}
 function append({genre='',style=''}={}){
  const row=document.createElement('div')
  row.className='genrePair'
  row.innerHTML='<input class="mainGenre" placeholder="ジャンル" aria-label="ジャンル" autocomplete="off"><input class="subGenre" placeholder="サブジャンル（読点区切り）" aria-label="サブジャンル" autocomplete="off"><button type="button" aria-label="この分類を外す">×</button>'
  const [primary,secondary]=row.querySelectorAll('input')
  primary.value=genre;secondary.value=style
  options(primary,rows.filter(x=>!x.parent).map(x=>x.name))
  const children=options(secondary,[])
  function subOptions(){
   const parent=rows.find(x=>!x.parent&&same(x.name,primary.value))
   children.replaceChildren(...rows.filter(x=>x.parent===parent?.id).map(x=>new Option(x.name,x.name)))
  }
  subOptions()
  primary.oninput=()=>{subOptions();change()}
  secondary.oninput=change
  row.querySelector('button').onclick=()=>{row.remove();if(!list.children.length)append();change()}
  list.append(row)
  return primary
 }
 for(const group of groups?.length?groups:[{}])append(group)
 root.querySelector('.moreGenre').onclick=()=>append().focus()
 function select(saved){
  const parent=saved.parent?rows.find(r=>r.id===saved.parent):saved
  const groups=read()
  let match=groups.find(g=>same(g.genre,parent.name))
  if(!match){
   match=groups.find(g=>!g.genre.trim()&&!g.style.trim())
   if(!match){match={style:''};groups.push(match)}
   match.genre=parent.name
  }
  if(saved.parent&&!parts(match.style).some(s=>same(s,saved.name)))match.style=[match.style,saved.name].filter(Boolean).join('、')
  list.replaceChildren()
  groups.forEach(append)
  change()
 }
 // API strings are temporary. Only an explicit choice of a local record may
 // cross into the editable form. There is no automatic creation from a hint.
 function suggest(row){
  hints.replaceChildren()
  if(!row)return
  for(const [field,label] of [['genres','ジャンル'],['styles','サブジャンル']]){
   const seen=new Set(),line=document.createElement('div')
   for(const value of String(row[field]||'').split(/\s+\/\s+/)){
    const key=genreKey(value)
    if(!key||seen.has(key))continue
    seen.add(key)
    const matches=rows.filter(r=>!!r.parent===(field==='styles')&&same(r.name,value))
    if(!matches.length){
     const text=document.createElement('span')
     text.textContent=value
     line.append(text)
    }
    for(const saved of matches){
     const button=document.createElement('button')
     button.type='button';button.className='chip'
     const parent=rows.find(r=>r.id===saved.parent)
     button.textContent='＋ '+(parent?parent.name+' / ':'')+saved.name
     button.onclick=()=>select(saved)
     line.append(button)
    }
   }
   if(line.childElementCount){line.prepend(label+'候補 ');hints.append(line)}
  }
  if(hints.childElementCount)hints.append('＋ は登録済みの分類。候補は自動保存されません。')
 }
 widgets.set(root,{read,suggest})
}
export function showGenres(box,row){
 const root=box.querySelector('.albumGenres')
 if(root)widgets.get(root)?.suggest(row)
}
export function readGenres(box){
 return widgets.get(box.querySelector('.albumGenres'))?.read()||[]
}
