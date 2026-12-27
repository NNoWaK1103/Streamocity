import {useEffect,useState} from 'preact/hooks'
import {attempt,call} from './api.js'
import {hooks,set,state,toast,useStore} from './store.js'
import {slots} from './slots.js'
import {Icon,IconButton,Modal} from './ui.jsx'
import {Results} from './search.jsx'
import {openAll} from './secret.js'
hooks.sync.push(d=>{state.saved=new Set(d?.saved)})
hooks.event.saved=d=>{state.saved=new Set(state.saved);d.on?state.saved.add(d.message):state.saved.delete(d.message)}
slots.messageAction.push(({m})=>{const on=useStore().saved?.has(m.id);return <IconButton icon="save" class={on?'on':''} aria-pressed={!!on} label={on?'Remove from saved':'Save message'} onClick={async()=>{if(await attempt(on?'DELETE':'PUT',`/messages/${m.id}/saved`,on?undefined:{})&&!on)toast('Saved. Find it with the bookmark button on the left.','good')}}/>})
slots.messageAction.push(({m})=><IconButton icon="unread" label="Mark as unread from here" onClick={()=>attempt('PUT',`/messages/${m.id}/unread`,{})}/>)
function Saved(){
 const s=useStore(),[r,setR]=useState(null),[error,setError]=useState('')
 const get=async skip=>{try{const d=await call('GET','/saved'+(skip?'?skip='+skip:''));d.messages=await openAll(d.messages);for(const u of d.users)if(!state.users.has(u.id))state.users.set(u.id,u);setR(old=>skip?{...d,messages:[...old.messages,...d.messages]}:d)}catch(e){setError(e.message)}}
 useEffect(()=>{get()},[]);const list=r?.messages.filter(m=>s.saved.has(m.id))
 return <Modal title="Saved messages" wide>{error?<p class="error" role="alert">{error}</p>:!r?<p class="dim">Loading…</p>:!list.length?<p class="dim">Save a message with its bookmark button. Only you can see this list.</p>:<Results list={list} remove={m=>attempt('DELETE',`/messages/${m.id}/saved`)}/>}{r?.more&&<button type="button" onClick={()=>get(list.length)}>Show more</button>}</Modal>
}
slots.rail.push(()=><button type="button" class="add" title="Saved messages" aria-label="Saved messages" onClick={()=>set({modal:Saved})}><Icon name="save"/></button>)
