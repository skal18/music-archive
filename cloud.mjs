const host='https://zyhdahsjwalbyamspbnp.supabase.co'
const publishable='sb_publishable_hr7o0t2M545EYEU3f89oAg_SVhzIZbk'
const storage='/storage/v1/object/'
const bucket='music-archive-private/'
const slot='mma:auth:v1'
export const session=()=>JSON.parse(localStorage.getItem(slot)||'null')
export const hosted=()=>true
const locked=fn=>navigator.locks.request('mma-session',fn)
const timeout=ms=>AbortSignal.timeout(ms)
async function call(path,{token,method='POST',body,signal,image=false}={}){
 const headers={apikey:publishable}
 if(token)headers.Authorization='Bearer '+token
 if(body)headers['Content-Type']=image?body.type:'application/json'
 const res=await fetch(host+path,{method,headers,body:image?body:JSON.stringify(body),signal:signal||timeout(30000),cache:'no-store',redirect:'error'})
 if(!res.ok){
  const error=await res.json().catch(()=>({}))
  const message=String(error.message||'')
  const reason=message.includes('client update required')?'同期には最新版が必要です。入力を保存し、オンラインで再読み込みしてください。':
   message.includes('image quota')?'画像容量の上限に達しました':
   message.includes('batch too large')?'一度の変更が4MBを超えています':
   message.includes('owner required')?'本人確認に失敗しました':
   res.status===401?'再ログインしてください':res.status===403?'アクセスが拒否されました':
   path.startsWith('/auth/')?'ログイン情報・認証設定を確認してください':'クラウド通信失敗（HTTP '+res.status+'）'
  throw Object.assign(Error(reason),{status:res.status,code:error.code||error.error})
 }
 return image&&method==='GET'?res.blob():res.status===204?null:res.json()
}
async function authorize(type,body,previous){
 const data=await call('/auth/v1/token?grant_type='+type,{body})
 if(!data.access_token||!data.refresh_token||!data.user?.id||previous&&previous.uid!==data.user.id)throw Error('本人確認に失敗しました')
 const value={uid:data.user.id,access:data.access_token,refresh:data.refresh_token,expires:Date.now()+data.expires_in*1000}
 if(previous)localStorage.setItem(slot,JSON.stringify(value))
 if(await call('/rest/v1/rpc/music_archive_owner',{token:value.access,body:{}})!==true){
  localStorage.removeItem(slot)
  throw Error('音楽アーカイブの本人アカウントを使用してください')
 }
 localStorage.setItem(slot,JSON.stringify(value))
 return value
}
export const login=(email,password)=>locked(()=>authorize('password',{email,password}))
export const logout=()=>locked(async()=>{
 const old=session()
 localStorage.removeItem(slot)
 if(old)await call('/auth/v1/logout?scope=local',{token:old.access,signal:timeout(5000)}).catch(()=>{})
})
async function token(uid){
 return locked(async()=>{
  const s=session()
  if(!s||s.uid!==uid)throw Error('再ログインしてください')
  if(s.expires>Date.now()+60000)return s.access
  try{return (await authorize('refresh_token',{refresh_token:s.refresh},s)).access}
  catch(e){
   if(e.status===400||e.status===401)localStorage.removeItem(slot)
   throw e
  }
 })
}
export function cloudAPI(uid){
 const request=async(path,opts)=>call(path,{...opts,token:await token(uid)})
 const rpc=(name,body)=>request('/rest/v1/rpc/music_archive_'+name,{body})
 const path=id=>bucket+uid+'/'+id
 const download=id=>request(storage+'authenticated/'+path(id),{image:true,method:'GET'})
 return {uid,download,sync:(cursor_rev,changes)=>rpc('sync',{cursor_rev,changes:changes.length?{version:15,rows:changes}:[]}),usage:()=>rpc('usage',{}),
  upload:(id,blob)=>request('/functions/v1/music-archive?image='+id+'&bytes='+blob.size,{image:true,body:blob,signal:timeout(50000)})
 }
}
export async function catalogueFetch(args,signal){
 const uid=session()?.uid
 if(!uid)throw Error('再ログインしてください。')
 return fetch(host+'/functions/v1/music-archive?discogs=1',{
  method:'POST',headers:{apikey:publishable,Authorization:'Bearer '+await token(uid),'Content-Type':'application/json'},
  body:JSON.stringify(args),cache:'no-store',redirect:'error',signal
 })
}
