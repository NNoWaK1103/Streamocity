import {useState} from 'preact/hooks'
import {attempt,call} from './api.js'
import {hooks,set,state,toast,useStore} from './store.js'
import {alertUser} from './notify.jsx'
import {slots} from './slots.js'
import {P,can,channelTitle,server} from './model.js'
import {Field,Form,Icon,IconButton,Modal,confirmModal,nameOf} from './ui.jsx'
import {full} from './format.jsx'
import {isPrivate,obstacle,seal} from './secret.js'
hooks.event.event=d=>{if(state.status!=='dnd')toast(`${d.name} is starting now`,'good');alertUser(d.name,'Starting now',d.channel)}
// The date box works in local time without a zone.
const local=t=>{const d=new Date(t);return new Date(t-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
const soon=()=>{const d=new Date(Date.now()+3600000);d.setMinutes(0,0,0);return d.getTime()+3600000}
function Edit({sid,e,back}){
 const rooms=[...state.channels.values()].filter(c=>c.server===sid&&c.kind==='voice')
 return <><button type="button" class="text" onClick={back}>← All events</button><Form label={e?'Save':'Plan event'} submit={async f=>{
  const starts=new Date(f.starts).getTime();if(!Number.isFinite(starts))throw Error('Pick a date and time')
  await call(e?'PATCH':'POST',e?'/events/'+e.id:`/servers/${sid}/events`,{name:f.name,details:f.details,starts,place:+f.place||undefined});back()
 }}><Field label="Name" name="name" required maxlength="80" defaultValue={e?.name}/><Field label="Starts" name="starts" type="datetime-local" required defaultValue={local(e?.starts??soon())}/><label class="field"><span>Where</span><select name="place"><option value="">Not in a voice channel</option>{rooms.map(c=><option key={c.id} value={c.id} selected={e?e.place===c.id:c===rooms[0]}>{c.name}</option>)}</select></label><Field label="Details (optional)" name="details" area maxlength="500" defaultValue={e?.details}/></Form></>
}
function Events({sid}){
 const s=useStore(),x=server(sid),[at,setAt]=useState(null)
 if(!x)return null
 return <Modal title="Events">{at?<Edit sid={sid} e={at.id?x.events.find(e=>e.id===at.id):undefined} back={()=>setAt(null)}/>:<div class="stack">
  {x.events.map(e=>{const going=e.going.includes(s.me),room=s.channels.get(e.place),live=e.starts<=Date.now(),mine=e.by===s.me||can(x,P.MANAGE_SERVER);return <article class="event" key={e.id}><header><h3>{e.name}</h3>{live&&<i class="live-tag">Now</i>}</header><p><time>{full(e.starts)}</time>{room&&<> · <button type="button" class="text" onClick={()=>{set({modal:null});slots.openVoice(room)}}>{room.name}</button></>}</p>{e.details&&<p class="bio">{e.details}</p>}<small title={e.going.map(nameOf).join(', ')}>{e.going.length} going · planned by {nameOf(e.by)}</small>
   <div class="buttons"><button type="button" class={going?'':'primary'} aria-pressed={going} onClick={()=>attempt('PUT',`/events/${e.id}/going`,{going:!going})}>{going?'Going ✓':'I am going'}</button>{mine&&!live&&<button type="button" onClick={()=>setAt(e)}>Change</button>}{mine&&<button type="button" onClick={()=>confirmModal(`Cancel ${e.name}?`,'It disappears for everyone.','Cancel event',()=>call('DELETE','/events/'+e.id))}>Cancel event</button>}</div></article>})}
  {!x.events.length&&<p class="dim">Nothing planned yet. People who say they are going get a reminder when it starts.</p>}
  {can(x,P.SEND)&&<button type="button" class="primary" onClick={()=>setAt({})}>Plan an event</button>}</div>}</Modal>
}
slots.serverTop.push(({x})=>{const next=x.events?.[0];return <button type="button" class="planned" onClick={()=>set({modal:()=><Events sid={x.id}/>})}><Icon name="calendar"/><span>Events{next&&<small>{next.starts<=Date.now()?'Now':full(next.starts)} · {next.name}</small>}</span>{x.events?.length>1&&<i class="count">{x.events.length}</i>}</button>})
// --- Forwarding
const place=c=>c.server?`${server(c.server)?.name} · #${c.name}`:channelTitle(c)
// The server cannot copy encrypted text, so this device writes the copy.
const copyInto=async(to,m)=>{const id=crypto.randomUUID();return call('POST',`/channels/${to}/messages`,{nonce:id,sealed:await seal(to,{text:m.content,forward:true},id)})}
function Forward({m}){
 const secret=isPrivate(state.channels.get(m.channel)),list=[...state.channels.values()].filter(c=>c.kind!=='category'&&can(c,P.SEND)&&(isPrivate(c)?!obstacle(c):!secret)).sort((a,b)=>!!a.server-!!b.server||place(a).localeCompare(place(b)))
 return <Modal title="Forward message"><Form label="Forward" submit={async f=>{const to=+f.to;await (isPrivate(state.channels.get(to))?copyInto(to,m):call('POST',`/channels/${to}/messages`,{forward:m.id}));set({modal:null});toast('Forwarded','good')}}><blockquote class="bio">{m.content.slice(0,200)}</blockquote><label class="field"><span>Send to</span><select name="to" required>{list.map(c=><option key={c.id} value={c.id}>{place(c)}</option>)}</select></label><p class="dim">{secret?'It stays encrypted, so it can only go to another private conversation. Attachments and the writer\'s name are not included.':'The text is copied with the writer\'s name, except in private conversations. Attachments are not included.'}</p></Form></Modal>
}
slots.messageAction.push(({m})=>m.content&&!m.poll?<IconButton icon="forward" label="Forward" onClick={()=>set({modal:()=><Forward m={m}/>})}/>:null)
