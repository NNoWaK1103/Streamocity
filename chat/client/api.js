import {state,set,changed,toast,hooks,pref} from './store.js'
import {forget,isPrivate,lapse,open as reveal,openAll,seal} from './secret.js'
// Ends requests that are stuck on a connection found to be dead.
let line=new AbortController()
const until=ms=>{const t=AbortSignal.timeout?.(ms);return t&&AbortSignal.any?AbortSignal.any([t,line.signal]):t}
export async function call(method,path,body,limit=30000){
 let r
 try{r=await fetch('/api'+path,{method,cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body&&JSON.stringify(body),signal:until(limit)})}
 catch{throw Object.assign(Error('Cannot reach the server'),{offline:true})}
 const data=await r.json().catch(()=>({}))
 if(!r.ok){
  if(r.status===401&&state.phase==='app'){lapse();signedOut()}
  throw Object.assign(Error(data.error||'Something went wrong'),{status:r.status})
 }
 return data
}
// For buttons: show the problem and report whether it worked.
export const attempt=async(...a)=>{try{return await call(...a)}catch(e){toast(e.message);return null}}
let socket,retry=0,timer,lastBeat=0,every=0
function signedOut(phase='auth'){
 clearTimeout(timer);const s=socket;socket=null;s?.close()
 // One feature that fails to tidy up must never keep the account on screen.
 for(const f of hooks.sync)try{f(null)}catch(e){reportError(e)}
 Object.assign(state,{phase,me:0,servers:[],channels:new Map(),users:new Map(),online:new Set(),messages:new Map(),typing:new Map(),server:0,channel:0,modal:null,connected:false,reply:null,editing:0});changed()
}
export const send=(type,data)=>{if(socket?.readyState===1)socket.send(JSON.stringify({type,data}))}
export function connect(){
 clearTimeout(timer)
 const s=socket=new WebSocket(location.origin.replace(/^http/,'ws')+'/gateway')
 s.onmessage=e=>{if(s===socket&&!s.ended){lastBeat=Date.now();const m=JSON.parse(e.data);receive(m.type,m.data)}}
 const later=()=>{timer=setTimeout(async()=>{
  try{await call('GET','/me',undefined,10000)}catch(x){if(x.status===401||s!==socket)return;if(x.offline||x.status>=500)return later()}
  if(s===socket)connect()
 },Math.min(15000,500*2**retry++)*(.7+Math.random()*.6))}
 s.onclose=e=>{
  if(s!==socket||s.ended)return
  s.ended=true;set({connected:false});hooks.event.offline?.()
  if(e.code===4001){lapse();return signedOut()}
  later()
 }
 // The browser's spare connections died too, and it would try them one by one. Using them all at once clears them out.
 s.lost=async()=>{
  s.ended=true;set({connected:false});hooks.event.offline?.();s.close();line.abort();line=new AbortController()
  await Promise.allSettled(Array.from({length:6},()=>call('GET','/me',undefined,4000)))
  if(s===socket)connect()
 }
}
// After a switch of networks or a sleep, a dead connection can look open for many minutes.
const watch=()=>{if(state.connected&&every&&Date.now()-lastBeat>every*2.5)socket.lost()}
setInterval(watch,1000);document.addEventListener('visibilitychange',watch)
addEventListener('online',()=>{if(state.phase==='app'&&!state.connected){retry=0;connect()}})
export async function boot(){
 if(pref.get('leaving',false))return leave()
 try{await call('GET','/me');connect()}
 catch(e){
  if(e.offline){setTimeout(boot,2000);return}
  if(e.status===401)lapse()
  try{set({setup:await call('GET','/setup'),phase:'auth'})}catch{setTimeout(boot,2000)}
 }
}
// Returns true when the account also wants a code from an app.
export async function signIn(path,body){const r=await call('POST',path,body);if(r.code)return true;arrive(r);retry=0;connect()}
// Signing out hides everything at once, but counts only when the server confirms it. Until then this browser
// still holds a working session, so the wish is remembered and a reload does not open the account again.
let ending
export function signOut(){pref.set('leaving',true);forget();return leave()}
export async function leave(){
 clearTimeout(ending);if(state.phase!=='leaving')signedOut('leaving')
 set({leaving:''})
 try{await call('POST','/logout',{},10000)}
 catch(e){
  // 401 means the session had already ended.
  if(e.status!==401){clearTimeout(ending);ending=setTimeout(leave,5000);return set({leaving:e.offline?'The server cannot be reached.':'The server could not do it.'})}
 }
 pref.set('leaving',false);clearTimeout(ending);set({phase:'loading',setup:null});return boot()
}
// Other tabs of this browser share the session.
addEventListener('storage',e=>{
 if(e.key!=='chat.leaving')return
 if(e.newValue==='true'&&state.phase!=='leaving')leave()
 else if(e.newValue==='false'&&state.phase==='leaving'){clearTimeout(ending);set({phase:'loading',setup:null});boot()}
})

