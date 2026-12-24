import {state,hooks,changed,toast,pref} from './store.js'
import {send} from './api.js'
import {profiles,configureVideo,answer} from '../../pipeline.js'
import {planOffer,planAnswer} from '../../codecs.js'
import {adapter} from './adapt.js'
import {selectedRoute} from '../../session.js'
// The measured OpenStream presets, plus two for people with fast upload.
export const presets=[
 {id:'saver',name:'Saver',width:640,height:360,fps:24,bitrate:350000},
 {id:'ultra',name:'Ultra Saver',width:854,height:480,fps:24,bitrate:350000,codec:'AV1'},
 {id:'movie',name:'Movie',width:854,height:480,fps:24,bitrate:600000},
 {id:'text',name:'Text',width:1280,height:720,fps:24,bitrate:600000,hint:'text'},
 {id:'hd',name:'HD',width:1280,height:720,fps:24,bitrate:1000000},
 {id:'motion',name:'Motion',width:854,height:480,fps:30,bitrate:1200000},
 {id:'game',name:'Game',width:1280,height:720,fps:60,bitrate:3000000,hint:'motion'},
 {id:'full',name:'Full HD',width:1920,height:1080,fps:30,bitrate:4500000,hint:'detail'}
]
const CAMERA={width:640,height:360,fps:24,bitrate:350000,hint:'motion'},VOICE_RATE=32000
export const voice={channel:0,self:'',phase:'',members:new Map(),muted:pref.get('muted',false),deaf:false,mic:null,screen:null,camera:null,speaking:new Set(),ins:new Map(),quality:null,talking:false}
state.voice=voice
const mesh=new Map(),outs=new Map(),wanted=new Set()
let ice=[],loop,meter,ticks=0
const signal=(to,data)=>send('voice:signal',{to,data})
const flags=()=>({muted:voice.muted||voice.deaf,deaf:voice.deaf,screen:!!voice.screen,camera:!!voice.camera})
const here=()=>voice.members.get(voice.channel)??[]
const member=peer=>here().find(m=>m.peer===peer)
export const viewers=kind=>[...outs.keys()].filter(k=>k.endsWith(':'+kind)).length

// --- Microphone
export const ptt=()=>pref.get('ptt',{on:false,code:'Backquote'})
function applyMic(){for(const t of voice.mic?.getAudioTracks()??[])t.enabled=!voice.muted&&!voice.deaf&&(!ptt().on||voice.talking)}
export async function openMic(){
 const p=pref.get('audio',{}),clean=p.clean!==false
 const next=await navigator.mediaDevices.getUserMedia({audio:{deviceId:p.input?{ideal:p.input}:undefined,echoCancellation:true,noiseSuppression:clean,autoGainControl:clean,channelCount:1}})
 const old=voice.mic;voice.mic=next;applyMic();old?.getTracks().forEach(t=>t.stop())
 for(const l of mesh.values())await l.pc.getSenders()[0]?.replaceTrack(next.getAudioTracks()[0])
 startMeter()
}
function startMeter(){
 meter?.close().catch(()=>{});meter=null
 try{meter=new AudioContext();const a=meter.createAnalyser();a.fftSize=512;meter.createMediaStreamSource(voice.mic).connect(a);meter.data=new Float32Array(512);meter.node=a}catch{meter=null}
}
function level(){if(!meter?.node)return 0;meter.node.getFloatTimeDomainData(meter.data);let s=0;for(const x of meter.data)s+=x*x;return Math.sqrt(s/512)}
function tick(){
 const now=new Set()
 if(level()>.015&&voice.mic?.getAudioTracks()[0]?.enabled)now.add(voice.self)
 for(const [peer,l] of mesh)if((l.receiver?.getSynchronizationSources?.()[0]?.audioLevel??0)>.015)now.add(peer)
 if(now.size!==voice.speaking.size||[...now].some(p=>!voice.speaking.has(p))){voice.speaking=now;changed()}
 if(++ticks%12===0)measure()
}

