import {state,hooks,changed,toast,pref} from './store.js'
import {send} from './api.js'
import {profiles,configureVideo,answer} from '../../pipeline.js'
import {ordered,planOffer,planAnswer} from '../../codecs.js'
import {adapter,ladder} from './adapt.js'
import {selectedRoute} from '../../session.js'
// The measured OpenStream presets, plus two for people with fast upload.
export const presets=[
 {id:'saver',name:'Saver',width:640,height:360,fps:24,bitrate:350000},
 {id:'ultra',name:'Ultra Saver',width:854,height:480,fps:24,bitrate:350000,codec:'AV1'},
 {id:'movie',name:'Movie',width:854,height:480,fps:24,bitrate:600000},
 {id:'cinema',name:'Movie HD',width:1280,height:720,fps:24,bitrate:600000},
 {id:'text',name:'Text',width:1280,height:720,fps:24,bitrate:600000,hint:'text'},
 {id:'hd',name:'HD',width:1280,height:720,fps:24,bitrate:1000000},
 {id:'motion',name:'Motion',width:854,height:480,fps:30,bitrate:1200000},
 {id:'smooth',name:'Smooth',width:1280,height:720,fps:60,bitrate:1500000,hint:'motion'},
 {id:'game',name:'Game',width:1280,height:720,fps:60,bitrate:3000000,hint:'motion'},
 {id:'full',name:'Full HD',width:1920,height:1080,fps:30,bitrate:4500000,hint:'detail'},
 {id:'gamehd',name:'Game HD',width:1920,height:1080,fps:60,bitrate:4500000,hint:'motion'}
]
const CAMERA={width:640,height:360,fps:24,bitrate:350000,hint:'motion'},VOICE_RATE=32000
export const voice={channel:0,self:'',phase:'',members:new Map(),muted:pref.get('muted',false),deaf:false,mic:null,screen:null,camera:null,speaking:new Set(),ins:new Map(),quality:null,talking:false}
state.voice=voice
const mesh=new Map(),outs=new Map(),wanted=new Set()
let ice=[],loop,meter,ticks=0
export const network=()=>ice
export const signal=(to,data)=>send('voice:signal',{to,data})
const flags=()=>({muted:voice.muted||voice.deaf,deaf:voice.deaf,screen:!!voice.screen,camera:!!voice.camera})
const here=()=>voice.members.get(voice.channel)??[]
export const member=peer=>here().find(m=>m.peer===peer)
const direct=kind=>[...outs].filter(([k])=>k.endsWith(':'+kind)).map(e=>e[1])
export const viewers=kind=>new Set(direct(kind).flatMap(o=>[o.peer,...o.kids])).size
export const passing=i=>[...outs.values()].filter(o=>o.from===i).length

