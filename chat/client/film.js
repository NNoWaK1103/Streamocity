// Sends the film for Watch Together straight from the person who has it to someone who does not.
// It is kept in finished pieces on disk, so a lost connection continues instead of starting again.
import {changed,hooks,pref,state,toast} from './store.js'
import {send} from './api.js'
import {voice,member,network,signal} from './voice.js'
import {piece,order,enough,pace} from './pieces.js'
const CHUNK=65536,MB=1<<20,WINDOW=32*MB
const kind=name=>/\.webm$/i.test(name)?'video/webm':/\.mkv$/i.test(name)?'video/x-matroska':'video/mp4'
export const film={get:null,asks:[],sends:[],mine:null,ready:null}
const allowed=new Set(),wait=ms=>new Promise(r=>setTimeout(r,ms)),holder=()=>voice.members.get(voice.channel)?.find(m=>m.user===voice.party?.owner&&m.peer!==voice.self)
export const canAsk=()=>!!holder()&&!!navigator.storage?.getDirectory&&!!voice.party?.size
const sha=async data=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',data))].map(b=>b.toString(16).padStart(2,'0')).join('')
// A film is known by all of its content: one hash for each piece, and its print is the hash of those with the size.
const seal=async(list,size)=>await sha(new TextEncoder().encode(list.join('')))+'-'+size,known=new WeakMap()
function identify(f){
 if(!known.has(f)){
  const work=(async()=>{const list=[],step=piece(f.size);for(let at=0;at<f.size;at+=step)list.push(await sha(await f.slice(at,at+step).arrayBuffer()));return {list,print:await seal(list,f.size)}})()
  known.set(f,work);work.catch(()=>known.delete(f))
 }
 return known.get(f)
}
// Reads the whole file once, so it is done only when somebody needs it. The server then tells everyone in the call.
async function announce(f,party){
 const id=await identify(f),p=voice.party
 if(p?.id!==party||film.mine!==f)return null
 if(!p.print)send('party:print',{id:party,print:id.print})
 else if(p.print!==id.print){toast('This is not the same file as the one you started with, so it was not sent');return null}
 return id
}
// --- What is on this device
const whole=(files,name)=>Object.assign(new File(files,name,{type:kind(name)}),{sent:true})
const films=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle('films',{create:true})
// Each account has its own copy, also when several people use one browser.
const home=print=>state.me+'-'+print
async function stored(print,size){
 const dir=await (await films()).getDirectoryHandle(home(print),{create:true}),files=[],step=piece(size)
 for(const n of order(size).pieces){const f=await dir.getFileHandle(String(n)).then(h=>h.getFile(),()=>null);if(f?.size!==Math.min(step,size-n*step))break;files.push(f)}
 // Back into the order of the file.
 if(files.length*step>=size)files.push(...files.splice(0,Math.min(2,files.length)))
 return {dir,files,bytes:files.reduce((a,f)=>a+f.size,0)}
}
async function clear(except){const all=await films();for await(const name of all.keys())if(name!==except)await all.removeEntry(name,{recursive:true}).catch(()=>{})}
const KEEP=3*86400000,fresh=f=>!!f?.user&&Math.abs(Date.now()-f.at)<KEEP,note=(g,print)=>pref.set('film',{user:state.me,print,size:g.size,name:g.name,at:Date.now()})
export async function forget(){
 pref.set('film',null);if(!navigator.storage?.getDirectory)return
 // A piece that is being written at this moment cannot be removed until that has ended.
 for(let i=0;i<5&&!pref.get('film',null);i++){await clear().catch(()=>{});let left=0;for await(const _ of (await films()).keys())left++;if(!left)return;await wait(400)}
}
// Nobody should find old films, or someone else's, on their disk. A closed app can only do this when it opens again.
function tidy(){
 if(film.get)return
 const f=pref.get('film',null);if(fresh(f)&&(!state.me||f.user===state.me))return
 if(f)film.expired?.()
 forget().catch(()=>{})
}
tidy();setInterval(()=>{if(pref.get('film',null))tidy()},60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden&&pref.get('film',null))tidy()})
hooks.sync.push(d=>{if(d)tidy();else{if(film.get)stopGet();film.expired?.();forget().catch(()=>{})}})
let nudged=''
export async function recall(p){
 const f=pref.get('film',null);if(!f||f.name!==p.name||f.size!==p.size)return null
 if(!fresh(f)||f.user!==state.me){tidy();return null}
 // Name and size prove nothing. Without a print, ask the person who has the film for it.
 if(!p.print){const h=holder();if(h&&nudged!==p.id+h.peer){nudged=p.id+h.peer;signal(h.peer,{kind:'file',sid:'print',identify:true,party:p.id})}return null}
 if(p.print!==f.print)return null
 const s=await stored(f.print,f.size).catch(()=>null);return s?.bytes===f.size?whole(s.files,p.name):null
}
// --- Asking and receiving
export async function ask(){
 const p=voice.party,from=holder();if(!p||!from)return
 const room=await navigator.storage.estimate().catch(()=>null);if(room&&room.quota-room.usage<p.size*1.05)return toast('There is not enough free space on this device')
 stopGet();film.get={sid:crypto.randomUUID(),party:p.id,peer:from.peer,name:p.name,size:p.size,phase:'asking',done:0,tries:0,pending:[]};signal(from.peer,{kind:'file',sid:film.get.sid,ask:true,party:p.id});changed()
}
export function stopGet(){const g=film.get;if(!g)return;film.get=null;clearTimeout(g.again);g.pc?.close();signal(g.peer,{kind:'file',sid:g.sid,stop:true});film.gone?.();changed()}
function lost(g){
 if(film.get!==g||g.phase==='saving')return
 g.pc?.close();g.pc=null;g.phase='waiting';g.speed=0;changed();clearTimeout(g.again)
 // The same person is asked again, under whatever name the new connection has.
 g.again=setTimeout(()=>{const h=holder();if(film.get!==g||voice.party?.id!==g.party)return;if(++g.tries>40){film.get=null;film.gone?.();toast('The film did not arrive. Ask again to continue where it stopped.');return changed()}if(!h)return lost(g);g.peer=h.peer;g.sid=crypto.randomUUID();g.pending=[];signal(h.peer,{kind:'file',sid:g.sid,ask:true,party:g.party});lost(g)},3000)
}
const UNSURE='What arrived is not the film that was announced, so it was discarded'
async function receive(g,d){
 clearTimeout(g.again)
 if(typeof d.print!=='string'||d.print!==voice.party?.print||!d.print.endsWith('-'+g.size)){toast(UNSURE);return stopGet()}
 await clear(home(d.print)).catch(()=>{});const s=await stored(d.print,g.size),pc=g.pc=new RTCPeerConnection({iceServers:network()}),step=piece(g.size),{place}=order(g.size);let at=s.bytes,list=null,buffer=null,filled=0,chain=Promise.resolve(),told=at,data,seen=at,then=performance.now()
 note(g,d.print)
 const live=()=>film.get===g&&g.pc===pc,broken=e=>{if(live()){if(e?.unsure){toast(UNSURE);stopGet()}else if(e?.name==='QuotaExceededError'){toast('There is not enough free space on this device');stopGet()}else lost(g)}}
 const save=async bytes=>{
  // Never more than was announced.
  if(!live()||!list||at+bytes.length>g.size)return
  const real=place(at),n=Math.floor(real/step);buffer??=new Uint8Array(Math.min(step,g.size-n*step))
  if(filled+bytes.length>buffer.length)throw {unsure:true}
  buffer.set(bytes,filled);filled+=bytes.length;at+=bytes.length;g.done=at
  if(filled===buffer.length){
   // Only a checked piece reaches the disk, so whatever is there can be trusted later.
   const full=buffer;buffer=null;filled=0;if(await sha(full)!==list[n])throw {unsure:true}
   const w=await (await s.dir.getFileHandle(String(n),{create:true})).createWritable();await w.write(full);await w.close();if(!live())return
  }
  if(at-told>=4*CHUNK||at===g.size){told=at;if(data.readyState==='open')data.send(String(at));const t=performance.now();if(t-then>900){const now=(at-seen)*1000/(t-then);g.speed=g.speed?g.speed*.7+now*.3:now;seen=at;then=t;changed()}if(g.speed)early(g,d.print)}
  if(at===g.size){g.phase='saving';const all=await stored(d.print,g.size);film.get=null;pc.close();note(g,d.print);if(all.bytes===g.size)film.ready?.(whole(all.files,g.name));changed()}
 }
 pc.ondatachannel=e=>{
  const c=e.channel;if(c.label==='probe'){c.onmessage=m=>{if(c.readyState==='open')c.send(m.data)};return}
  data=c;c.binaryType='arraybuffer'
  const learn=async text=>{const l=JSON.parse(text);if(!Array.isArray(l)||l.length!==Math.ceil(g.size/step)||await seal(l,g.size)!==d.print)throw {unsure:true};list=l}
  c.onmessage=m=>{if(typeof m.data==='string')chain=chain.then(()=>learn(m.data)).catch(broken);else if(m.data instanceof ArrayBuffer)chain=chain.then(()=>save(new Uint8Array(m.data))).catch(broken)};c.onclose=()=>chain.then(()=>broken())
 }
 pc.onicecandidate=e=>{if(e.candidate)signal(g.peer,{kind:'file',sid:g.sid,candidate:e.candidate})};pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')broken()}
 g.phase='getting';g.done=at;g.tries=0;changed()
 await pc.setRemoteDescription(d.description);for(const c of g.pending.splice(0))await pc.addIceCandidate(c).catch(()=>{})
 await pc.setLocalDescription(await pc.createAnswer());signal(g.peer,{kind:'file',sid:g.sid,description:pc.localDescription,from:at})
}
async function early(g,print){
 const from=film.from?.();if(g.early||g.trying||from===undefined||!('serviceWorker' in navigator)||!enough(g.size,voice.party.duration,g.done,g.speed,from))return
 g.trying=true
 // Without the worker, or when it does not start, the film simply opens once it is complete.
 try{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;for(let i=0;i<20&&!navigator.serviceWorker.controller;i++)await wait(100)}catch{return}
 if(film.get!==g||!navigator.serviceWorker.controller)return
 g.early=true;film.start?.({url:`/film/${home(print)}?type=${encodeURIComponent(kind(g.name))}`,name:g.name,size:g.size});signal(g.peer,{kind:'file',sid:g.sid,ready:true});changed()
}
// --- Being asked and sending
export function answer(a,yes){film.asks=film.asks.filter(x=>x!==a);if(yes){allowed.add(a.party+':'+a.user);serve(a)}else signal(a.peer,{kind:'file',sid:a.sid,no:true});changed()}
export function stopSend(t,tell=true){film.sends=film.sends.filter(x=>x!==t);t.over=true;t.pc?.close();if(tell){allowed.delete(t.party+':'+t.user);signal(t.peer,{kind:'file',sid:t.sid,no:true})}changed()}
async function serve({peer,user,sid,party}){
 const f=film.mine;if(!f||voice.party?.id!==party)return signal(peer,{kind:'file',sid,no:true})
 for(const old of film.sends.filter(t=>t.user===user))stopSend(old,false)
 const t={peer,user,sid,party,checking:true,size:f.size,done:0,acked:0,pending:[],pace:pace()};film.sends=[...film.sends,t];changed();signal(peer,{kind:'file',sid,sender:true,checking:true})
 const id=await announce(f,party).catch(()=>null);if(t.over)return
 if(!id)return stopSend(t)
 const pc=t.pc=new RTCPeerConnection({iceServers:network()});t.checking=false;changed()
 const data=pc.createDataChannel('film'),probe=pc.createDataChannel('probe',{ordered:false,maxRetransmits:0});let heard=0
 data.onmessage=e=>{const n=+e.data;if(n>=t.acked&&n<=f.size){t.acked=t.done=n;changed();if(n===f.size)setTimeout(()=>stopSend(t,false),500)}}
 probe.onmessage=e=>{heard=performance.now();t.pace.reply(heard-+e.data,t.busy,heard);t.busy=false}
 const beat=setInterval(()=>{if(t.over)return clearInterval(beat);if(!member(peer))return stopSend(t,false);if(probe.readyState!=='open')return;const now=performance.now();if(heard&&now-heard>2000)t.pace.silent();probe.send(String(now))},250)
 data.onopen=()=>{t.open=true;data.send(JSON.stringify(id.list));pump(t,data,f).catch(()=>stopSend(t,false))};data.onclose=()=>stopSend(t,false)
 pc.onicecandidate=e=>{if(e.candidate)signal(peer,{kind:'file',sid,sender:true,candidate:e.candidate})};pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')stopSend(t,false)}
 await pc.setLocalDescription(await pc.createOffer());signal(peer,{kind:'file',sid,sender:true,print:id.print,description:pc.localDescription})
}
async function pump(t,data,f){
 const {tail,place}=order(f.size)
 let at=t.from,due=performance.now()
 while(at<f.size&&!t.over){
  const real=place(at),block=new Uint8Array(await f.slice(real,Math.min(real+MB,at<tail?f.size:f.size-tail)).arrayBuffer())
  for(let o=0;o<block.length&&!t.over;){
   const now=performance.now(),early=due-now
   if(early>4){t.busy=true;await wait(Math.min(early,40));continue}
   /* A short queue, so a change of speed is felt at once. */if(data.bufferedAmount>Math.min(MB,Math.max(8192,t.pace.rate*.1))||at-t.acked>WINDOW){await wait(5);continue}
   // Small parts at low speed: one big part alone would hold up the call.
   const part=block.subarray(o,o+Math.min(CHUNK,Math.max(4096,Math.round(t.pace.rate*.02))));data.send(part);o+=part.length;at+=part.length
   // Hidden pages run timers once a second, so they may catch up for longer.
   due=Math.max(due,now-(document.hidden?1000:50))+part.length/t.pace.rate*1000
  }
 }
}
hooks.film=async(from,d)=>{
 if(typeof d.sid!=='string')return
 const user=member(from)?.user;if(!user)return
 if(d.identify){if(film.mine&&voice.party?.id===d.party&&!voice.party.print)await announce(film.mine,d.party);return}
 if(d.ask){
  if(!film.mine||voice.party?.id!==d.party)return signal(from,{kind:'file',sid:d.sid,no:true})
  const a={peer:from,user,sid:d.sid,party:d.party};film.asks=film.asks.filter(x=>x.user!==user)
  if(allowed.has(d.party+':'+user))return serve(a)
  film.asks=[...film.asks,a];return changed()
 }
 if(d.sender||d.no){
  const g=film.get;if(!g||g.sid!==d.sid||g.peer!==from)return
  if(d.no){film.get=null;film.gone?.();clearTimeout(g.again);g.pc?.close();toast('They did not send the film. You can still choose your own copy.');return changed()}
  if(d.checking){clearTimeout(g.again);g.phase='checking';return changed()}
  if(d.candidate)return g.pc?.remoteDescription?g.pc.addIceCandidate(d.candidate).catch(()=>{}):g.pending.push(d.candidate)
  if(d.description?.type==='offer'&&!g.pc)return receive(g,d).catch(()=>lost(g))
  return
 }
 if(d.stop){film.asks=film.asks.filter(a=>a.sid!==d.sid);const t=film.sends.find(t=>t.sid===d.sid&&t.peer===from);if(t)stopSend(t,false);return changed()}
 const t=film.sends.find(t=>t.sid===d.sid&&t.peer===from);if(!t)return
 if(d.ready){t.ready=true;return changed()}
 if(!t.pc)return
 if(d.candidate)return t.pc.remoteDescription?t.pc.addIceCandidate(d.candidate).catch(()=>{}):t.pending.push(d.candidate)
 if(d.description?.type==='answer'&&t.pc.signalingState==='have-local-offer'){
  t.from=Number.isSafeInteger(d.from)&&d.from>=0&&d.from<=t.size?d.from:0;t.acked=t.done=t.from
  await t.pc.setRemoteDescription(d.description);for(const c of t.pending.splice(0))await t.pc.addIceCandidate(c).catch(()=>{})
 }
}
// Someone who leaves takes their questions along.
hooks.voice.push(()=>{const g=film.get;if(['asking','checking'].includes(g?.phase)&&!member(g.peer))lost(g);film.asks=film.asks.filter(a=>member(a.peer))})
// Everything ends with the film session or the call.
export function endAll(mine){if(film.get)stopGet();for(const a of film.asks)signal(a.peer,{kind:'file',sid:a.sid,no:true});film.asks=[];for(const t of film.sends)stopSend(t,false);allowed.clear();if(!mine)film.mine=null}