// --- Voice: one audio-only connection per pair, never renegotiated
const tuneVoice=d=>({type:d.type,sdp:d.sdp.replace(/^a=rtpmap:(\d+) opus\/48000\/2\r\n/gim,(line,id)=>{const re=new RegExp(`^a=fmtp:${id} .*\\r\\n`,'im');return re.test(d.sdp)?line:line+`a=fmtp:${id} minptime=10\r\n`}).replace(/^(a=fmtp:\d+ )(.*minptime.*)$/gim,(_,a,b)=>a+[...b.trim().split(';').filter(x=>!/^\s*(usedtx|useinbandfec|maxaveragebitrate)=/.test(x)),'useinbandfec=1','usedtx=1','maxaveragebitrate='+VOICE_RATE].join(';'))})
function link(peer,sid,caller){
 cut(peer)
 const pc=new RTCPeerConnection({iceServers:ice}),l={pc,sid,caller,pending:[]};mesh.set(peer,l)
 pc.onicecandidate=e=>{if(e.candidate)signal(peer,{kind:'voice',sid,candidate:e.candidate})}
 pc.ontrack=e=>{
  l.receiver=e.receiver;l.audio=new Audio();l.audio.srcObject=new MediaStream([e.track]);applyVolume(peer)
  const out=pref.get('audio',{}).output;if(out)l.audio.setSinkId?.(out).catch(()=>{})
  l.audio.play().catch(()=>toast('Click anywhere to hear voice'))
 }
 pc.onconnectionstatechange=()=>{
  if(mesh.get(peer)!==l)return
  if(pc.connectionState==='connected')l.tries=0
  // Only the caller retries, so both sides never restart at once.
  if(pc.connectionState==='failed'&&caller&&member(peer))setTimeout(()=>{if(mesh.get(peer)===l)callPeer(peer)},1500)
  changed()
 }
 return l
}
async function callPeer(peer){
 const l=link(peer,crypto.randomUUID(),true),track=voice.mic?.getAudioTracks()[0]
 l.pc.addTransceiver(track??'audio',{direction:'sendrecv'})
 await l.pc.setLocalDescription(tuneVoice(await l.pc.createOffer()))
 signal(peer,{kind:'voice',sid:l.sid,description:l.pc.localDescription})
}
const cut=peer=>{const l=mesh.get(peer);if(!l)return;mesh.delete(peer);l.pc.onconnectionstatechange=null;l.pc.close();if(l.audio)l.audio.srcObject=null}
const candidate=async(l,c)=>{if(l.pc.remoteDescription)await l.pc.addIceCandidate(c).catch(()=>{});else if(l.pending.length<200)l.pending.push(c)}
const flush=async l=>{for(const c of l.pending.splice(0))await l.pc.addIceCandidate(c).catch(()=>{})}
export const volume=user=>pref.get('volume',{})[user]??1
export function setVolume(user,v){pref.set('volume',{...pref.get('volume',{}),[user]:v});for(const p of mesh.keys())applyVolume(p);changed()}
function applyVolume(peer){const l=mesh.get(peer);if(l?.audio){l.audio.volume=volume(member(peer)?.user);l.audio.muted=voice.deaf}}
async function onVoice(from,d){
 if(d.candidate){const l=mesh.get(from);if(l?.sid===d.sid)await candidate(l,d.candidate);return}
 if(d.description?.type==='offer'){
  const l=link(from,d.sid,false)
  await l.pc.setRemoteDescription(d.description)
  const t=l.pc.getTransceivers()[0];t.direction='sendrecv'
  if(voice.mic)await t.sender.replaceTrack(voice.mic.getAudioTracks()[0])
  await flush(l);await l.pc.setLocalDescription(tuneVoice(await l.pc.createAnswer()))
  signal(from,{kind:'voice',sid:l.sid,description:l.pc.localDescription})
 }else if(d.description?.type==='answer'){const l=mesh.get(from);if(l?.sid===d.sid&&l.pc.signalingState==='have-local-offer'){await l.pc.setRemoteDescription(d.description);await flush(l)}}
}

