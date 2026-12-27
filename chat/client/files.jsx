import {useEffect,useRef,useState} from 'preact/hooks'
import {state,set,changed,toast,hooks} from './store.js'
import {extras} from './messages.jsx'
import {P,can} from './model.js'
import {call} from './api.js'
import {Icon,IconButton} from './ui.jsx'
import {slots} from './slots.js'
import {isPrivate,sealFile} from './secret.js'
const trays=new Map(),LIMIT=2048
export const size=n=>n<1024?n+' B':n<1048576?Math.round(n/1024)+' KB':(n/1048576).toFixed(1)+' MB'
const encode=(canvas,type,q)=>new Promise(r=>canvas.toBlob(r,type,q))
// Large photos are resized before upload. Redrawing also removes camera and location details.
async function prepare(file){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type))return {blob:file}
 let img;try{img=await createImageBitmap(file)}catch{return {blob:file}}
 const k=Math.min(1,LIMIT/Math.max(img.width,img.height)),width=Math.round(img.width*k),height=Math.round(img.height*k)
 if(file.type!=='image/jpeg'&&k===1){img.close();return {blob:file,width,height}}
 const c=document.createElement('canvas');c.width=width;c.height=height;c.getContext('2d').drawImage(img,0,0,width,height);img.close()
 const blob=await encode(c,file.type,.86)
 return blob?{blob,width,height}:{blob:file}
}
export function send(method,path,blob,headers={},progress,stall){
 return new Promise((ok,no)=>{
  const x=new XMLHttpRequest(),lost=()=>Object.assign(Error('Upload failed'),{offline:true});let quiet,stuck=false
  // A dead connection reports nothing, so silence counts as a failure too.
  const heard=()=>{if(!stall)return;clearTimeout(quiet);quiet=setTimeout(()=>{stuck=true;x.abort()},stall)};heard();x.onloadend=()=>clearTimeout(quiet)
  x.open(method,'/api'+path);x.responseType='json'
  for(const [k,v] of Object.entries(headers))if(v)x.setRequestHeader(k,v)
  x.upload.onprogress=e=>{heard();progress?.(e.loaded/e.total,x)};x.onload=()=>x.status<300?ok(x.response):no(x.status>=502?lost():Object.assign(Error(x.response?.error??'Upload failed'),{status:x.status}));x.onerror=()=>no(lost());x.onabort=()=>no(stuck?lost():Error('Cancelled'))
  progress?.(0,x);x.send(blob)
 })
}
const SLICE=4*1024*1024,pause=ms=>new Promise(r=>setTimeout(r,ms))
// A few at a time, so one file finishes early instead of all of them crawling.
let busy=0;const line=[]
async function turn(job){if(busy>=2)await new Promise(r=>line.push(r));else busy++;try{return await job()}finally{const next=line.shift();if(next)next();else busy--}}
// Keeps going through lost connections and continues from what the server already has.
async function steady(t,job){
 for(let tries=0;;tries++){
  if(t.gone)throw Error('Cancelled')
  try{const r=await job();t.waiting=false;return r}
  catch(e){if(!e.offline||t.gone||tries>=40)throw e;t.waiting=true;changed();await pause(Math.min(15000,1000*2**tries))}
 }
}
async function upload(channel,t,{blob,width,height},name=t.name){
 const {id}=await steady(t,()=>call('POST',`/channels/${channel}/uploads`,{size:blob.size,name,width,height}));t.upload=id
 let from=0,ask=false
 for(;;){
  const r=await steady(t,async()=>{
   if(ask){const now=await call('GET','/uploads/'+id);from=now.have;ask=false;if(now.file)return now}
   try{return await send('PUT',`/uploads/${id}?from=${from}`,blob.slice(from,from+SLICE),{},(n,x)=>{t.waiting=false;t.done=(from+n*Math.min(SLICE,blob.size-from))/blob.size;t.xhr=x;changed()},20000)}
   catch(e){ask=true;throw e.status===409?Object.assign(e,{offline:true}):e}
  })
  if(r.file)return r.file
  from=r.have
 }
}
function begin(channel,t){
 t.error=null;t.done=0
 t.job=(async()=>{
  const p=await prepare(t.source);t.size=p.blob.size
  if(p.blob.type.startsWith('image/')&&!t.preview)t.preview=URL.createObjectURL(p.blob)
  if(!isPrivate(state.channels.get(channel))){t.file=await turn(()=>upload(channel,t,p));return}
  // The server gets scrambled bytes and the name "file". The real name and the key go inside the message.
  const {blob,key}=await sealFile(p.blob),file=await turn(()=>upload(channel,t,{blob},'file'))
  t.secret={id:file.id,name:t.name,type:p.blob.type,size:p.blob.size,width:p.width,height:p.height,key};t.file=file
 })().catch(e=>{t.error=e.offline?'Could not reach the server':e.message}).finally(changed)
}
export function add(channel,list){
 const c=state.channels.get(channel);if(!can(c,P.ATTACH|P.SEND))return toast('You cannot attach files here')
 const tray=trays.get(channel)??[];trays.set(channel,tray)
 for(const file of list){
  if(tray.length>=10){toast('Attach at most 10 files');break}
  const t={name:file.name||'pasted-image.png',size:file.size,done:0,source:file};tray.push(t);begin(channel,t)
 }
 changed()
}
const remove=(channel,t)=>{t.gone=true;t.xhr?.abort();if(t.upload&&!t.file)call('DELETE','/uploads/'+t.upload).catch(()=>{});if(t.preview)URL.revokeObjectURL(t.preview);trays.set(channel,trays.get(channel).filter(x=>x!==t));changed()}
extras.composer.push({
 Button({channel}){const ref=useRef();return can(channel,P.ATTACH)?<><input ref={ref} type="file" multiple hidden onChange={e=>{add(channel.id,[...e.currentTarget.files]);e.currentTarget.value=''}}/><IconButton icon="plus" label="Attach files" onClick={()=>ref.current.click()}/></>:null},
 Tray({channel}){
  const [over,setOver]=useState(false)
  useEffect(()=>{
   let depth=0;const has=e=>e.dataTransfer?.types.includes('Files')
   const on={dragenter:e=>{if(has(e)){depth++;setOver(true)}},dragleave:e=>{if(has(e)&&--depth<=0){depth=0;setOver(false)}},dragover:e=>{if(has(e))e.preventDefault()},drop:e=>{if(!has(e))return;e.preventDefault();depth=0;setOver(false);add(channel.id,[...e.dataTransfer.files])},paste:e=>{const f=[...e.clipboardData?.files??[]];if(f.length&&!document.querySelector('dialog[open]')){e.preventDefault();add(channel.id,f)}}}
   for(const [k,f] of Object.entries(on))addEventListener(k,f);return ()=>{for(const [k,f] of Object.entries(on))removeEventListener(k,f)}
  },[channel.id])
  const tray=trays.get(channel.id)??[]
  return <>{over&&<div class="drop">Drop to attach</div>}{!!tray.length&&<ul class="tray">{tray.map(t=><li key={t} class={t.error?'failed':''}>{t.preview?<img src={t.preview} alt=""/>:<Icon name="file"/>}<div><b>{t.name}</b><small>{t.error??(t.file?size(t.size):`${t.waiting?'Waiting for a connection ·':'Uploading'} ${Math.round(t.done*100)}%`)}</small>{t.error&&<button type="button" class="text" onClick={()=>{begin(channel.id,t);changed()}}>Try again</button>}{!t.file&&!t.error&&<progress value={t.done}/>}</div><IconButton icon="close" label={`Remove ${t.name}`} onClick={()=>remove(channel.id,t)}/></li>)}</ul>}</>
 },
 async collect(channel,extra){
  const tray=trays.get(channel.id)??[];if(!tray.length)return
  if(tray.some(t=>t.error)){toast('Try the failed attachment again, or remove it');return false}
  if(tray.some(t=>!t.file)){toast('Still uploading. Try again in a moment.');return false}
  extra.files=tray.map(t=>t.file.id);if(tray[0].secret)extra.sealedFiles=tray.map(t=>t.secret);for(const t of tray)if(t.preview)URL.revokeObjectURL(t.preview);trays.delete(channel.id)
 }
})
hooks.sync.push(d=>{if(!d){for(const tray of trays.values())for(const t of tray){t.gone=true;t.xhr?.abort()}trays.clear()}})
function Viewer({f}){const ref=useRef();useEffect(()=>{ref.current.showModal()},[]);const close=()=>set({modal:null});return <dialog ref={ref} class="viewer" aria-label={f.name} onCancel={e=>{e.preventDefault();close()}} onClick={close}><img src={f.url??'/api/files/'+f.id} alt={f.name}/><p><span>{f.name}</span><a href={f.url??`/api/files/${f.id}?download`} download={f.name} onClick={e=>e.stopPropagation()}>Download</a><IconButton icon="close" label="Close" onClick={close}/></p></dialog>}
// Encrypted files come with an address of their own, made on this device.
function Shown({f}){
 const url=f.url??'/api/files/'+f.id,down=f.url??url+'?download',kind=f.type.split('/')[0]
 if(/^Voice message \d+ s\.(webm|m4a)$/.test(f.name)&&/^(audio|video)$/.test(kind))return <div class="voice-message"><Icon name="mic"/><audio src={url} controls preload="metadata" aria-label={f.name}/><small>{f.name.match(/\d+/)[0]} s</small></div>
 if(kind==='image'){const k=f.width?Math.min(1,420/f.width,320/f.height):0;return <button type="button" class="image" aria-label={`Open ${f.name}`} onClick={()=>set({modal:()=><Viewer f={f}/>})}><img src={url} alt={f.name} loading="lazy" width={k?Math.round(f.width*k):undefined} height={k?Math.round(f.height*k):undefined}/></button>}
 if(kind==='video')return <video src={url} controls preload="metadata" playsinline/>
 return <div class="file"><Icon name="file"/><div><a href={down} download={f.name}>{f.name}</a><small>{size(f.size)}</small>{kind==='audio'&&<audio src={url} controls preload="none"/>}</div></div>
}
extras.body.push(({m})=>m.files&&!m.lock&&!m.bad?<div class="files">{m.files.map(f=>f.key?<slots.unlock key={f.id} f={f}>{g=><Shown f={g}/>}</slots.unlock>:<Shown key={f.id} f={f}/>)}</div>:null)
// Square crop for avatars and server icons.
export async function uploadPicture(path,file){
 const img=await createImageBitmap(file).catch(()=>{throw Error('That picture could not be read')}),n=Math.min(img.width,img.height),c=document.createElement('canvas');c.width=c.height=Math.min(256,n)
 c.getContext('2d').drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,c.width,c.width)
 await send('PUT',path,await encode(c,'image/webp',.86))
}
export function PictureButton({path,label}){const ref=useRef();return <><input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label={label} onChange={async e=>{const f=e.currentTarget.files[0];e.currentTarget.value='';if(f)try{await uploadPicture(path,f);toast('Picture updated','good')}catch(x){toast(x.message)}}}/><button type="button" onClick={()=>ref.current.click()}>{label}</button></>}