function snapshot(d,fresh){
 const started=state.phase==='app'
 state.me=d.me;state.status=d.status;state.notify=d.notify;state.twoStep=d.twoStep;state.servers=d.servers;state.online=new Set(d.online)
 for(const u of d.users)state.users.set(u.id,u)
 state.channels=new Map(d.channels.map(c=>[c.id,c]))
 for(const f of hooks.sync)f(d)
 // Messages still waiting to be sent survive a reconnect. Everything else is loaded again.
 if(fresh)state.messages=new Map([...state.messages].filter(([id,b])=>b.pending.length&&state.channels.has(id)).map(([id,b])=>[id,{list:[],pending:b.pending,more:true,live:false,loading:false,divider:b.divider}]))
 else for(const id of state.messages.keys())if(!state.channels.has(id))state.messages.delete(id)
 state.phase='app'
 // Updates must leave someone on the friends page where they are.
 if(started&&!state.channel&&!state.server)return
 if(!state.channels.has(state.channel)){
  const at=started?null:location.hash.match(/^#\/c\/(\d+)(?:\/(\d+))?$/),wanted=started?0:Number(at?.[1])||pref.get('channel',0),c=state.channels.get(wanted)
  if(c&&c.kind!=='category'&&c.kind!=='voice'){open(c.id);if(at?.[2]&&c.id===+at[1])load(c.id,+at[2])}
  else{state.channel=0;const s=state.servers.find(s=>s.id===state.server)??state.servers[0];openServer(s?.id??0)}
 }else if(fresh)load(state.channel)
}
const events={
 ready(d){retry=0;state.connected=true;snapshot(d,true);settle();hooks.reconnect?.();resend()},
 beat(d){every=d},
 sync(d){snapshot(d,false);settle()},
 message({message:m,user,mentions,nonce}){
  state.users.set(user.id,user)
  const c=state.channels.get(m.channel);if(!c)return
  c.last=Math.max(c.last,m.id);state.typing.get(m.channel)?.delete(m.author)
  const box=state.messages.get(m.channel)
  if(box){
   if(m.author===state.me)box.pending=box.pending.filter(p=>p.nonce!==nonce)
   if(box.live&&!box.list.some(x=>x.id===m.id))box.list=[...box.list,m]
  }
  if(m.author===state.me){c.read=Math.max(c.read,m.id);if(state.held===c.id)state.held=0}
  else if(mentions.includes(state.me))c.mentions++
  for(const f of hooks.message)f(m,c,mentions.includes(state.me))
 },
 edit(d){patch(d,m=>({...m,content:d.content,sealed:d.sealed,...(d.sealed?{secret:d.secret,lock:d.lock,bad:d.bad}:{}),edited:d.edited}))},
 pin(d){patch(d,m=>({...m,pinned:d.pinned}))},
 delete(d){const box=state.messages.get(d.channel);if(box)box.list=box.list.filter(m=>m.id!==d.id)},
 reaction(d){patch(d,m=>{
  const old=m.reactions.find(r=>r.emoji===d.emoji),next={emoji:d.emoji,count:d.count,mine:d.user===state.me?d.on:!!old?.mine}
  return {...m,reactions:!d.count?m.reactions.filter(r=>r!==old):old?m.reactions.map(r=>r===old?next:r):[...m.reactions,next]}
 })},
 typing({channel,user}){
  if(!state.typing.has(channel))state.typing.set(channel,new Map())
  const map=state.typing.get(channel);clearTimeout(map.get(user))
  map.set(user,setTimeout(()=>{map.delete(user);changed()},7000))
 },
 presence({user,online}){online?state.online.add(user):state.online.delete(user);state.online=new Set(state.online)},
 status(d){state.status=d.status},
 notify(d){state.notify=d},
 thread(d){patch(d,m=>({...m,thread:d.thread}))},
 user(u){state.users.set(u.id,u)},
 // Marked as unread here or on another device. Looking at the channel must not undo that.
 unread({channel,message,mentions}){
  const c=state.channels.get(channel);if(!c)return
  c.read=message;c.mentions=mentions;lastRead='';if(state.channel===channel)state.held=channel
  const box=state.messages.get(channel);if(box)box.divider=message
 },
 read({channel,message}){const c=state.channels.get(channel);if(c){c.read=Math.max(c.read,message);if(c.read>=c.last)c.mentions=0}}
}
export function patch(d,fn){const box=state.messages.get(d.channel);if(box)box.list=box.list.map(m=>m.id===d.id?fn(m):m)}
const apply=(type,data)=>{(events[type]??hooks.event[type])?.(data);changed()}
// Encrypted messages take a moment to open. Everything behind them waits, so the order never changes.
let queue=null
function receive(type,data){
 const secret=type==='message'?data.message.sealed:type==='edit'&&data.sealed
 if(!queue&&!secret)return apply(type,data)
 const s=socket,mine=queue=(queue??Promise.resolve()).then(async()=>{
  if(type==='message'&&secret)data={...data,message:await reveal(data.message)}
  // An edit says only what changed. The rest of what its writer signed is compared with the message on screen.
  if(type==='edit'&&secret){const old=state.messages.get(data.channel)?.list.find(m=>m.id===data.id);if(old)data={...data,...await reveal({...old,sealed:data.sealed,edited:data.edited})}}
  if(s===socket)apply(type,data)
 }).catch(reportError).finally(()=>{if(queue===mine)queue=null})
}

// --- Navigation and history
// After joining, the server appears only with the next update, which may come before or after the answer.
let arriving=null
export function arrive(r){if(r.server){arriving=r;settle()}}
function settle(){
 const r=arriving;if(!r||state.phase!=='app'||!state.servers.some(s=>s.id===r.server))return
 arriving=null;if(state.channels.has(r.channel))open(r.channel);else openServer(r.server)
}
export function openServer(id){
 state.server=id;state.reply=null;state.editing=0
 const mine=[...state.channels.values()].filter(c=>id?c.server===id&&c.kind==='text'&&!c.thread:!c.server)
 const last=pref.get('last',{})[id],pick=mine.find(c=>c.id===last)??(id?mine[0]:undefined)
 if(pick)open(pick.id);else{state.channel=0;changed()}
}
export function open(id){
 const c=state.channels.get(id);if(!c)return
 Object.assign(state,{channel:id,server:c.server??0,reply:null,editing:0,drawer:'',held:0})
 const kept=state.messages.get(id);if(kept&&c.last>c.read)kept.divider=c.read
 pref.set('channel',id);pref.set('last',{...pref.get('last',{}),[c.server??0]:id})
 history.replaceState(null,'','/#/c/'+id)
 if(!state.messages.has(id)||!state.messages.get(id).live)load(id)
 changed()
}
const learn=users=>{for(const u of users)if(!state.users.has(u.id))state.users.set(u.id,u)}
export async function load(id,around){
 const old=state.messages.get(id),box={list:[],pending:old?.pending??[],more:true,live:true,loading:true,around,divider:state.channels.get(id)?.read??0}
 state.messages.set(id,box);changed()
 try{
  const d=await call('GET',`/channels/${id}/messages?limit=50${around?'&around='+around:''}`)
  learn(d.users);d.messages=await openAll(d.messages)
  const known=new Set(d.messages.map(m=>m.id)),last=state.channels.get(id)?.last??0
  // Messages that arrived while loading are kept unless this is an older window.
  box.live=!around||!d.messages.length||d.messages.at(-1).id>=last
  box.list=box.live?[...d.messages,...box.list.filter(m=>!known.has(m.id))]:d.messages
  box.more=around?true:d.messages.length===50
 }catch(e){box.error=e.message}
 box.loading=false;changed()
}
export async function older(id){
 const box=state.messages.get(id);if(!box||box.loading||!box.more||!box.list.length)return
 box.loading=true
 try{const d=await call('GET',`/channels/${id}/messages?limit=50&before=${box.list[0].id}`);learn(d.users);d.messages=await openAll(d.messages);box.list=[...d.messages,...box.list];box.more=d.messages.length===50}catch(e){toast(e.message)}
 box.loading=false;changed()
}
export async function newer(id){
 const box=state.messages.get(id);if(!box||box.loading||box.live||!box.list.length)return
 box.loading=true
 try{
  const d=await call('GET',`/channels/${id}/messages?limit=50&after=${box.list.at(-1).id}`);learn(d.users);d.messages=await openAll(d.messages)
  box.list=[...box.list,...d.messages]
  box.live=d.messages.length<50&&(box.list.at(-1)?.id??0)>=(state.channels.get(id)?.last??0)||!d.messages.length
 }catch(e){toast(e.message)}
 box.loading=false;changed()
}
let lastRead=''
export function markRead(id){
 const c=state.channels.get(id);if(!c||c.read>=c.last||state.held===id)return
 const key=id+':'+c.last;if(key===lastRead)return
 lastRead=key;c.read=c.last;c.mentions=0;changed()
 call('PUT',`/channels/${id}/read`,{message:c.last}).catch(()=>{lastRead=''})
}
export async function post(id,content,extra={},again){
 const box=state.messages.get(id);if(!box)return
 const p=again??{nonce:crypto.randomUUID?.()??String(Math.random()),content,extra,author:state.me,time:Date.now()}
 p.error=null
 if(!again)box.pending=[...box.pending,p]
 changed()
 if(!box.live)load(id)
 p.offline=false
 try{
  const {sealedFiles,forwarded,...extra}=p.extra,secret=isPrivate(state.channels.get(id))
  const body=secret?{...extra,poll:extra.poll&&{...extra.poll,options:extra.poll.options.map((_,i)=>String(i+1))},sealed:await seal(id,{text:p.content,reply:extra.reply,files:sealedFiles,poll:extra.poll?.options,forward:forwarded},p.nonce)}:{content:p.content,...extra}
  const d=await call('POST',`/channels/${id}/messages`,{nonce:p.nonce,...body});d.message=await reveal(d.message)
  // The first try may have arrived after all, and its event is long gone.
  const now=state.messages.get(id)
  if(again&&now?.pending.includes(p)){now.pending=now.pending.filter(x=>x!==p);if(now.live&&!now.list.some(m=>m.id===d.message.id))now.list=[...now.list,d.message].sort((a,b)=>a.id-b.id);changed()}
 }catch(e){p.offline=!!e.offline;p.error=e.offline?'Waiting for a connection':e.message;changed();if(e.offline&&state.connected)setTimeout(resend,3000)}
}
// The server recognises a repeated message for ten minutes. Older ones wait for the person to decide.
let sending=false
async function resend(){
 if(sending)return
 sending=true
 for(const [id,box] of [...state.messages])for(const p of box.pending)if(p.offline&&state.connected){if(Date.now()-p.time<540000)await post(id,'',{},p);else{p.error='Not sent';p.offline=false;changed()}}
 sending=false
}
export async function edit(m,text){
 try{
  const c=state.channels.get(m.channel)
  if(isPrivate(c)){// Files from before encryption keep their place, without a key.
   const {files,reply,id,forward}=m.secret??{files:m.files?.map(f=>({...f,key:''}))};await call('PATCH','/messages/'+m.id,{sealed:await seal(m.channel,{text,files,reply:reply??m.reply?.id,forward},id??crypto.randomUUID())})}
  else await call('PATCH','/messages/'+m.id,{content:text})
  return true
 }catch(e){toast(e.message);return false}
}
export function discard(id,p){const box=state.messages.get(id);if(box)box.pending=box.pending.filter(x=>x!==p);changed()}
let typed=0
export function typing(id){if(Date.now()-typed>4000){typed=Date.now();call('POST',`/channels/${id}/typing`,{}).catch(()=>{})}}