// --- Screen and camera: one-way connections, opened only when someone watches
const even=n=>Math.max(2,Math.round(n/2)*2),shrink=(s,k)=>({width:even(s.width*k),height:even(s.height*k)})
const key=(peer,kind)=>peer+':'+kind
function closeOut(k){const o=outs.get(k);if(o){outs.delete(k);o.pc.onconnectionstatechange=null;o.pc.close();changed()}}
function closeIn(k){const i=voice.ins.get(k);if(i){voice.ins.delete(k);clearTimeout(i.timer);i.pc?.close();changed()}}
async function serve(peer,kind,sid){
 const source=voice[kind];if(!source)return
 const k=key(peer,kind);closeOut(k)
 const pc=new RTCPeerConnection({iceServers:ice}),o={pc,sid,pending:[],adapt:source.settings.adapt?adapter():null};outs.set(k,o)
 pc.onicecandidate=e=>{if(e.candidate)signal(peer,{kind,sid,candidate:e.candidate,sender:true})}
 pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState)&&outs.get(k)===o)closeOut(k)}
 const s=source.settings
 for(const t of source.stream.getTracks()){
  const sender=pc.addTrack(t,source.stream)
  if(t.kind==='audio'){const p=sender.getParameters();for(const e of p.encodings)e.maxBitrate=s.audio;await sender.setParameters(p)}
  else{o.resize=()=>o.chain=(o.chain??Promise.resolve()).then(()=>pc.signalingState==='closed'?0:configureVideo(sender,source.probe.videoWidth||s.width,source.probe.videoHeight||s.height,{...s,...shrink(s,o.adapt?.scale??1),adaptive:false})).catch(()=>{});await o.resize()}
 }
 const plan=await planOffer(pc,s.codec??'auto',{width:s.width,height:s.height,framerate:s.fps,bitrate:s.bitrate})
 await pc.setLocalDescription(await pc.createOffer())
 if(outs.get(k)!==o)return
 signal(peer,{kind,sid,sender:true,description:pc.localDescription,plan,budget:s.audio});changed()
}
// How long received video waits before it is shown. More hides an uneven connection, less feels more direct.
const buffer=i=>{const ms=pref.get('buffer',0);for(const r of i.pc?.getReceivers()??[])if('jitterBufferTarget' in r)try{r.jitterBufferTarget=ms||null}catch{/* The browser keeps its own choice. */}}
export function setBuffer(ms){pref.set('buffer',ms);for(const i of voice.ins.values())buffer(i);changed()}
export function watch(peer,kind){
 const m=member(peer);if(!m)return
 const k=key(peer,kind);closeIn(k);wanted.add(m.user+':'+kind)
 const i={sid:crypto.randomUUID(),pending:[],peer,kind,user:m.user};voice.ins.set(k,i)
 signal(peer,{kind,sid:i.sid,watch:true})
 i.timer=setTimeout(()=>{if(voice.ins.get(k)===i&&!i.stream){i.failed=true;changed()}},20000)
 changed()
}
export function unwatch(peer,kind){const m=member(peer);if(m)wanted.delete(m.user+':'+kind);signal(peer,{kind,stop:true,sid:voice.ins.get(key(peer,kind))?.sid});closeIn(key(peer,kind))}
async function onStream(from,d){
 if(!['screen','camera'].includes(d.kind))return
 const k=key(from,d.kind)
 if(d.watch)return serve(from,d.kind,d.sid)
 if(d.slow!==undefined){const o=outs.get(k);if(o?.sid===d.sid)o.slow=d.slow===true;return}
 if(d.stop){if(outs.get(k)?.sid===d.sid)closeOut(k);return}
 if(!d.sender){
  const o=outs.get(k);if(o?.sid!==d.sid)return
  if(d.candidate)await candidate(o,d.candidate)
  else if(d.description?.type==='answer'&&o.pc.signalingState==='have-local-offer'){await o.pc.setRemoteDescription(d.description);await flush(o)}
  return
 }
 // Accept a stream only if this person asked for it.
 const i=voice.ins.get(k);if(i?.sid!==d.sid)return
 if(d.candidate){if(i.pc)await candidate(i,d.candidate);else i.pending.push(d.candidate);return}
 if(d.description?.type!=='offer'||i.pc)return
 const pc=i.pc=new RTCPeerConnection({iceServers:ice})
 pc.onicecandidate=e=>{if(e.candidate)signal(from,{kind:d.kind,sid:i.sid,candidate:e.candidate})}
 pc.ontrack=e=>{i.stream??=new MediaStream();i.stream.addTrack(e.track);if(e.track.kind==='audio')i.sound=true;i.failed=false;buffer(i);changed()}
 pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'&&voice.ins.get(k)===i){i.failed=true;changed()}}
 await pc.setRemoteDescription(d.description);await flush(i)
 await planAnswer(pc,d.plan);await answer(pc,d.budget)
 signal(from,{kind:d.kind,sid:i.sid,description:pc.localDescription})
}
async function start(kind,stream,settings){
 const track=stream.getVideoTracks()[0]
 try{track.contentHint=settings.hint??profiles[settings.bitrate]?.[0]??'';for(const a of stream.getAudioTracks())a.contentHint='music'}catch{}
 const probe=document.createElement('video');probe.muted=true;probe.srcObject=stream;await probe.play().catch(()=>{})
 if(!voice.channel){stream.getTracks().forEach(t=>t.stop());return}
 probe.addEventListener('resize',()=>{for(const [k,o] of outs)if(k.endsWith(':'+kind))o.resize?.()})
 voice[kind]={stream,settings,probe};track.onended=()=>stopStream(kind)
 send('voice:state',flags());changed()
}
export async function shareScreen(preset,{codec,audio,adapt=true}){
 const p=presets.find(x=>x.id===preset)??presets[2]
 stopStream('screen')
 const size={width:{max:p.width},height:{max:p.height},frameRate:{max:p.fps}}
 const stream=await navigator.mediaDevices.getDisplayMedia({video:size,windowAudio:'window',systemAudio:'include',surfaceSwitching:'include',
  audio:audio?{echoCancellation:false,noiseSuppression:false,autoGainControl:false,restrictOwnAudio:true,channelCount:{ideal:2},sampleRate:{ideal:48000}}:false})
 // Some browsers apply these limits only after capture begins.
 await stream.getVideoTracks()[0].applyConstraints(size).catch(()=>{})
 await start('screen',stream,{...p,codec:p.codec??codec,audio:audio||48000,adapt})
}
export async function shareCamera(){
 if(voice.camera)return stopStream('camera')
 const id=pref.get('audio',{}).camera
 await start('camera',await navigator.mediaDevices.getUserMedia({video:{deviceId:id?{ideal:id}:undefined,width:{ideal:CAMERA.width},height:{ideal:CAMERA.height},frameRate:{max:CAMERA.fps}}}),{...CAMERA,audio:48000})
}
export function stopStream(kind){
 const s=voice[kind];if(!s)return
 voice[kind]=null;s.stream.getTracks().forEach(t=>{t.onended=null;t.stop()});s.probe.srcObject=null
 for(const k of [...outs.keys()])if(k.endsWith(':'+kind))closeOut(k)
 send('voice:state',flags());changed()
}

