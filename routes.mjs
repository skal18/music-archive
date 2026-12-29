import {fields} from './model.mjs'

const screens=new Set(['home',...Object.keys(fields),'analysis','profile','settings','more'])
const filters={
 album:['year','artist','genres','rate','status'],artist:['genres'],
 song:['artist','genres'],copy:['media','status'],live:['liveYear','artists','status','venue','type']
}
export const sortFields=k=>['name',...['year','rate','genres','artist','date','price'].filter(f=>fields[k][f]&&!(k==='copy'&&f==='date'))]

// Only library navigation belongs in the fragment. Never serialize an editor or a record.
export function readRoute(hash,defaultSample){
 const [path,query]=hash.replace(/^#\/?/,'').split('?')
 const [kind,id]=path.split('/')
 const params=new URLSearchParams(query)
 const detail=Object.hasOwn(fields,kind)&&id&&/^[a-z0-9-]{1,60}$/i.test(id)?{kind,id}:null
 const page=detail&&screens.has(params.get('from'))?params.get('from'):screens.has(kind)?kind:'home'
 const q={}
 let order=''
 if(Object.hasOwn(fields,page)){
  for(const key of ['text',...(filters[page]||[])])if(params.get(key))q[key]=params.get(key)
  const sort=params.get('sort')||''
  if(sortFields(page).includes(sort.replace(/^-/,'')))order=sort
 }
 return {page,detail,q,order,rows:params.get('view')==='rows',
  sample:params.has('sample')?params.get('sample')==='1':defaultSample,
  search:detail?null:params.get('search')}
}

export function routeHash({page,detail,q,order,rows,sample,search}){
 const p=new URLSearchParams({sample:sample?'1':'0'})
 if(detail&&detail.kind!==page)p.set('from',page)
 for(const [key,value] of Object.entries(q))if(value)p.set(key,value)
 if(order)p.set('sort',order)
 if(rows)p.set('view','rows')
 if(search!=null)p.set('search',search)
 return '#/'+(detail?detail.kind+'/'+detail.id:page)+'?'+p
}
