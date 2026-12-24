import {useState} from 'preact/hooks'
import {attempt,call,open} from './api.js'
import {state,set,useStore,toast} from './store.js'
import {slots} from './slots.js'
import {P,can,server,threadsOf,unread} from './model.js'
import {Field,Form,Icon,IconButton,Modal,confirmModal} from './ui.jsx'
import {extras} from './messages.jsx'
import {serverTabs} from './dialogs.jsx'
import {send} from './files.jsx'
import {when} from './format.jsx'
const close=()=>set({modal:null}),WEEK=7*86400000,EPOCH=Date.UTC(2026,0,1),time=c=>Math.max(c.last,c.id)/4096+EPOCH
// --- Threads
slots.startThread=m=>set({modal:()=><Modal title="Start a thread"><Form label="Start thread" submit={async f=>{const {id}=await call('POST',`/messages/${m.id}/thread`,f);close();for(let i=0;i<40&&!state.channels.has(id);i++)await new Promise(r=>setTimeout(r,50));open(id)}}><Field label="Thread name" name="name" required maxlength="60" defaultValue={m.content.replace(/\s+/g,' ').slice(0,40)}/></Form></Modal>})
extras.body.push(({m})=>m.thread?<button type="button" class="thread-link" onClick={()=>open(m.thread.id)}><Icon name="thread"/><b>{m.thread.name}</b><small>{m.thread.count} {m.thread.count===1?'message':'messages'}</small></button>:null)
slots.channelExtra.push(({c})=>{
 const s=useStore(),list=threadsOf(c.id).filter(t=>t.id===s.channel||t.mentions||t.read&&Date.now()-time(t)<WEEK).slice(0,8)
 return list.length?<ul class="threads">{list.map(t=><li key={t.id}><div class={'row'+(t.id===s.channel?' on':'')+(unread(t)?' unread':'')}><button type="button" onClick={()=>open(t.id)}><Icon name="thread"/><span>{t.name}</span>{!!t.mentions&&<i class="badge">{t.mentions}</i>}</button></div></li>)}</ul>:null
})
function List({c}){const list=threadsOf(c.id);return <Modal title={`Threads in #${c.name}`}>{!list.length?<p class="dim">Hover over a message and choose Start thread.</p>:<ul class="rows">{list.map(t=><li key={t.id}><button type="button" onClick={()=>{close();open(t.id)}}><Icon name="thread"/><b>{t.name}</b></button><time>{when(time(t))}</time></li>)}</ul>}</Modal>}
slots.header.unshift(({c})=>c.server&&c.kind==='text'?c.thread?can(c,P.MANAGE_CHANNELS)&&<IconButton icon="trash" label="Delete thread" onClick={()=>confirmModal('Delete this thread?','All of its messages are deleted. This cannot be undone.','Delete',async()=>{const p=c.parent;await call('DELETE','/channels/'+c.id);open(p)})}/>:<IconButton icon="thread" label="Threads" onClick={()=>set({modal:()=><List c={c}/>})}/>:null)
// --- Status
const names=[['online','Online'],['idle','Away'],['dnd','Do not disturb'],['invisible','Invisible']]
export function StatusMenu(){
 const s=useStore(),u=s.users.get(s.me),[at,setAt]=useState(s.status)
 return <Modal title="Set your status"><Form label="Save" submit={async f=>{await call('PATCH','/me',{status:at,note:f.note});close()}}><fieldset class="statuses"><legend>Status</legend>{names.map(([v,n])=><label key={v}><input type="radio" name="status" checked={at===v} onChange={()=>setAt(v)}/><i class={'dot '+v}/>{n}</label>)}</fieldset><Field label="Message (optional)" name="note" defaultValue={u.note} maxlength="80" placeholder="Watching a movie"/></Form></Modal>
}
// --- Custom emoji
function Emojis({sid}){
 useStore()
 const list=server(sid)?.emojis??[]
 return <><Form label="Add emoji" submit={async f=>{
  const img=await createImageBitmap(f.file).catch(()=>{throw Error('Choose a picture')}),k=Math.min(1,128/Math.max(img.width,img.height)),c=document.createElement('canvas')
  let blob=f.file
  // Keep small animated GIFs as they are. Everything else becomes a small still picture.
  if(f.file.type!=='image/gif'||f.file.size>262144){c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);blob=await new Promise(r=>c.toBlob(r,'image/webp',.9))}
  await send('POST',`/servers/${sid}/emojis`,blob,{'X-Name':f.name});toast('Emoji added','good')
 }}><Field label="Name" name="name" required pattern="[A-Za-z0-9_]{2,32}" title="2 to 32 letters, numbers or underscores"/><Field label="Picture" name="file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" required/></Form>
 <ul class="rows">{list.map(e=><li key={e.name}><span><img class="emoji" src={'/api/files/'+e.file} alt=""/> :{e.name}:</span><button type="button" onClick={()=>attempt('DELETE',`/servers/${sid}/emojis/${e.name}`)}>Remove</button></li>)}</ul></>
}
serverTabs.push({name:'Emoji',Body:Emojis,when:s=>can(s,P.MANAGE_SERVER)})