// --- Numbers shown on a stream. Media metrics only, never addresses.
async function measure(){
 for(const i of voice.ins.values()){
  if(!i.pc||i.pc.connectionState!=='connected')continue
  const stats=await i.pc.getStats().catch(()=>null);if(!stats)continue
  const v=[...stats.values()].find(r=>r.type==='inbound-rtp'&&r.kind==='video');if(!v)continue
  // Tell the sender when this computer drops frames it already received.
  const seen=(v.framesDecoded??0)+(v.framesDropped??0),lost=v.framesDropped??0,was=i.dropped;i.dropped={seen,lost}
  if(was&&seen-was.seen>10&&!document.hidden){const slow=(lost-was.lost)/(seen-was.seen)>.25;i.drops=slow?(i.drops??0)+1:0;if((i.drops>=2)!==!!i.slow){i.slow=i.drops>=2;signal(i.peer,{kind:i.kind,sid:i.sid,slow:i.slow})}}
  const bytes=[...stats.values()].filter(r=>r.type==='inbound-rtp').reduce((a,r)=>a+(r.bytesReceived||0),0),old=i.last
  i.last={bytes,at:v.timestamp}
  i.stats={width:v.frameWidth,height:v.frameHeight,fps:v.framesPerSecond,codec:stats.get(v.codecId)?.mimeType?.split('/')[1],kbps:old&&v.timestamp>old.at?Math.round((bytes-old.bytes)*8/(v.timestamp-old.at)):undefined,route:selectedRoute(stats)}
 }
 for(const o of outs.values()){
  if(!o.adapt||o.pc.connectionState!=='connected')continue
  const stats=await o.pc.getStats().catch(()=>null),rows=[...stats?.values()??[]],v=rows.find(r=>r.type==='outbound-rtp'&&r.kind==='video'),pair=rows.find(r=>r.type==='candidate-pair'&&r.nominated)
  if(!v)continue
  const source=voice[[...outs].find(e=>e[1]===o)?.[0].split(':')[1]],old=o.frames;o.frames={n:v.framesEncoded,at:v.timestamp}
  if(!old||!source||v.timestamp<=old.at)continue
  if(o.adapt.update({fps:(v.framesEncoded-old.n)*1000/(v.timestamp-old.at),target:source.settings.fps,reason:v.qualityLimitationReason,available:pair?.availableOutgoingBitrate,bitrate:source.settings.bitrate,slow:o.slow}))await o.resize?.()
 }
 let sent=0,at
 for(const l of [...mesh.values(),...outs.values()]){const stats=await l.pc.getStats().catch(()=>null);for(const r of stats?.values()??[])if(r.type==='outbound-rtp'){sent+=(r.bytesSent||0)-(l.seen?.get(r.id)??0);(l.seen??=new Map()).set(r.id,r.bytesSent||0);at=r.timestamp}}
 if(at){if(voice.sentAt&&at>voice.sentAt)voice.upload=Math.round(sent*8/(at-voice.sentAt));voice.sentAt=at}
 if(voice.channel)changed()
}

