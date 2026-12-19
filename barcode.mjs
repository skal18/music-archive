// EAN/UPC run lengths, in modules, starting at the leftmost space of an L digit.
const widths=['3211','2221','2122','1411','1132','1231','1114','1312','1213','3112']
const ean=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL']
const upc=['GGGLLL','GGLGLL','GGLLGL','GGLLLG','GLGGLL','GLLGGL','GLLLGG','GLGLGL','GLGLLG','GLLGLG']
export function expand(code){
 const [n,a,b,c,d,e,f,k]=code
 if(!/^[01]\d{7}$/.test(code))return ''
 return n+a+b+(f<3?f+'0000'+c+d+e:f==='3'?c+'00000'+d+e:f==='4'?c+d+'00000'+e:c+d+e+'0000'+f)+k
}
export function valid(code){
 return /^(?:\d{8}|\d{12,13})$/.test(code)&&[...code].reverse().reduce((s,n,i)=>s+n*(i%2?3:1),0)%10===0
}
const patterns=widths.concat(widths.map(s=>[...s].reverse().join(''))).map(s=>[...s].map(Number))
function read(r,i,count){
 const unit=(r[i]+r[i+1]+r[i+2])/3
 const guard=(p,n)=>r.slice(p,p+n).every(v=>Math.abs(v-unit)<unit*.8)
 if(unit<.95||r[i-1]<unit*3||!guard(i,3))return
 let p=i+3,parity='',digits=''
 for(let j=0;j<count;j++){
  if(count!==6&&j===count/2){
   if(!guard(p,5))return
   p+=5
  }
  const size=(r[p]+r[p+1]+r[p+2]+r[p+3])/7
  if(Math.abs(size-unit)>unit*.5)return
  let best=-1,error=1.2
  for(let a=0;a<(count===6||count===12&&j<6?20:10);a++){
   let score=0
   for(let b=0;b<4;b++)score+=(patterns[a][b]-r[p+b]/size)**2
   if(score<error){best=a;error=score}
  }
  if(best<0)return
  parity+=best<10?'L':'G'
  digits+=best%10
  p+=4
 }
 const end=count===6?6:3
 if(!guard(p,end)||!(r[p+end]>=unit*3))return
 if(count===12)digits=ean.indexOf(parity.slice(0,6))+digits
 if(count===6){
  const first=upc.includes(parity)?'0':'1'
  if(first==='1')parity=[...parity].map(c=>c==='L'?'G':'L').join('')
  const code=first+digits+upc.indexOf(parity)
  if(valid(expand(code)))return code
 }else if(valid(digits))return digits
}
export function decode({data,width,height},still=false){
 // Scan both directions and require agreement on two independent lines.
 const hits=new Set()
 for(const vertical of [false,true]){
  const length=vertical?height:width,cross=vertical?width:height
  const lines=still?81:15
  for(let j=0;j<lines;j++){
   const y=Math.floor(cross*(.5+(j%2?-1:1)*Math.ceil(j/2)/lines))
   const values=new Uint8Array(length)
   let min=255,max=0
   for(let x=0;x<length;x++){
    const p=4*(vertical?x*width+y:y*width+x)
    const v=(data[p]+2*data[p+1]+data[p+2])>>2
    values[x]=v;min=Math.min(v,min);max=Math.max(v,max)
   }
   if(max-min<35)continue
   const runs=[0]
   let dark=false
   for(const value of values){
    if((value<(max+min)/2)!==dark){runs.push(0);dark=!dark}
    runs[runs.length-1]++
   }
   const found=new Set()
   for(let dir=0;dir<2;dir++){
    if(dir){if(runs.length%2===0)runs.push(0);runs.reverse()}
    for(let i=1;i+33<runs.length;i+=2){
     if(runs[i-1]<3)continue
     for(const count of [12,8,6]){
      if(i+(count===12?59:count===8?43:33)>=runs.length)continue
      const code=read(runs,i,count)
      if(code)found.add(code)
     }
    }
   }
   for(const code of found){
    if(hits.has(code))return code
    hits.add(code)
   }
  }
 }
}
const formats=['ean_13','ean_8','upc_a','upc_e']
export async function detect(source,still=false){
 const w=source.videoWidth||source.width,h=source.videoHeight||source.height
 if(!w||!h)return
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
 const ratio=Math.min(1,(still?2200:1280)/Math.max(w,h))
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio*(still?1:.55))
 ctx.drawImage(source,0,still?0:h*.225,w,still?h:h*.55,0,0,canvas.width,canvas.height)
 if(globalThis.BarcodeDetector){
  try{
   const allowed=(await BarcodeDetector.getSupportedFormats()).filter(f=>formats.includes(f))
   if(allowed.length){
    const codes=await new BarcodeDetector({formats:allowed}).detect(canvas)
    for(const {rawValue,format} of codes)if(valid(format==='upc_e'?expand(rawValue):rawValue))return rawValue
   }
  }catch{/* The OS may lack the detector model. */}
 }
 return decode(ctx.getImageData(0,0,canvas.width,canvas.height),still)
}
export function scanner(root,accept){
 root.innerHTML=`<div class="scanBox" hidden><video muted playsinline></video><div class="guide"></div></div>
 <div class="actions"><button class="camera primary">バーコードを読み取る</button><button class="file">画像から</button>
 <button class="flip" hidden>カメラ切替</button><button class="torch" hidden>ライト点灯</button><button class="stopCam" hidden>停止</button></div>
 <input hidden type="file" accept="image/*"><small aria-live="polite">画像は端末内で処理し、番号だけで検索します。</small>`
 const el=s=>root.querySelector(s),video=el('video'),msg=el('small'),torch=el('.torch'),file=el('input')
 let stream,token=0,timer,facing='environment',lit=false,deviceId
 function stop(){
  token++;clearTimeout(timer)
  stream?.getTracks().forEach(t=>t.stop())
  stream=null;video.srcObject=null
  el('.scanBox').hidden=el('.flip').hidden=el('.stopCam').hidden=torch.hidden=true
  el('.camera').hidden=false
  lit=false;torch.textContent='ライト点灯'
 }
 const active=id=>id===token&&root.isConnected&&root.closest('dialog')?.open
 function result(code){
  stop()
  msg.textContent='✓ 読み取り成功　'+code
  msg.className='success'
  accept(code)
 }
 async function start(){
  stop()
  const id=token
  msg.className=''
  msg.textContent='カメラの使用を許可してください。'
  el('.camera').hidden=true;el('.stopCam').hidden=false
  try{
   const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:facing}}),width:{ideal:1920}}})
   if(!active(id)){s.getTracks().forEach(t=>t.stop());return}
   stream=s
   video.srcObject=s
   el('.scanBox').hidden=el('.flip').hidden=false
   torch.hidden=!s.getVideoTracks()[0].getCapabilities?.().torch
   await video.play()
   if(!active(id))return
   msg.textContent='枠内にバーコードを水平に合わせてください。'
   async function frame(){
    if(!active(id))return
    const code=await detect(video).catch(()=>null)
    if(!active(id))return
    if(code)return result(code)
    timer=setTimeout(frame,230)
   }
   frame()
  }catch{if(active(id)){deviceId=undefined;stop();msg.textContent='カメラを使用できません。権限を確認するか、画像・番号をお使いください。'}}
 }
 el('.camera').onclick=start
 el('.flip').onclick=async()=>{
  const id=token
  const current=stream?.getVideoTracks()[0]?.getSettings?.().deviceId
  const devices=await navigator.mediaDevices.enumerateDevices().catch(()=>[])
  if(!active(id))return
  const cameras=devices.filter(x=>x.kind==='videoinput')
  const index=cameras.findIndex(x=>x.deviceId===current)
  deviceId=index>=0&&cameras.length>1?cameras[(index+1)%cameras.length].deviceId:undefined
  facing=facing==='environment'?'user':'environment'
  start()
 }
 el('.stopCam').onclick=()=>{stop();msg.textContent='カメラを停止しました。'}
 torch.onclick=async()=>{
  const id=token
  try{
   await stream.getVideoTracks()[0].applyConstraints({advanced:[{torch:!lit}]})
   if(active(id)){lit=!lit;torch.textContent=lit?'ライト消灯':'ライト点灯'}
  }catch{if(active(id))msg.textContent='ライトを切り替えられません。'}
 }
 el('.file').onclick=()=>{stop();file.click()}
 file.onchange=async()=>{
  const f=file.files[0]
  if(!f)return
  stop()
  const id=token
  file.value='';msg.className='';msg.textContent='画像を確認中…'
  let bitmap
  try{
   if(f.size>20000000||!/^image\/(png|jpeg|webp|heic|heif)$/.test(f.type))throw Error()
   bitmap=await createImageBitmap(f)
   const code=await detect(bitmap,true)
   if(!active(id))return
   if(code)return result(code)
   msg.textContent='読み取れません。バーコードを水平に撮り直すか、番号を入力してください。'
  }catch{if(active(id))msg.textContent='画像を開けません。20MB以下のJPEG・PNGなどを選択してください。'}
  finally{bitmap?.close()}
 }
 const hide=()=>{if(document.hidden)stop()}
 document.addEventListener('visibilitychange',hide)
 window.addEventListener('pagehide',stop)
 return {start,stop,dispose(){stop();document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',stop)}}
}
