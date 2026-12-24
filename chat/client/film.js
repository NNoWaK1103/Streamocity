// Sends the film for Watch Together straight from the person who has it to someone who does not.
// It is kept in finished pieces on disk, so a lost connection continues instead of starting again.
import {changed,hooks,pref,toast} from './store.js'
import {voice,member,network,signal} from './voice.js'
const CHUNK=65536,MB=1<<20,WINDOW=32*MB
// sw.js works out the same size.
export const piece=size=>Math.max(1,Math.ceil(size/256/MB))*MB
// The end goes first, because many files keep their index there. The rest follows in playing order.
export function order(size){
 const step=piece(size),count=Math.ceil(size/step),split=Math.max(0,count-2)*step,tail=size-split
 return {tail,pieces:Array.from({length:count},(_,i)=>i<count-split/step?split/step+i:i-(count-split/step)),place:at=>at<tail?split+at:at-tail,
  // How much film, from the start, has arrived after this many bytes.
  head:at=>at>=size?size:Math.max(0,at-tail)}
}
// Whether playing from here can go on without running dry, with some room for scenes that need more data.
export const enough=(size,duration,done,speed,from)=>order(size).head(done)/size*duration>=from+Math.min(10,(duration-from)*.2)&&(size-done)/speed*1.25<duration-from
// Sends faster while replies come back quickly, and slower as soon as they are held up. A call shares the same connection.
export function pace(rate=1e5){
 let base=Infinity,cut=-Infinity,first=true
 return {
  get rate(){return rate},
  reply(ms,busy,now){
   base=Math.min(base+.02,ms)
   if(ms>base+40){
    // Replies to questions asked before the last change say nothing about the new speed.
    if(now-ms<cut)return
    rate=Math.max(30000,rate*(first?.5:.75));cut=now;first=false
   }else if(busy)rate=Math.min(2e8,rate*(first?1.5:1.07))
  },
  silent(){rate=Math.max(30000,rate*.5);first=false}
 }
}
const kind=name=>/\.webm$/i.test(name)?'video/webm':/\.mkv$/i.test(name)?'video/x-matroska':'video/mp4'
export const film={get:null,asks:[],sends:[],mine:null,ready:null}
const allowed=new Set(),wait=ms=>new Promise(r=>setTimeout(r,ms)),holder=()=>voice.members.get(voice.channel)?.find(m=>m.user===voice.party?.owner&&m.peer!==voice.self)
export const canAsk=()=>!!holder()&&!!navigator.storage?.getDirectory&&!!voice.party?.size
async function fingerprint(f){
 const ends=await new Blob([f.slice(0,MB),f.slice(Math.max(0,f.size-MB))]).arrayBuffer(),hash=new Uint8Array(await crypto.subtle.digest('SHA-256',ends))
 return [...hash.slice(0,16)].map(b=>b.toString(16).padStart(2,'0')).join('')+'-'+f.size
}
// --- What is on this device
const whole=(files,name)=>Object.assign(new File(files,name,{type:kind(name)}),{sent:true})
const films=async()=>(await navigator.storage.getDirectory()).getDirectoryHandle('films',{create:true})
async function stored(print,size){
 const dir=await (await films()).getDirectoryHandle(print,{create:true}),files=[],step=piece(size)
 for(const n of order(size).pieces){const f=await dir.getFileHandle(String(n)).then(h=>h.getFile(),()=>null);if(f?.size!==Math.min(step,size-n*step))break;files.push(f)}
 // Back into the order of the file.
 if(files.length*step>=size)files.push(...files.splice(0,Math.min(2,files.length)))
 return {dir,files,bytes:files.reduce((a,f)=>a+f.size,0)}
}
async function clear(except){const all=await films();for await(const name of all.keys())if(name!==except)await all.removeEntry(name,{recursive:true}).catch(()=>{})}
export async function forget(){pref.set('film',null);await clear().catch(()=>{})}
export async function recall(p){
 const f=pref.get('film',null);if(!f||f.name!==p.name||f.size!==p.size)return null
 const s=await stored(f.print,f.size).catch(()=>null);return s?.bytes===f.size?whole(s.files,p.name):null
}
// Nobody should find gigabytes of old films on their disk.
if(navigator.storage?.getDirectory&&!(pref.get('film',null)?.at>Date.now()-3*86400000))forget()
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
async function receive(g,d){
 clearTimeout(g.again)
 if(typeof d.print!=='string'||!/^[0-9a-f]{32}-\d+$/.test(d.print)||!d.print.endsWith('-'+g.size))return stopGet()
 await clear(d.print).catch(()=>{});const s=await stored(d.print,g.size),pc=g.pc=new RTCPeerConnection({iceServers:network()}),step=piece(g.size),{place}=order(g.size);let at=s.bytes,writer=null,chain=Promise.resolve(),told=at,data,seen=at,then=performance.now()
 pref.set('film',{print:d.print,size:g.size,name:g.name,at:Date.now()})
 const live=()=>film.get===g&&g.pc===pc,broken=e=>{if(live()){if(e?.name==='QuotaExceededError'){toast('There is not enough free space on this device');stopGet()}else lost(g)}}
 const save=async bytes=>{
  // Never more than was announced.
  if(!live()||at+bytes.length>g.size)return
  const real=place(at),to=real+bytes.length;writer??=await (await s.dir.getFileHandle(String(real/step),{create:true})).createWritable();await writer.write(bytes);at+=bytes.length;g.done=at
  if(to%step===0||to===g.size){const w=writer;writer=null;await w.close()}
  if(at-told>=4*CHUNK||at===g.size){told=at;if(data.readyState==='open')data.send(String(at));const t=performance.now();if(t-then>900){const now=(at-seen)*1000/(t-then);g.speed=g.speed?g.speed*.7+now*.3:now;seen=at;then=t;changed()}if(g.speed)early(g,d.print)}
  if(at===g.size){g.phase='saving';const all=await stored(d.print,g.size);film.get=null;pc.close();pref.set('film',{print:d.print,size:g.size,name:g.name,at:Date.now()});if(all.bytes===g.size)film.ready?.(whole(all.files,g.name));changed()}
 }
 pc.ondatachannel=e=>{
  const c=e.channel;if(c.label==='probe'){c.onmessage=m=>{if(c.readyState==='open')c.send(m.data)};return}
  data=c;c.binaryType='arraybuffer';c.onmessage=m=>{if(m.data instanceof ArrayBuffer)chain=chain.then(()=>save(new Uint8Array(m.data))).catch(broken)};c.onclose=()=>chain.then(()=>{writer?.abort?.().catch(()=>{});broken()})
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
 g.early=true;film.start?.({url:`/film/${print}?type=${encodeURIComponent(kind(g.name))}`,name:g.name,size:g.size});signal(g.peer,{kind:'file',sid:g.sid,ready:true});changed()
}
// --- Being asked and sending
export function answer(a,yes){film.asks=film.asks.filter(x=>x!==a);if(yes){allowed.add(a.party+':'+a.user);serve(a)}else signal(a.peer,{kind:'file',sid:a.sid,no:true});changed()}
export function stopSend(t,tell=true){film.sends=film.sends.filter(x=>x!==t);t.over=true;t.pc?.close();if(tell){allowed.delete(t.party+':'+t.user);signal(t.peer,{kind:'file',sid:t.sid,no:true})}changed()}
async function serve({peer,user,sid,party}){
 const f=film.mine;if(!f||voice.party?.id!==party)return signal(peer,{kind:'file',sid,no:true})
 for(const old of film.sends.filter(t=>t.user===user))stopSend(old,false)
 const pc=new RTCPeerConnection({iceServers:network()}),t={peer,user,sid,party,pc,size:f.size,done:0,acked:0,pending:[],pace:pace()};film.sends=[...film.sends,t];changed()
 const data=pc.createDataChannel('film'),probe=pc.createDataChannel('probe',{ordered:false,maxRetransmits:0});let heard=0
 data.onmessage=e=>{const n=+e.data;if(n>=t.acked&&n<=f.size){t.acked=t.done=n;changed();if(n===f.size)setTimeout(()=>stopSend(t,false),500)}}
 probe.onmessage=e=>{heard=performance.now();t.pace.reply(heard-+e.data,t.busy,heard);t.busy=false}
 const beat=setInterval(()=>{if(t.over)return clearInterval(beat);if(!member(peer))return stopSend(t,false);if(probe.readyState!=='open')return;const now=performance.now();if(heard&&now-heard>2000)t.pace.silent();probe.send(String(now))},250)
 data.onopen=()=>{t.open=true;pump(t,data,f).catch(()=>stopSend(t,false))};data.onclose=()=>stopSend(t,false)
 pc.onicecandidate=e=>{if(e.candidate)signal(peer,{kind:'file',sid,sender:true,candidate:e.candidate})};pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')stopSend(t,false)}
 await pc.setLocalDescription(await pc.createOffer());signal(peer,{kind:'file',sid,sender:true,print:await fingerprint(f),description:pc.localDescription})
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
 if(d.ask){
  if(!film.mine||voice.party?.id!==d.party)return signal(from,{kind:'file',sid:d.sid,no:true})
  const a={peer:from,user,sid:d.sid,party:d.party};film.asks=film.asks.filter(x=>x.user!==user)
  if(allowed.has(d.party+':'+user))return serve(a)
  film.asks=[...film.asks,a];return changed()
 }
 if(d.sender||d.no){
  const g=film.get;if(!g||g.sid!==d.sid||g.peer!==from)return
  if(d.no){film.get=null;film.gone?.();clearTimeout(g.again);g.pc?.close();toast('They did not send the film. You can still choose your own copy.');return changed()}
  if(d.candidate)return g.pc?.remoteDescription?g.pc.addIceCandidate(d.candidate).catch(()=>{}):g.pending.push(d.candidate)
  if(d.description?.type==='offer'&&!g.pc)return receive(g,d).catch(()=>lost(g))
  return
 }
 if(d.stop){film.asks=film.asks.filter(a=>a.sid!==d.sid);const t=film.sends.find(t=>t.sid===d.sid&&t.peer===from);if(t)stopSend(t,false);return changed()}
 const t=film.sends.find(t=>t.sid===d.sid&&t.peer===from);if(!t)return
 if(d.ready){t.ready=true;return changed()}
 if(d.candidate)return t.pc.remoteDescription?t.pc.addIceCandidate(d.candidate).catch(()=>{}):t.pending.push(d.candidate)
 if(d.description?.type==='answer'&&t.pc.signalingState==='have-local-offer'){
  t.from=Number.isSafeInteger(d.from)&&d.from>=0&&d.from<=t.size?d.from:0;t.acked=t.done=t.from
  await t.pc.setRemoteDescription(d.description);for(const c of t.pending.splice(0))await t.pc.addIceCandidate(c).catch(()=>{})
 }
}
// Someone who leaves takes their questions along.
hooks.voice.push(()=>{const g=film.get;if(g?.phase==='asking'&&!member(g.peer))lost(g);film.asks=film.asks.filter(a=>member(a.peer))})
// Everything ends with the film session or the call.
export function endAll(mine){if(film.get)stopGet();for(const a of film.asks)signal(a.peer,{kind:'file',sid:a.sid,no:true});film.asks=[];for(const t of film.sends)stopSend(t,false);allowed.clear();if(!mine)film.mine=null}