// --- Joining and leaving
export async function join(channel){
 if(voice.channel===channel&&voice.phase)return
 if(voice.channel)leave()
 voice.channel=channel;voice.phase='joining';changed()
 if(!navigator.mediaDevices){voice.muted=true;toast('Browsers only allow microphones on HTTPS or localhost')}
 else if(!voice.mic)try{await openMic()}catch(e){toast(e.name==='NotFoundError'?'No microphone found. You can still listen.':'Microphone blocked. You can still listen.')}
 if(voice.channel!==channel){return}
 send('voice:join',{channel,...flags()})
 clearInterval(loop);loop=setInterval(tick,150);globalThis.OpenStreamApp?.call?.(true)
}
function teardown(){for(const p of [...mesh.keys()])cut(p);for(const k of [...outs.keys()])closeOut(k);for(const k of [...voice.ins.keys()])closeIn(k)}
export function leave(quiet){
 if(!quiet)send('voice:leave',{})
 voice.channel=0;voice.phase='';voice.self='';voice.upload=voice.sentAt=undefined;teardown();stopStream('screen');stopStream('camera');wanted.clear()
 hooks.event.party?.({party:null,now:Date.now()});voice.mic?.getTracks().forEach(t=>t.stop());voice.mic=null;meter?.close().catch(()=>{});meter=null;clearInterval(loop);globalThis.OpenStreamApp?.call?.(false);voice.speaking=new Set();changed()
}
export function setMuted(on){voice.muted=on;if(!on)voice.deaf=false;pref.set('muted',on);refresh()}
export function setDeaf(on){voice.deaf=on;refresh()}
function refresh(){applyMic();for(const p of mesh.keys())applyVolume(p);if(voice.phase==='live')send('voice:state',flags());changed()}
const talk=on=>e=>{const p=ptt();if(!voice.channel||!p.on||e.code!==p.code||(on&&e.repeat))return;if(/^(INPUT|TEXTAREA)$/.test(e.target.tagName)&&on&&e.key.length===1)return;voice.talking=on;applyMic();changed()}
addEventListener('keydown',talk(true));addEventListener('keyup',talk(false));addEventListener('blur',()=>{if(voice.talking){voice.talking=false;applyMic()}})
addEventListener('pagehide',()=>{if(voice.channel)send('voice:leave',{})})
function follow(){
 // Cameras play by themselves. Screens start when chosen, and resume after a reconnect.
 const live=new Set()
 for(const m of here())if(m.peer!==voice.self)for(const kind of ['screen','camera'])if(m[kind]){
  const k=key(m.peer,kind);live.add(k)
  if(!voice.ins.has(k)&&voice.phase==='live'&&(kind==='camera'&&!voice.hideCameras||wanted.has(m.user+':'+kind)))watch(m.peer,kind)
 }
 for(const k of [...voice.ins.keys()])if(!live.has(k))closeIn(k)
}
hooks.sync.push(d=>{
 if(!d){leave(true);voice.members=new Map();return}
 voice.members=new Map(Object.entries(d.voice).map(([k,v])=>[+k,v]))
})
hooks.event['voice:ready']=d=>{
 if(voice.channel!==d.channel)return send('voice:leave',{})
 teardown();voice.self=d.peer;voice.phase='live';ice=d.ice;hooks.event.party?.(d)
 for(const p of d.peers)callPeer(p.peer).catch(()=>cut(p.peer))
}
hooks.event['voice:left']=d=>{if(d.reason)toast(d.reason);leave(true)}
hooks.event['voice:signal']=({from,data})=>{
 if(voice.phase!=='live')return
 ;(data.kind==='voice'?onVoice(from,data):onStream(from,data)).catch(()=>{const k=key(from,data.kind),i=voice.ins.get(k);if(i&&i.sid===data.sid){i.failed=true;changed()}})
}
hooks.event.voice=d=>{
 const before=voice.members.get(d.channel)??[]
 d.members.length?voice.members.set(d.channel,d.members):voice.members.delete(d.channel)
 for(const f of hooks.voice)f(d,before)
 if(d.channel!==voice.channel||voice.phase!=='live')return
 const now=new Set(d.members.map(m=>m.peer))
 for(const p of [...mesh.keys()])if(!now.has(p))cut(p)
 for(const k of [...outs.keys()])if(!now.has(k.split(':')[0]))closeOut(k)
 // Losing the streaming permission stops capture too.
 const me=d.members.find(m=>m.peer===voice.self)
 if(me&&voice.confirmed)for(const kind of ['screen','camera'])if(voice.confirmed[kind]&&!me[kind]&&voice[kind])stopStream(kind)
 voice.confirmed=me
 follow()
}
hooks.voice=[]
// After the server connection returns, join the same channel again.
hooks.reconnect=()=>{if(voice.channel&&voice.phase){voice.confirmed=null;send('voice:join',{channel:voice.channel,...flags()})}}