// --- Microphone
export const ptt=()=>pref.get('ptt',{on:false,code:'Backquote'})
function applyMic(){for(const t of voice.mic?.getAudioTracks()??[])t.enabled=!voice.muted&&!voice.deaf&&(!ptt().on||voice.talking)}
// Joining and leaving start a new visit. A device that is allowed later belongs to the visit it was asked in.
let visit=0,asks=0
const release=stream=>stream.getTracks().forEach(t=>t.stop())
export const askMic=()=>{const p=pref.get('audio',{}),clean=p.clean!==false;return navigator.mediaDevices.getUserMedia({audio:{deviceId:p.input?{ideal:p.input}:undefined,echoCancellation:true,noiseSuppression:clean,autoGainControl:clean,channelCount:1}})}
// Loudness as a position from 0 to 100, over the range from -60 to -10 decibels.
export const loudness=rms=>Math.max(0,Math.min(100,(20*Math.log10(rms||1e-9)+60)*2))
const tuning=()=>{const p=pref.get('audio',{});return {gain:p.gain??1,gate:p.gate?10**((p.gate/2-60)/20):0}}
// Input volume and sensitivity. With both left alone the microphone is sent untouched.
export async function shape(stream,always){
 const {gain,gate}=tuning();if(!always&&gain===1&&!gate)return null
 let ctx
 try{
  ctx=new AudioContext();ctx.resume().catch(()=>{});await ctx.audioWorklet.addModule('/mic.js')
  if(ctx.state!=='running')await Promise.race([ctx.resume(),new Promise((_,no)=>setTimeout(no,1000))])
  const node=new AudioWorkletNode(ctx,'mic',{outputChannelCount:[1]}),out=ctx.createMediaStreamDestination(),tune=()=>{for(const [k,v] of Object.entries(tuning()))node.parameters.get(k).value=v}
  tune();ctx.createMediaStreamSource(stream).connect(node).connect(out);return {stream:out.stream,tune,close:()=>ctx.close().catch(()=>{})}
 }catch{ctx?.close().catch(()=>{});return null}
}
let shaped=null
const micTrack=()=>(shaped?.stream??voice.mic)?.getAudioTracks()[0]
export function tuneMic(){if(shaped)shaped.tune();else if(voice.mic&&(tuning().gain!==1||tuning().gate))return openMic()}
export async function openMic(){
 const at=visit,ask=++asks,next=await askMic(),better=at===visit&&ask===asks?await shape(next):null
 if(at!==visit||ask!==asks){better?.close();return release(next)}
 const old=voice.mic,worn=shaped;voice.mic=next;shaped=better;applyMic();old?.getTracks().forEach(t=>t.stop())
 for(const l of mesh.values())await l.pc.getSenders()[0]?.replaceTrack(micTrack())
 worn?.close()
 if(voice.mic===next)startMeter()
}
function startMeter(){
 meter?.close().catch(()=>{});meter=null
 try{meter=new AudioContext();const a=meter.createAnalyser();a.fftSize=512;meter.createMediaStreamSource(voice.mic).connect(a);meter.data=new Float32Array(512);meter.node=a}catch{meter=null}
}
function level(){if(!meter?.node)return 0;meter.node.getFloatTimeDomainData(meter.data);let s=0;for(const x of meter.data)s+=x*x;return Math.sqrt(s/512)}
function tick(){
 const now=new Set()
 if(level()>Math.max(.015,tuning().gate)&&voice.mic?.getAudioTracks()[0]?.enabled)now.add(voice.self)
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
 const l=link(peer,crypto.randomUUID(),true),track=micTrack()
 l.pc.addTransceiver(track??'audio',{direction:'sendrecv'})
 await l.pc.setLocalDescription(tuneVoice(await l.pc.createOffer()))
 signal(peer,{kind:'voice',sid:l.sid,description:l.pc.localDescription})
}
const cut=peer=>{const l=mesh.get(peer);if(!l)return;mesh.delete(peer);l.pc.onconnectionstatechange=null;l.pc.close();if(l.audio)l.audio.srcObject=null}
const candidate=async(l,c)=>{if(l.pc.remoteDescription)await l.pc.addIceCandidate(c).catch(()=>{});else if(l.pending.length<200)l.pending.push(c)}
const flush=async l=>{for(const c of l.pending.splice(0))await l.pc.addIceCandidate(c).catch(()=>{})}
export const volume=user=>pref.get('volume',{})[user]??1
export const setLoud=()=>{for(const p of mesh.keys())applyVolume(p)}
export function setVolume(user,v){pref.set('volume',{...pref.get('volume',{}),[user]:v});for(const p of mesh.keys())applyVolume(p);changed()}
function applyVolume(peer){const l=mesh.get(peer);if(l?.audio){l.audio.volume=volume(member(peer)?.user)*(pref.get('audio',{}).volume??1);l.audio.muted=voice.deaf}}
async function onVoice(from,d){
 if(d.candidate){const l=mesh.get(from);if(l?.sid===d.sid)await candidate(l,d.candidate);return}
 if(d.description?.type==='offer'){
  const l=link(from,d.sid,false)
  await l.pc.setRemoteDescription(d.description)
  const t=l.pc.getTransceivers()[0];t.direction='sendrecv'
  if(voice.mic)await t.sender.replaceTrack(micTrack())
  await flush(l);await l.pc.setLocalDescription(tuneVoice(await l.pc.createAnswer()))
  signal(from,{kind:'voice',sid:l.sid,description:l.pc.localDescription})
 }else if(d.description?.type==='answer'){const l=mesh.get(from);if(l?.sid===d.sid&&l.pc.signalingState==='have-local-offer'){await l.pc.setRemoteDescription(d.description);await flush(l)}}
}

