import {useEffect,useRef,useState} from 'preact/hooks'
import {state,set,changed,toast,hooks} from './store.js'
import {extras} from './messages.jsx'
import {P,can} from './model.js'
import {Icon,IconButton} from './ui.jsx'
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
export function send(method,path,blob,headers={},progress){
 return new Promise((ok,no)=>{
  const x=new XMLHttpRequest();x.open(method,'/api'+path);x.responseType='json'
  for(const [k,v] of Object.entries(headers))if(v)x.setRequestHeader(k,v)
  x.upload.onprogress=e=>progress?.(e.loaded/e.total,x);x.onload=()=>x.status<300?ok(x.response):no(Error(x.response?.error??'Upload failed'));x.onerror=()=>no(Error('Upload failed'));x.onabort=()=>no(Error('Cancelled'))
  progress?.(0,x);x.send(blob)
 })
}
export function add(channel,list){
 const c=state.channels.get(channel);if(!can(c,P.ATTACH|P.SEND))return toast('You cannot attach files here')
 const tray=trays.get(channel)??[];trays.set(channel,tray)
 for(const file of list){
  if(tray.length>=10){toast('Attach at most 10 files');break}
  const t={name:file.name||'pasted-image.png',size:file.size,done:0};tray.push(t)
  t.job=(async()=>{
   const p=await prepare(file);t.size=p.blob.size
   if(p.blob.type.startsWith('image/'))t.preview=URL.createObjectURL(p.blob)
   t.file=(await send('POST',`/channels/${channel}/files`,p.blob,{'X-File-Name':encodeURIComponent(t.name),'X-Width':p.width,'X-Height':p.height},(n,x)=>{t.done=n;t.xhr=x;changed()})).file
  })().catch(e=>{t.error=e.message}).finally(changed)
 }
 changed()
}
const remove=(channel,t)=>{t.xhr?.abort();if(t.preview)URL.revokeObjectURL(t.preview);trays.set(channel,trays.get(channel).filter(x=>x!==t));changed()}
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
  return <>{over&&<div class="drop">Drop to attach</div>}{!!tray.length&&<ul class="tray">{tray.map(t=><li key={t} class={t.error?'failed':''}>{t.preview?<img src={t.preview} alt=""/>:<Icon name="file"/>}<div><b>{t.name}</b><small>{t.error??(t.file?size(t.size):`Uploading ${Math.round(t.done*100)}%`)}</small>{!t.file&&!t.error&&<progress value={t.done}/>}</div><IconButton icon="close" label={`Remove ${t.name}`} onClick={()=>remove(channel.id,t)}/></li>)}</ul>}</>
 },
 async collect(channel,extra){
  const tray=trays.get(channel.id)??[];if(!tray.length)return
  if(tray.some(t=>t.error)){toast('Remove the failed attachment first');return false}
  if(tray.some(t=>!t.file)){toast('Still uploading. Try again in a moment.');return false}
  extra.files=tray.map(t=>t.file.id);for(const t of tray)if(t.preview)URL.revokeObjectURL(t.preview);trays.delete(channel.id)
 }
})
hooks.sync.push(d=>{if(!d)trays.clear()})
function Viewer({f}){const ref=useRef();useEffect(()=>{ref.current.showModal()},[]);const close=()=>set({modal:null});return <dialog ref={ref} class="viewer" aria-label={f.name} onCancel={e=>{e.preventDefault();close()}} onClick={close}><img src={'/api/files/'+f.id} alt={f.name}/><p><span>{f.name}</span><a href={`/api/files/${f.id}?download`} download={f.name} onClick={e=>e.stopPropagation()}>Download</a><IconButton icon="close" label="Close" onClick={close}/></p></dialog>}
extras.body.push(({m})=>m.files?<div class="files">{m.files.map(f=>{
 const url='/api/files/'+f.id,kind=f.type.split('/')[0]
 if(/^Voice message \d+ s\.(webm|m4a)$/.test(f.name)&&/^(audio|video)$/.test(kind))return <div class="voice-message" key={f.id}><Icon name="mic"/><audio src={url} controls preload="metadata" aria-label={f.name}/><small>{f.name.match(/\d+/)[0]} s</small></div>
 if(kind==='image'){const k=f.width?Math.min(1,420/f.width,320/f.height):0;return <button type="button" class="image" key={f.id} aria-label={`Open ${f.name}`} onClick={()=>set({modal:()=><Viewer f={f}/>})}><img src={url} alt={f.name} loading="lazy" width={k?Math.round(f.width*k):undefined} height={k?Math.round(f.height*k):undefined}/></button>}
 if(kind==='video')return <video key={f.id} src={url} controls preload="metadata" playsinline/>
 return <div class="file" key={f.id}><Icon name="file"/><div><a href={url+'?download'} download={f.name}>{f.name}</a><small>{size(f.size)}</small>{kind==='audio'&&<audio src={url} controls preload="none"/>}</div></div>})}</div>:null)
// Square crop for avatars and server icons.
export async function uploadPicture(path,file){
 const img=await createImageBitmap(file).catch(()=>{throw Error('That picture could not be read')}),n=Math.min(img.width,img.height),c=document.createElement('canvas');c.width=c.height=Math.min(256,n)
 c.getContext('2d').drawImage(img,(img.width-n)/2,(img.height-n)/2,n,n,0,0,c.width,c.width)
 await send('PUT',path,await encode(c,'image/webp',.86))
}
export function PictureButton({path,label}){const ref=useRef();return <><input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden aria-label={label} onChange={async e=>{const f=e.currentTarget.files[0];e.currentTarget.value='';if(f)try{await uploadPicture(path,f);toast('Picture updated','good')}catch(x){toast(x.message)}}}/><button type="button" onClick={()=>ref.current.click()}>{label}</button></>}
