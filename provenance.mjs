// Catalogue CC0 fields only. The record owns its reference and checked snapshot.
const allowed={
 artist:['id','title'],
 master:['id','title','artist','year','tracks'],
 release:['id','title','artist','year','tracks','label','catalog','barcode','media']
}
const targets=Object.freeze(['local','sync','backup'])
const annotations=new WeakMap()

export function policy(source,entity,key){
 if(source==='discogs'&&Object.hasOwn(allowed,entity)&&allowed[entity].includes(key))return targets
 return []
}
export function mark(row,source,entity,keys=Object.keys(row)){
 const meta=annotations.get(row)||Object.create(null)
 for(const key of keys){
  meta[key]=Object.freeze({source,entity,allow:Object.freeze(policy(source,entity,key))})
 }
 annotations.set(row,meta)
 return row
}
export const origin=(row,key)=>annotations.get(row)?.[key]