// --- Screen and camera: one-way connections, opened only when someone watches
const even=n=>Math.max(2,Math.round(n/2)*2),shrink=(s,k)=>({width:even(s.width*k),height:even(s.height*k)})
const key=(peer,kind)=>peer+':'+kind
function closeOut(k){const o=outs.get(k);if(o){outs.delete(k);o.pc.onconnectionstatechange=null;o.pc.close();changed()}}
function closeIn(k){
 const i=voice.ins.get(k);if(!i)return
 voice.ins.delete(k);clearTimeout(i.timer);clearTimeout(i.backup);drop(i);i.pc?.close();i.prev?.pc.close();changed()
}
// --- Passing a stream on. With "send once", a viewer who agreed forwards it to at most two others, one step deep.
const KIDS=2
export const helps=()=>pref.get('pass',false)
export function setHelps(on){pref.set('pass',on);for(const i of voice.ins.values()){if(i.from===i.peer)signal(i.peer,{kind:i.kind,sid:i.sid,pass:on});if(!on)drop(i)}changed()}
function drop(i){for(const [k,o] of [...outs])if(o.from===i){signal(o.peer,{kind:i.kind,sid:o.sid,origin:i.peer,sender:true,gone:true});closeOut(k)}}
// Viewers who joined before a helper was ready move over to it. They keep the old picture until the new one arrives.
function balance(kind){
 if(!voice[kind]?.settings.once)return
 for(const o of direct(kind)){
  if(o.pass||o.only||o.moving||o.kids.size||o.pc.connectionState!=='connected')continue
  const helper=direct(kind).find(h=>h.pass&&h.kids.size<KIDS&&h.pc.connectionState==='connected');if(!helper)return
  o.moving=true;helper.kids.add(o.peer);signal(o.peer,{kind,sid:o.sid,sender:true,via:helper.peer})
 }
}
const forget=(peer,kind)=>{for(const o of direct(kind))o.kids.delete(peer)}
const reply=(i,data)=>signal(i.from,{kind:i.kind,sid:i.sid,origin:i.from===i.peer?undefined:i.peer,...data})
// Another person's settings arrive over the network, so keep them within what this app would send.
function quality(q){
 const n=(v,min,max,d)=>Number.isFinite(v)?Math.min(max,Math.max(min,v)):d
 return {width:n(q?.width,16,1920,854),height:n(q?.height,16,1080,480),fps:n(q?.fps,1,60,24),bitrate:n(q?.bitrate,50000,4500000,600000),audio:n(q?.audio,16000,96000,48000),codec:['AV1','H264','H265','VP9','VP8','best'].includes(q?.codec)?q.codec:'auto',hint:['text','motion','detail'].includes(q?.hint)?q.hint:'',adapt:q?.adapt!==false}
}
const smooth=async(method,name,s)=>{try{const {width,height,fps:framerate,bitrate}=s,x=await navigator.mediaCapabilities[method]({type:'webrtc',video:{contentType:'video/'+name,width,height,framerate,bitrate}});return x.supported&&x.smooth}catch{return false}}
function prefer(pc,list,never){try{const t=pc.getTransceivers().find(t=>(t.sender.track??t.receiver.track)?.kind==='video');let codecs=RTCRtpReceiver.getCapabilities('video').codecs.filter(c=>c.mimeType!=='video/'+never);for(const n of list.toReversed())codecs=ordered(codecs,n);t.setCodecPreferences(codecs)}catch{/* The browser keeps its own order. */}}
// Both codecs were agreed at the start, so changing needs no new connection and does not interrupt the picture.
async function setCodec(sender,name){
 try{const p=sender.getParameters(),c=p.codecs.find(c=>c.mimeType==='video/'+name);if(!c||p.encodings[0].codec?.mimeType===c.mimeType)return;for(const e of p.encodings)e.codec=c;await sender.setParameters(p)}catch{/* Older browsers stay with the first codec. */}
}
// Best picture: AV1 first, then VP9. Measured from 480p24 to 1080p60, where both need clearly less than VP8.
async function serve(peer,kind,sid,from,pass,only){
 const source=from?{stream:from.stream,settings:from.quality,probe:{get videoWidth(){return from.stats?.width},get videoHeight(){return from.stats?.height}}}:voice[kind];if(!source)return
 const origin=from?.peer,k=key(peer,kind)+(from?':'+origin:'');closeOut(k)
 const pc=new RTCPeerConnection({iceServers:ice}),o={pc,sid,peer,from,source,pass,only,kids:new Set(),pending:[],adapt:null};outs.set(k,o)
 pc.onicecandidate=e=>{if(e.candidate)signal(peer,{kind,sid,origin,candidate:e.candidate,sender:true})}
 pc.onconnectionstatechange=()=>{if(outs.get(k)!==o)return;if(['failed','closed'].includes(pc.connectionState))closeOut(k);else if(pc.connectionState==='connected'&&!from)balance(kind)}
 const s=source.settings,best=s.codec==='best'&&await smooth('encodingInfo','AV1',s);if(outs.get(k)!==o)return
 if(s.adapt||best)o.adapt=adapter(ladder(best,s.adapt))
 for(const t of source.stream.getTracks()){
  const sender=pc.addTrack(t,source.stream)
  if(t.kind==='audio'){const p=sender.getParameters();for(const e of p.encodings)e.maxBitrate=s.audio;await sender.setParameters(p)}
  else{o.resize=()=>o.chain=(o.chain??Promise.resolve()).then(()=>pc.signalingState==='closed'?0:configureVideo(sender,source.probe.videoWidth||s.width,source.probe.videoHeight||s.height,{...s,...shrink(s,o.adapt?.scale??1),adaptive:false})).then(()=>best&&pc.signalingState!=='closed'&&setCodec(sender,o.adapt.codec)).catch(()=>{});await o.resize()}
 }
 if(best)prefer(pc,['AV1','VP9'])
 const plan=best?{choice:'best'}:await planOffer(pc,s.codec==='best'?'auto':s.codec??'auto',{width:s.width,height:s.height,framerate:s.fps,bitrate:s.bitrate})
 await pc.setLocalDescription(await pc.createOffer())
 if(outs.get(k)!==o)return
 const {width,height,fps,bitrate,audio,codec,hint,adapt}=s
 signal(peer,{kind,sid,origin,sender:true,description:pc.localDescription,plan,budget:s.audio,quality:{width,height,fps,bitrate,audio,codec,hint,adapt}});changed()
}
// How long received video waits before it is shown. More hides an uneven connection, less feels more direct.
const buffer=i=>{const ms=pref.get('buffer',0);for(const r of i.pc?.getReceivers()??[])if('jitterBufferTarget' in r)try{r.jitterBufferTarget=ms||null}catch{/* The browser keeps its own choice. */}}
export function setBuffer(ms){pref.set('buffer',ms);for(const i of voice.ins.values())buffer(i);changed()}
// keep: go on showing the last picture while a replacement connects.
export function watch(peer,kind,only,keep){
 const m=member(peer);if(!m)return
 const k=key(peer,kind),was=voice.ins.get(k),prev=keep&&was?was.live?was:was.prev:undefined
 if(prev&&was===prev){clearTimeout(was.timer);clearTimeout(was.backup);drop(was)}else{if(prev)was.prev=null;closeIn(k)}
 wanted.add(m.user+':'+kind)
 const i={sid:crypto.randomUUID(),pending:[],peer,from:peer,kind,user:m.user,prev};voice.ins.set(k,i)
 if(only instanceof Object){i.from=only.via;reply(i,{watch:true})}else signal(peer,{kind,sid:i.sid,watch:true,pass:helps(),only:!!only})
 i.timer=setTimeout(()=>{if(voice.ins.get(k)===i&&!i.stream){i.failed=true;changed()}},20000)
 changed()
}
export function unwatch(peer,kind){const m=member(peer),i=voice.ins.get(key(peer,kind));if(m)wanted.delete(m.user+':'+kind);signal(peer,{kind,stop:true,sid:i?.sid});if(i&&i.from!==peer)reply(i,{stop:true});closeIn(key(peer,kind))}
// Media is flowing on the new connection, so the old one can go.
function arrived(i){
 if(i.live||voice.ins.get(key(i.peer,i.kind))!==i)return
 i.live=true;const old=i.prev;i.prev=null
 if(old){old.pc.close();if(old.from===i.peer&&i.from!==i.peer)signal(i.peer,{kind:i.kind,sid:old.sid,moved:true})}
 changed()
}
export const picture=i=>i?.prev?.stream??i?.stream
async function onStream(from,d){
 if(!['screen','camera'].includes(d.kind))return
 const relayed=typeof d.origin==='string',k=key(from,d.kind)+(relayed?':'+d.origin:'')
 if(d.watch&&relayed){
  // Asked to pass on something this person is watching.
  const i=voice.ins.get(key(d.origin,d.kind))
  if(helps()&&i?.stream&&i.quality&&i.from===i.peer&&passing(i)-outs.has(k)<KIDS)return serve(from,d.kind,d.sid,i)
  return signal(from,{kind:d.kind,sid:d.sid,origin:d.origin,sender:true,gone:true,only:true})
 }
 if(d.watch){
  forget(from,d.kind)
  const helper=voice[d.kind]?.settings.once&&!d.only&&direct(d.kind).find(o=>o.pass&&o.peer!==from&&o.kids.size<KIDS&&o.pc.connectionState==='connected')
  if(!helper)return serve(from,d.kind,d.sid,null,d.pass===true,d.only===true)
  closeOut(k);helper.kids.add(from);changed();return signal(from,{kind:d.kind,sid:d.sid,sender:true,via:helper.peer})
 }
 if(typeof d.pass==='boolean'){const o=outs.get(k);if(o?.sid===d.sid){o.pass=d.pass;balance(d.kind)}return}
 if(d.moved){if(outs.get(k)?.sid===d.sid)closeOut(k);return}
 if(d.slow!==undefined){const o=outs.get(k);if(o?.sid===d.sid)o.slow=d.slow===true;return}
 if(d.stop){if(!relayed||outs.get(k)?.sid===d.sid)closeOut(k);if(!relayed)forget(from,d.kind);changed();return}
 if(!d.sender){
  const o=outs.get(k);if(o?.sid!==d.sid)return
  if(d.candidate)await candidate(o,d.candidate)
  else if(d.description?.type==='answer'&&o.pc.signalingState==='have-local-offer'){await o.pc.setRemoteDescription(d.description);await flush(o)}
  return
 }
 // Accept a stream only if this person asked for it.
 const i=voice.ins.get(key(relayed?d.origin:from,d.kind));if(i?.sid!==d.sid||i.from!==from)return
 // Only a helper may send someone back to the source. From the source itself it could loop.
 if(d.gone&&!relayed)return
 if(d.gone)return watch(i.peer,i.kind,d.only===true,true)
 if(d.via){
  if(relayed)return
  if(d.via===voice.self||!member(d.via))return watch(i.peer,i.kind,true,true)
  // If the helper cannot deliver, go straight to the source.
  let n=i
  if(i.pc){watch(i.peer,i.kind,{via:d.via},true);n=voice.ins.get(key(i.peer,i.kind))}else{i.from=d.via;reply(i,{watch:true})}
  n.backup=setTimeout(()=>{if(voice.ins.get(key(n.peer,n.kind))===n&&!n.live)watch(n.peer,n.kind,true,true)},8000)
  return
 }
 if(d.candidate){if(i.pc)await candidate(i,d.candidate);else i.pending.push(d.candidate);return}
 if(d.description?.type!=='offer'||i.pc)return
 const pc=i.pc=new RTCPeerConnection({iceServers:ice})
 pc.onicecandidate=e=>{if(e.candidate)reply(i,{candidate:e.candidate})}
 pc.ontrack=e=>{i.stream??=new MediaStream();i.stream.addTrack(e.track);if(e.track.kind==='audio')i.sound=true;i.failed=false;buffer(i);if(e.track.kind==='video')e.track.onunmute=()=>arrived(i);changed()}
 pc.onconnectionstatechange=()=>{if(pc.connectionState!=='failed'||voice.ins.get(key(i.peer,i.kind))!==i)return;if(i.from!==i.peer)return watch(i.peer,i.kind,true,true);i.failed=true;drop(i);changed()}
 await pc.setRemoteDescription(d.description);await flush(i)
 i.quality=quality(d.quality);if(d.plan?.choice==='best'){/* Left out completely, or the sender could return to it later. */if(!await smooth('decodingInfo','AV1',i.quality))prefer(pc,['VP9'],'AV1')}else await planAnswer(pc,d.plan);await answer(pc,d.budget)
 reply(i,{description:pc.localDescription})
}
async function start(kind,stream,settings,at){
 const track=stream.getVideoTracks()[0]
 try{track.contentHint=settings.hint??profiles[settings.bitrate]?.[0]??'';for(const a of stream.getAudioTracks())a.contentHint='music'}catch{}
 const probe=document.createElement('video');probe.muted=true;probe.srcObject=stream;await probe.play().catch(()=>{})
 if(at!==visit)return release(stream)
 probe.addEventListener('resize',()=>{for(const [k,o] of outs)if(k.endsWith(':'+kind))o.resize?.()})
 voice[kind]={stream,settings,probe};track.onended=()=>stopStream(kind)
 send('voice:state',flags());changed()
}
export async function shareScreen(preset,{codec,audio,adapt=true,once=false}){
 const p=presets.find(x=>x.id===preset)??presets[2]
 stopStream('screen')
 const size={width:{max:p.width},height:{max:p.height},frameRate:{max:p.fps}}
 const at=visit,stream=await navigator.mediaDevices.getDisplayMedia({video:size,windowAudio:'window',systemAudio:'include',surfaceSwitching:'include',
  audio:audio?{echoCancellation:false,noiseSuppression:false,autoGainControl:false,restrictOwnAudio:true,channelCount:{ideal:2},sampleRate:{ideal:48000}}:false})
 // Some browsers apply these limits only after capture begins.
 await stream.getVideoTracks()[0].applyConstraints(size).catch(()=>{})
 await start('screen',stream,{...p,codec:p.codec??codec,audio:audio||48000,adapt,once},at)
}
export async function shareCamera(){
 if(voice.camera)return stopStream('camera')
 const id=pref.get('audio',{}).camera,at=visit
 await start('camera',await navigator.mediaDevices.getUserMedia({video:{deviceId:id?{ideal:id}:undefined,width:{ideal:CAMERA.width},height:{ideal:CAMERA.height},frameRate:{max:CAMERA.fps}}}),{...CAMERA,audio:48000},at)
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
  if(was&&seen-was.seen>10&&!document.hidden){const slow=(lost-was.lost)/(seen-was.seen)>.25;i.drops=slow?(i.drops??0)+1:0;if((i.drops>=2)!==!!i.slow){i.slow=i.drops>=2;reply(i,{slow:i.slow})}}
  const bytes=[...stats.values()].filter(r=>r.type==='inbound-rtp').reduce((a,r)=>a+(r.bytesReceived||0),0),old=i.last
  i.last={bytes,at:v.timestamp};const size=i.stats?.width+'x'+i.stats?.height
  i.stats={width:v.frameWidth,height:v.frameHeight,fps:v.framesPerSecond,codec:stats.get(v.codecId)?.mimeType?.split('/')[1],kbps:old&&v.timestamp>old.at?Math.round((bytes-old.bytes)*8/(v.timestamp-old.at)):undefined,route:selectedRoute(stats)}
  // Whoever this is passed on to follows a change of shape or size.
  if(size!==v.frameWidth+'x'+v.frameHeight)for(const o of outs.values())if(o.from===i)o.resize?.()
 }
 for(const o of outs.values()){
  if(!o.adapt||o.pc.connectionState!=='connected')continue
  const stats=await o.pc.getStats().catch(()=>null),rows=[...stats?.values()??[]],v=rows.find(r=>r.type==='outbound-rtp'&&r.kind==='video'),pair=rows.find(r=>r.type==='candidate-pair'&&r.nominated)
  if(!v)continue
  const source=o.source,old=o.frames;o.frames={n:v.framesEncoded,at:v.timestamp}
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
 const at=++visit;voice.channel=channel;voice.phase='joining';changed()
 if(!navigator.mediaDevices){voice.muted=true;toast('Browsers only allow microphones on HTTPS or localhost')}
 else if(!voice.mic)try{await openMic()}catch(e){if(at===visit)toast(e.name==='NotFoundError'?'No microphone found. You can still listen.':'Microphone blocked. You can still listen.')}
 if(at!==visit)return
 send('voice:join',{channel,...flags()})
 clearInterval(loop);loop=setInterval(tick,150);globalThis.OpenStreamApp?.call?.(true)
}
function teardown(){for(const p of [...mesh.keys()])cut(p);for(const k of [...outs.keys()])closeOut(k);for(const k of [...voice.ins.keys()])closeIn(k)}
export function leave(quiet){
 if(!quiet)send('voice:leave',{})
 visit++;voice.channel=0;voice.phase='';voice.self='';voice.upload=voice.sentAt=undefined;teardown();stopStream('screen');stopStream('camera');wanted.clear()
 hooks.event.party?.({party:null,now:Date.now()});voice.mic?.getTracks().forEach(t=>t.stop());voice.mic=null;shaped?.close();shaped=null;meter?.close().catch(()=>{});meter=null;clearInterval(loop);globalThis.OpenStreamApp?.call?.(false);voice.speaking=new Set();changed()
}
export function setMuted(on){voice.muted=on;if(!on)voice.deaf=false;pref.set('muted',on);refresh()}
export function setDeaf(on){voice.deaf=on;refresh()}
function refresh(){applyMic();for(const p of mesh.keys())applyVolume(p);if(voice.phase==='live')send('voice:state',flags());changed()}
const talk=on=>e=>{const p=ptt();if(!voice.channel||!p.on||e.code!==p.code||(on&&e.repeat))return;if(/^(INPUT|TEXTAREA)$/.test(e.target.tagName)&&on&&e.key.length===1)return;voice.talking=on;applyMic();changed()}
addEventListener('keydown',talk(true));addEventListener('keyup',talk(false));addEventListener('blur',()=>{if(voice.talking){voice.talking=false;applyMic()}})
// The same shortcuts as in Discord.
addEventListener('keydown',e=>{if(!voice.channel||!(e.ctrlKey||e.metaKey)||!e.shiftKey||e.repeat||!['KeyM','KeyD'].includes(e.code))return;e.preventDefault();if(e.code==='KeyM')setMuted(!voice.muted&&!voice.deaf);else setDeaf(!voice.deaf)})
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
 if(data.kind==='file')return void hooks.film?.(from,data)?.catch?.(()=>{})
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
 for(const o of outs.values())for(const p of o.kids)if(!now.has(p))o.kids.delete(p)
 for(const i of [...voice.ins.values()])if(!now.has(i.from)&&now.has(i.peer))watch(i.peer,i.kind,false,true)
 // Losing the streaming permission stops capture too.
 const me=d.members.find(m=>m.peer===voice.self)
 if(me&&voice.confirmed)for(const kind of ['screen','camera'])if(voice.confirmed[kind]&&!me[kind]&&voice[kind])stopStream(kind)
 voice.confirmed=me
 follow()
}
hooks.voice=[]
// After the server connection returns, join the same channel again.
hooks.reconnect=()=>{if(voice.channel&&voice.phase){voice.confirmed=null;send('voice:join',{channel:voice.channel,...flags()})}}
