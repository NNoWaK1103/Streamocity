import {useState} from 'preact/hooks'
import {call,open} from './api.js'
import {state,set,toast} from './store.js'
import {slots} from './slots.js'
import {Avatar,IconButton,Modal,nameOf} from './ui.jsx'
import {jumpTo} from './messages.jsx'
import {when} from './format.jsx'
import {channelTitle,serverChannels} from './model.js'
import {isPrivate,openAll} from './secret.js'
// The server cannot search what it cannot read, and must not learn the words either. This device looks for itself.
const PAGES=30
async function here(channel,query,before){
 let from,files=false;const words=(query.replace(/(^|\s)from:@?([\w.]+)/gi,(_,a,n)=>{from=n.toLowerCase();return a}).replace(/(^|\s)has:file\b/gi,(_,a)=>{files=true;return a}).match(/[\p{L}\p{N}]+/gu)??[]).map(plain)
 if(!words.length&&!from&&!files)throw Error('Type something to search for')
 const found=[],users=new Map();let more=true
 for(let i=0;i<PAGES&&more&&found.length<25;i++){
  const d=await call('GET',`/channels/${channel}/messages?limit=100${before?'&before='+before:''}`);for(const u of d.users)users.set(u.id,u)
  for(const m of (await openAll(d.messages)).reverse()){
   const has=plain(m.content).match(/[\p{L}\p{N}]+/gu)??[]
   if(words.every(w=>has.some(x=>x.startsWith(w)))&&(!from||users.get(m.author)?.username===from)&&(!files||m.files?.length))found.push(m)
  }
  before=d.messages[0]?.id;more=d.messages.length===100
 }
 return {messages:found,users:[...users.values()],more,next:before}
}
const plain=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
function Search({c}){
 const [q,setQ]=useState(''),[r,setR]=useState(null),[busy,setBusy]=useState(false),base=c.server?`/servers/${c.server}`:`/channels/${c.id}`
 const run=async more=>{setBusy(true);try{const d=isPrivate(c)?await here(c.id,q,more&&r.next):await call('GET',`${base}/search?q=${encodeURIComponent(q)}${more?'&before='+r.messages.at(-1).id:''}`);for(const u of d.users)if(!state.users.has(u.id))state.users.set(u.id,u);setR(more?{...d,messages:[...r.messages,...d.messages]}:d)}catch(e){toast(e.message)}setBusy(false)}
 const go=m=>{set({modal:null});if(state.channel!==m.channel)open(m.channel);setTimeout(()=>jumpTo(m.channel,m.id),state.messages.get(m.channel)?.list.length?50:400)}
 return <Modal title={c.server?'Search this server':'Search this conversation'} wide><form class="search" onSubmit={e=>{e.preventDefault();run()}}><input autofocus type="search" value={q} aria-label="Search messages" placeholder="Words, from:name or has:file" onInput={e=>setQ(e.currentTarget.value)}/><button class="primary" disabled={busy||!q.trim()}>Search</button></form>
  {r&&(!r.messages.length?<p class="dim">{r.next&&r.more?'Nothing in the newest messages. Show more looks further back.':'No messages found.'}</p>:<ul class="results">{r.messages.map(m=>{const x=state.channels.get(m.channel);return <li key={m.id}><button type="button" onClick={()=>go(m)}><Avatar id={m.author} size="small"/><div><b>{nameOf(m.author)}</b> <time>{x&&(x.server?'#':'')+channelTitle(x)} · {when(m.time)}</time><p>{m.content||m.files?.map(f=>f.name).join(', ')}</p></div></button></li>})}</ul>)}
  {r?.more&&<button type="button" disabled={busy} onClick={()=>run(true)}>Show more</button>}</Modal>
}
slots.header.push(({c})=><IconButton icon="search" label="Search" onClick={()=>set({modal:()=><Search c={c}/>})}/>)
// Ctrl+K jumps to any channel or conversation.
function Jump(){
 const [q,setQ]=useState(''),[at,setAt]=useState(0),all=[...state.channels.values()].filter(c=>c.kind!=='category').map(c=>({c,title:channelTitle(c),place:state.servers.find(s=>s.id===c.server)?.name??'Direct message'})),needle=q.trim().toLowerCase()
 const list=all.filter(x=>(x.title+' '+x.place).toLowerCase().includes(needle)).slice(0,9),go=x=>{if(x){set({modal:null});open(x.c.id)}}
 return <Modal title="Jump to"><input class="jump-input" autofocus aria-label="Jump to channel" placeholder="Channel or person" value={q} onInput={e=>{setQ(e.currentTarget.value);setAt(0)}} onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setAt((at+(e.key==='ArrowDown'?1:list.length-1))%Math.max(1,list.length))}else if(e.key==='Enter'){e.preventDefault();go(list[at])}}}/><ul class="suggest-list">{list.map((x,i)=><li key={x.c.id}><button type="button" class={i===at?'on':''} onClick={()=>go(x)}><b>{x.c.server?'#':''}{x.title}</b><small>{x.place}</small></button></li>)}</ul></Modal>
}
addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&state.phase==='app'&&!state.modal){e.preventDefault();set({modal:Jump})}})
