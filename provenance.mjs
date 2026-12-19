// Transient annotations stay outside IndexedDB, exports and the sync schema.
// After written permission: add explicit "entity.field": [allowed destinations].
// Never inherit a catalogue permission for images, notes or third-party data.
const authorizedDiscogsFields=Object.freeze({})
const annotations=new WeakMap()

export function policy(source,entity,key){
 if(source==='discogs')return authorizedDiscogsFields[entity+'.'+key]||[]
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
