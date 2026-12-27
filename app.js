import {setupComparison} from './summary.js'
import {session,selectedRoute} from './session.js'
import {createGPU} from './gpu.js'
import {profiles,configureVideo,answer,bufferCost} from './pipeline.js'
import {planOffer,planAnswer,frameCost} from './codecs.js'
import {renderer} from './renderer.js'
const $=id=>document.getElementById(id),v=document.querySelector('video'),c=document.querySelector('canvas')
const invite=location.hash.slice(1),peers=new Map(),viewers=new Set()
window.addEventListener('hashchange',()=>location.reload())
let host=!invite,manual=false,syncing=false,videoH=480,videoW=854,fpsLimit=24,audioTrack,original, socket,stream,ice=[],relay,track,interval,prev=new Map()
setupComparison($('compare'),$('results'),$('explanation'))
const attempt=session()
const status=t=>$('status').textContent=t
const note=t=>$('note').textContent=t
const endings={
 left:['Session ended','Start again to open a new room or a fresh invite.'],
 stopped:['Screen sharing stopped','Start a new share when you are ready.'],
 cancelled:['Capture cancelled','Select a tab or window and allow sharing to try again.'],
 capture:['Capture unavailable','Check screen recording permissions and try another tab.'],
 file:['Invalid connection file','Start again with a fresh invite and its matching reply.'],
 route:['Unable to connect','No network route. Try another browser or a hosted room with TURN.'],
 failed:['Connection failed','Try a fresh invite. If direct pairing fails again, try another network or a hosted room with TURN.'],
 closed:['Disconnected','The room or connection closed. Ask the host for a new link or invite.'],
 room:['Room unavailable','The room is closed or full. Check with the host.'],
 resized:['Share ended','The source grew beyond the relay limit. Restart with a smaller window.']
}
function finish(reason){
 if(attempt.ended)return
 attempt.finish(reason)
 const [title,hint]=endings[reason]
 clearInterval(poll)
 clearInterval(syncTimer);clearTimeout(probeTimer)
 if(channel)channel.onclose=null
 if(socket){socket.onclose=null;socket.onmessage=null;socket.close()}
 cleanup()
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
 v.pause();v.onerror=null;v.removeAttribute('src');v.load();v.hidden=true
 if(objectUrl)URL.revokeObjectURL(objectUrl)
 if($('download').href)URL.revokeObjectURL($('download').href)
 $('download').removeAttribute('href')
 $('copy').onclick=null;delete $('copy').dataset.link
 if(invite)history.replaceState(null,'',location.pathname)
 for(const id of ['sender','pair','stop','sound','movie','previewControl','filters','full','bufferControl','audioHint','routeInfo'])$(id).hidden=true
 $('empty').hidden=true;$('end').hidden=false
 $('outcome').textContent=title;$('advice').textContent=hint
 $('title').textContent='Session report'
 $('saveStats').disabled=false;$('saveStats').hidden=false
 $('diagnostics').hidden=false
 $('logState').textContent=historySamples.length+' samples · Save before starting again or closing'
 for(const id of ['flow','warning','gpuInfo','note'])$(id).textContent=''
 status(title)
}
function error(e){
 if(attempt.ended)return
 if(attempt.report().stage==='capture'){
  finish(['AbortError','NotAllowedError'].includes(e?.name)?'cancelled':'capture')
 }else finish('failed')
}
// Carry only local controls across a clean restart. Never reuse a room or capture.
const controls=['rate','codec','route','audio','audioRate','adaptive']
$('again').onclick=()=>{
 const prefs={}
 if(host)for(const id of controls){
  const el=$(id)
  prefs[id]=el.type==='checkbox'?el.checked:el.value
 }
 history.replaceState({prefs},'',location.pathname)
 location.reload()
}
$('discard').onclick=()=>location.reload()
function audioHint(){
 if(syncing||attempt.ended)return
 const a=attempt.audio
 $('audioHint').textContent=host?
  a.requested&&!a.captured?'No shared audio. Share again and select tab audio in the picker.':''
  :a.received?v.muted?'Audio track received. Click Enable sound.':'':'No audio track yet. Ask the host to share tab audio.'
}

let audioBudget=48000
const videoBudget=()=>Number($('rate').selectedOptions[0].dataset.rate||$('rate').value)
function showBudget(){
 const total=videoBudget()+($('audio').checked?Number($('audioRate').value):0)
 $('budget').textContent=total/1000+' kbps per viewer before overhead'+($('rate').value==='ultra'&&$('route').selectedIndex!==1?' · Check the negotiated codec during playback.':'')
}
let savedCodec
$('rate').onchange=()=>{
 if(savedCodec!==undefined){$('codec').value=savedCodec;savedCodec=undefined}
 if($('rate').value==='ultra'){savedCodec=$('codec').value;$('codec').value='AV1'}
 showBudget()
}
$('codec').onchange=()=>{savedCodec=undefined}
$('sender').addEventListener('change',showBudget)
showBudget()
const receivers=new Set()
$('audio').onchange=()=>{$('soundBudget').hidden=!$('audio').checked}
try{
 if(RTCRtpSender.getCapabilities('video').codecs.some(c=>c.mimeType.toUpperCase()==='VIDEO/H265'))
  $('codec').querySelector('[value=H265]').hidden=false
}catch{}
function tuneBuffer(r){
 if(!r||!('jitterBufferTarget' in r))return
 receivers.add(r);$('bufferControl').hidden=false
 try{r.jitterBufferTarget=$('buffer').value?+$('buffer').value:null}catch{$('bufferControl').hidden=true}
}
$('buffer').onchange=()=>receivers.forEach(tuneBuffer)
function received(t){
 if(attempt.ended)return
 if(t.kind==='video'){
  if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(attempt.frame)
  else v.addEventListener('loadeddata',attempt.frame,{once:true})
 }
 if(t.kind==='audio'){
  audioTrack=t;attempt.audio.received=true;attempt.audio.muted=v.muted;audioHint()
  $('sound').hidden=false
  $('sound').onclick=async()=>{v.muted=!v.muted;await v.play();attempt.audio.muted=v.muted;audioHint();$('sound').textContent=v.muted?'Enable sound':'Mute sound'}
 }
 if(!v.srcObject)play(new MediaStream([t]))
 else if(!v.srcObject.getTracks().includes(t))v.srcObject.addTrack(t)
}
function previewControls(){
 $('previewControl').hidden=!host||syncing
 $('filters').hidden=syncing||(host&&!$('preview').checked)
 if($('filters').hidden){$('mode').value='Native';$('mode').dispatchEvent(new Event('change'))}
}
$('preview').onchange=previewControls
function play(s){
 previewControls()
 $('empty').hidden=true;v.srcObject=s;v.play().catch(error)
}
function send(m){socket.send(JSON.stringify(m))}
function count(){status((relay?'Relay':'Direct')+' · '+viewers.size+' watching')}
let demoSource=false,draws=0
function pattern(){
 demoSource=true
 const p=document.createElement('canvas');p.width=videoW;p.height=videoH
 const g=p.getContext('2d');g.scale(videoW/854,videoH/480)
 // One clock. Firefox may discard every other frame with a second
 // captureStream(fps) timer running at the same nominal frequency.
 const output=p.captureStream()
 interval=setInterval(()=>{
  draws++
  const t=performance.now()/1000
  g.fillStyle='#101a2b';g.fillRect(0,0,854,480)
  for(let i=0;i<854;i+=4){g.fillStyle=i%8?'#397a82':'#76f0ce';g.fillRect(i,320,2,80)}
  g.fillStyle='#78e7c6';g.beginPath();g.arc(427+330*Math.sin(t),230,46,0,Math.PI*2);g.fill()
  g.fillStyle='white';g.font='bold 36px sans-serif';g.fillText('OpenStream   /   Motion test',40,80)
  g.font='16px monospace';g.fillText(videoH+'p   •   '+t.toFixed(2)+' s   /   Fine text 0123456789',40,128)
 },1000/fpsLimit)
 return output
}
async function start(demo){
 attempt.mark(host?'capture':'joining')
 if(host){demoSource=demo;manual=$('route').selectedIndex===2;attempt.audio.requested=!demo&&$('audio').checked}
 $('sender').hidden=true;$('stop').hidden=false
 try{
  const preset=$('rate').selectedOptions[0].dataset
  videoH=+preset.size;videoW=Math.ceil(videoH*8/9)*2;fpsLimit=+preset.fps
  manual=$('route').selectedIndex===2
  if(host){
   audioBudget=!demo&&$('audio').checked?+$('audioRate').value:48000
   stream=demo?pattern():await navigator.mediaDevices.getDisplayMedia({video:{width:{max:videoW},height:{max:videoH},frameRate:{max:fpsLimit}},windowAudio:'window',surfaceSwitching:'include',audio:$('audio').checked?{echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:{ideal:2},sampleRate:{ideal:48000}}:false})
   const video=stream.getVideoTracks()[0]
   if(attempt.ended){stream.getTracks().forEach(t=>t.stop());return}
   video.onended=()=>finish('stopped')
   attempt.audio.captured=stream.getAudioTracks().length>0
   audioHint()
   attempt.mark('preparing')
   if(!demo)try{await video.applyConstraints({width:{max:videoW},height:{max:videoH},frameRate:{max:fpsLimit}})}catch(e){if(e.name!=='OverconstrainedError')throw e}
   if(!demo){
    original=stream
    const probe=document.createElement('video')
    probe.muted=true;probe.srcObject=original;await probe.play()
    const width=probe.videoWidth,height=probe.videoHeight
    if($('route').selectedIndex===1&&(width>videoW||height>videoH)){
     const out=document.createElement('canvas'),scale=Math.min(videoW/width,videoH/height)
     out.width=Math.max(2,Math.round(width*scale/2)*2)
     out.height=Math.max(2,Math.round(height*scale/2)*2)
     const ctx=out.getContext('2d',{alpha:false})
     function paint(){
      const w=probe.videoWidth,h=probe.videoHeight,k=Math.min(out.width/w,out.height/h)
      ctx.fillRect(0,0,out.width,out.height)
      ctx.drawImage(probe,(out.width-w*k)/2,(out.height-h*k)/2,w*k,h*k)
      probe.requestVideoFrameCallback(paint)
     }
     paint();stream=out.captureStream(fpsLimit);for(const a of original.getAudioTracks())stream.addTrack(a)
    }else{
     probe.pause();probe.srcObject=null
     v.addEventListener('resize',()=>{
      if(!v.videoWidth)return
      if(relay&&(v.videoWidth>videoW||v.videoHeight>videoH)){finish('resized');return}
      for(const pc of peers.values())if(pc.resizeVideo)pc.resizeVideo().catch(error)
     })
    }
   }
   try{
    stream.getVideoTracks()[0].contentHint=$('rate').value==='text'?'text':profiles[videoBudget()][0]
    for(const a of stream.getAudioTracks())a.contentHint='music'
   }catch{}
   if(attempt.ended)return
   play(stream);$('channel').textContent=stream.getAudioTracks().length?'Screen + audio':'Screen · no audio';$('title').textContent='Source preview'
   $('mode').value='Native';$('mode').dispatchEvent(new Event('change'))
  }
  if(manual)return await pairHost(false)
  status('Connecting…')
  socket=new WebSocket(location.origin.replace(/^http/,'ws')+'/room')
  socket.onopen=()=>send(host?{type:'create',relay:$('route').selectedIndex===1}:{type:'join',id:invite})
  socket.onmessage=e=>message(JSON.parse(e.data)).catch(error)
  socket.onclose=()=>finish('closed')
 }catch(e){error(e)}
}
function cleanup(){
 clearInterval(interval);$('copy').hidden=true;$('empty').hidden=false;track=null;original?.getTracks().forEach(t=>t.stop());stream?.getTracks().forEach(t=>t.stop())
 for(const pc of peers.values()){clearTimeout(pc.grace);pc.onconnectionstatechange=null;pc.close()}peers.clear()
 relay?.disconnect();v.srcObject=null;c.hidden=true;for(const layer of $('stage').querySelectorAll('canvas'))layer.hidden=true
}
async function message(m){
 if(attempt.ended)return
 if(m.type==='error'){finish('room');return}
 if(m.type==='ready'){
  ice=m.ice
  if(m.relay){
   const {Room,RoomEvent,Track}=await import('livekit-client')
   if(attempt.ended)return
   relay=new Room()
   relay.on(RoomEvent.Disconnected,()=>finish('closed'))
   relay.on(RoomEvent.TrackSubscribed,t=>{if(t.kind==='video')track=t;tuneBuffer(t.receiver);received(t.mediaStreamTrack);status('Relay · Live')})
   await relay.connect(m.url,m.token)
   if(attempt.ended){relay.disconnect();return}
   if(host){
    const pub=await relay.localParticipant.publishTrack(stream.getVideoTracks()[0],{source:Track.Source.ScreenShare,simulcast:false,screenShareEncoding:{maxBitrate:videoBudget(),maxFramerate:fpsLimit}})
    track=pub.track
    for(const a of stream.getAudioTracks())audioTrack=(await relay.localParticipant.publishTrack(a,{source:Track.Source.ScreenShareAudio,audioPreset:{maxBitrate:audioBudget},forceStereo:audioBudget>48000})).track
   }
  }
  if(attempt.ended)return
  attempt.mark('ready')
  if(host){
   count();$('copy').hidden=false
   const url=location.origin+'/#'+m.id
   $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('copy').textContent='Link copied'}catch{prompt('Viewer URL',url)}}
   $('copy').dataset.link=url
   note(($('route').selectedIndex&&!m.relay?'Relay unavailable. Using direct mode. ':'')+(location.hostname==='127.0.0.1'?'Local test only. Open the viewer link in another window on this PC.':'Anyone with the link can watch.'))
  }else if(!m.relay){peer('host');status('Waiting for host')}
 }
 if(m.type==='join'){
  viewers.add(m.uid);count()
  if(relay)return
  const pc=peer(m.uid)
  await publish(pc)
  await pc.setLocalDescription(await pc.createOffer());signal(m.uid,{description:pc.localDescription,videoPlan:pc.videoPlan,audioBudget})
 }
 if(m.type==='leave'){viewers.delete(m.uid);peers.get(m.uid)?.close();peers.delete(m.uid);count()}
 if(m.type==='signal'){
  const pc=peers.get(m.uid);if(!pc)return
  const {description,candidate}=m.data
  if(description){
   await pc.setRemoteDescription(description)
   for(const ice of pc.pending.splice(0))await pc.addIceCandidate(ice)
   if(!host){await planAnswer(pc,m.data.videoPlan);await answer(pc,m.data.audioBudget);signal(m.uid,{description:pc.localDescription})}
  }else if(candidate){if(pc.remoteDescription)await pc.addIceCandidate(candidate);else pc.pending.push(candidate)}
 }
}
async function publish(pc){
 for(const t of stream.getTracks()){
  const sender=pc.addTrack(t,stream)
  if(t.kind==='audio'){
   const p=sender.getParameters()
   for(const e of p.encodings)e.maxBitrate=audioBudget
   await sender.setParameters(p)
  }else{
   let chain=Promise.resolve()
   pc.resizeVideo=()=>chain=chain.then(async()=>{
    if(pc.signalingState==='closed')return
    const {width,height}=t.getSettings()
    pc.scaling=await configureVideo(sender,v.videoWidth||width||videoW,v.videoHeight||height||videoH,{width:videoW,height:videoH,bitrate:videoBudget(),fps:fpsLimit,adaptive:$('adaptive').checked&&$('rate').value!=='text'})
   }).catch(e=>{pc.close();throw e})
   await pc.resizeVideo()
  }
 }
 const settings=stream.getVideoTracks()[0].getSettings()
 pc.videoPlan=await planOffer(pc,$('codec').value,{width:Math.min(settings.width||videoW,videoW),height:Math.min(settings.height||videoH,videoH),framerate:fpsLimit,bitrate:videoBudget()})
}
function signal(uid,data){send({type:'signal',uid,data})}
function peer(uid){
 const pc=new RTCPeerConnection({iceServers:ice});peers.set(uid,pc);pc.pending=[]
 pc.onicecandidate=e=>{if(!manual&&e.candidate)signal(uid,{candidate:e.candidate})}
 pc.ontrack=e=>{if(!syncing){tuneBuffer(e.receiver);received(e.track)}}
 pc.onconnectionstatechange=()=>{
  if(attempt.ended||peers.get(uid)!==pc)return
  const state=pc.connectionState
  clearTimeout(pc.grace)
  attempt.mark(state)
  if(host&&!manual){
   if(state==='failed')note('A viewer lost connection. Ask them to reopen the room link.')
   return
  }
  status('Direct · '+state)
  if(state==='connected'){
   $('pair').hidden=true
   if(syncing)note('Playback link connected.')
   else{
    note(host?'Sharing directly with one friend. Leave room to stop.':'Connected. Native playback uses browser scaling.')
    audioHint()
   }
  }else if(state==='disconnected'){
   note('Connection interrupted. Waiting up to 15 seconds for recovery…')
   pc.grace=setTimeout(()=>{if(pc.connectionState==='disconnected')finish('closed')},15000)
  }else if(state==='failed'||state==='closed')finish(state)
 }
 return pc
}
// Store numeric media metrics only. Never retain ICE details, peer IDs or SDP.
const historySamples=[],renderMetrics={}
let lastTick=0,lastDraws=0,lastPresented,presented,monitor=false,slowSeconds=0
function monitorPresentation(){
 if(monitor||!v.requestVideoFrameCallback)return
 monitor=true
 v.requestVideoFrameCallback(function observe(_,meta){
  presented=meta.presentedFrames
  if(!syncing&&v.srcObject)v.requestVideoFrameCallback(observe)
  else monitor=false
 })
}
function rateOf(now,old,ms){
 return Number.isFinite(now)&&Number.isFinite(old)&&now>=old&&ms>0?Math.round((now-old)*10000/ms)/10:undefined
}
const browserFamily=/Firefox/.test(navigator.userAgent)?'Firefox':/Edg\//.test(navigator.userAgent)?'Edge':/Chrom/.test(navigator.userAgent)?'Chromium':'other'
function saveSession(){
 const runtime={browserFamily,secureContext:isSecureContext,webGPU:!!navigator.gpu,
  presentationCallbacks:!!v.requestVideoFrameCallback,acceleration}
 const source=host?(demoSource?'test pattern':'screen'):'remote'
 const settings=host?{preset:$('rate').selectedOptions[0].textContent,targetFps:fpsLimit,videoBudget:videoBudget(),codec:$('codec').value}:undefined

 const a=document.createElement('a')
 const data={version:'0.9.1',mode:syncing?'sync':manual?'pair':relay?'livekit':'direct',session:attempt.report(),role:host?'sender':'viewer',source:syncing?'local playback':source,settings:syncing?undefined:settings,runtime,samples:historySamples}
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 a.download='OpenStream-'+data.role+'.json'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
$('saveStats').onclick=saveSession
// Physical size of the picture on screen. Driver upscaling needs enlargement,
// so this is recorded separately from the received video dimensions.
function shownSize(){
 const box=$('stage'),w=v.videoWidth,h=v.videoHeight
 if(!w||!h)return {}
 const scale=Math.min(box.clientWidth/w,box.clientHeight/h)*devicePixelRatio
 return {shownWidth:Math.round(w*scale),shownHeight:Math.round(h*scale),fullscreen:!!document.fullscreenElement}
}
// Browser estimates for 720p24. They suggest hardware use but do not prove it.
const acceleration={}
async function probeAcceleration(){
 const api=navigator.mediaCapabilities
 if(!api?.encodingInfo)return
 for(const codec of ['VP8','H264','VP9','AV1','H265']){
  const query={type:'webrtc',video:{contentType:'video/'+codec,width:1280,height:720,framerate:24,bitrate:600000}}
  const rate=async method=>{try{const r=await api[method](query);return !r.supported?'unsupported':r.powerEfficient?'efficient':'standard'}catch{return 'unknown'}}
  acceleration[codec]={encode:await rate('encodingInfo'),decode:await rate('decodingInfo')}
 }
}
probeAcceleration().catch(()=>{})
async function sample(){
 let rate=0,fps=0,rtt=0,drops=0,seen=false,next=new Map()
 if(syncing)return
 const details=[],video=[],routes=new Set()
 let captureFps
 let audioKbps=0,videoKbps=0
 const sources=relay?[['relay',host?track?.sender:track?.receiver],['sound',host?audioTrack?.sender:audioTrack?.receiver]]:[...peers]
 for(const [id,pc] of sources){
  if(!pc)continue
  const stats=await pc.getStats()
  if(attempt.ended)return
  const route=relay?'livekit':selectedRoute(stats)
  if(route)routes.add(route)
  stats.forEach(s=>{
   if(host&&s.type==='media-source'&&s.kind==='video'){
    const key='capture:'+id+s.id
    captureFps=rateOf(s.frames,prev.get(key)?.frames,s.timestamp-prev.get(key)?.time)??s.framesPerSecond??captureFps
    next.set(key,{frames:s.frames,time:s.timestamp})
   }
   if(s.type==='candidate-pair'&&s.nominated)rtt=Math.max(rtt,(s.currentRoundTripTime||0)*1000)
   if(s.type!==(host?'outbound-rtp':'inbound-rtp'))return
   const key=id+s.id,old=prev.get(key),bytes=s.bytesSent??s.bytesReceived
   if(old&&s.timestamp>old.time&&bytes>=old.bytes){
    const kbps=(bytes-old.bytes)*8/(s.timestamp-old.time)
    if(s.kind==='video')videoKbps+=kbps
    else audioKbps+=kbps
    rate+=kbps;seen=true
   }
   const codec=stats.get(s.codecId)?.mimeType?.split('/')[1]
   const entry={delay:s.jitterBufferDelay,emitted:s.jitterBufferEmittedCount,concealed:s.concealmentEvents,bytes,time:s.timestamp,codec,frames:host?s.framesEncoded:s.framesDecoded,seconds:host?s.totalEncodeTime:s.totalDecodeTime}
   next.set(key,entry)
   if(s.kind!=='video'){
    const events=s.concealmentEvents-old?.concealed
    if(events>0)details.push('Audio repairs '+events)
    return
   }
   if(entry.frames){
    const cost=frameCost(entry,old)
    const efficient=host?s.powerEfficientEncoder:s.powerEfficientDecoder
    const hint=efficient===true?' · reported power efficient':efficient===false?' · standard power rating':''
    const buffer=bufferCost(s,old)
    const measured=rateOf(entry.frames,old?.frames,s.timestamp-old?.time)
    const stageFps=host?{encodedFps:measured,limitation:s.qualityLimitationReason}:{decodedFps:measured,packetsLost:s.packetsLost,freezes:s.freezeCount}
    video.push({...stageFps,codec,width:s.frameWidth,height:s.frameHeight,fps:s.framesPerSecond,
      frameMs:cost==null?undefined:+cost.toFixed(3),bufferMs:buffer,dropped:s.framesDropped,powerEfficient:efficient,implementation:s.encoderImplementation||s.decoderImplementation})
    const impl=s.encoderImplementation||s.decoderImplementation
    const extra=[impl,pc.scaling,host&&s.frameWidth?s.frameWidth+'×'+s.frameHeight+' sent':null,s.qualityLimitationReason&&s.qualityLimitationReason!=='none'?'limited by '+s.qualityLimitationReason:null,buffer===null?null:'buffer '+buffer+' ms'].filter(Boolean)
    details.push((codec||'Video')+' · '+(host?'Encode':'Decode')+' '+(cost===undefined?'—':cost.toFixed(2)+' ms/frame')+hint+(extra.length?' · '+extra.join(' · '):''))
   }
   fps=Math.max(fps,s.framesPerSecond||0);drops+=s.framesDropped||0
  })
 }
 $('codecStats').hidden=!details.length
 $('codecStats').textContent=details.join('  /  ')
 prev=next
 const path=[...routes].sort().join(' + ')
 $('routeInfo').textContent=path?'Media path · '+path:''
 if(!seen&&historySamples.length){
  $('logState').textContent='No live samples · Save before closing'
  $('flow').textContent='';$('warning').textContent=''
 }
 if(seen&&video.length){
  monitorPresentation()
  const ms=Math.round(performance.now()),elapsed=ms-lastTick
  const drawFps=demoSource&&lastTick?rateOf(draws,lastDraws,elapsed):undefined
  const presentedFps=monitor&&lastTick&&!document.hidden&&!historySamples.at(-1)?.hidden?rateOf(presented,lastPresented,elapsed):undefined
  lastTick=ms;lastDraws=draws;lastPresented=presented
  const rtcFps=video[0].encodedFps??video[0].decodedFps??video[0].fps
  const show=n=>n==null?'—':Number(n).toFixed(1)
  const gpuMs=renderMetrics.gpuAt&&performance.now()-renderMetrics.gpuAt<1500&&renderMetrics.gpuDisplay===$('render').textContent?renderMetrics.gpuMs:undefined
  const fields=host?[demoSource?'Draw '+show(drawFps):null,'Capture '+show(captureFps),'Encode '+show(rtcFps),'Preview '+show(presentedFps)]:['Decode '+show(rtcFps),'Present '+show(presentedFps)]
  $('flow').textContent=fields.filter(Boolean).join('  ·  ')+' fps'+(gpuMs!=null?'  ·  GPU '+gpuMs+' ms':'')
  $('gpuInfo').textContent=$('filter').value==='GPU'&&renderMetrics.webgpuFailure?'WebGPU unavailable · '+renderMetrics.webgpuFailure:''
  slowSeconds=demoSource&&rtcFps<fpsLimit*.75?slowSeconds+1:0
  $('warning').textContent=slowSeconds>=3?(document.hidden?'Test pattern in background. Keep the sender visible.':'Test pattern below target. Keep both windows visible and check capture FPS.'):''
  const counters={drawFps,captureFps,presentedFps,hidden:document.hidden,gpuMs,webgpuFailure:renderMetrics.webgpuFailure,gpuTimer:renderMetrics.timer}
  historySamples.push({ms,path:path||undefined,...counters,videoKbps:Math.round(videoKbps),audioKbps:Math.round(audioKbps),
   maxRttMs:rtt?Math.round(rtt):undefined,video,mode:$('mode').value,requestedFilter:$('filter').value,
   display:$('render').textContent,...shownSize()})
  $('saveStats').disabled=false
  $('logState').textContent='Recording locally · '+Math.round((ms-historySamples[0].ms)/1000)+' s · Save before closing'
 }
 const values=[v.videoWidth?v.videoWidth+' × '+v.videoHeight:'—',seen?Math.round(rate)+' kb/s':'—',fps||'—',host?(rtt?Math.round(rtt)+' ms':'—'):drops]
 $('stats').innerHTML=['INPUT',host?'MEDIA UP':'MEDIA IN','RTC FPS',host?'MAX RTT':'DROPPED'].map((x,i)=>'<div><small>'+x+'</small>'+values[i]+'</div>').join('')
}
$('route').onchange=()=>{$('codecLabel').hidden=$('route').selectedIndex===1}
$('share').onclick=()=>start(false);$('demo').onclick=()=>start(true)
$('stop').onclick=()=>finish('left')
$('full').onclick=()=>$('stage').requestFullscreen()
renderer(v,c,$('mode'),$('split'),$('render'),$('filter'),createGPU,renderMetrics)
let sampling=false
const poll=setInterval(async()=>{
 if(sampling)return
 sampling=true
 try{await sample()}catch(e){console.warn(e)}finally{sampling=false}
},1000)
if(history.state?.prefs){
 const prefs=history.state.prefs
 history.replaceState(null,'',location.pathname)
 for(const id of controls){
  const el=$(id)
  if(typeof prefs[id]==='boolean')el.checked=prefs[id]
  else if([...el.options||[]].some(o=>o.value===prefs[id]))el.value=prefs[id]
  el.dispatchEvent(new Event('change',{bubbles:true}))
 }
}
if(!host){previewControls();$('title').textContent='Viewer';$('mode').value='Native';$('mode').dispatchEvent(new Event('change'));start()}

// Manual one-to-one signaling. Only connection metadata goes in the files.
let pairPC,channel,lastState,syncTimer,objectUrl
function setupPair(isHost,local){
 host=isHost;manual=true;syncing=local;attempt.mark('pairing')
 previewControls()
 if(local){$('saveStats').hidden=true;$('diagnostics').hidden=true}
 $('sender').hidden=true;$('pair').hidden=false;$('stop').hidden=false
 $('mode').value='Native';$('mode').dispatchEvent(new Event('change'))
 ice=[{urls:'stun:stun.l.google.com:19302'}]
 pairPC=peer('pair')
 if(local){
  $('filters').hidden=true;$('movie').hidden=false
  $('title').textContent=isHost?'You control playback':'Following your friend'
  $('channel').textContent='Local playback'
  $('empty').innerHTML='<h2>Choose the same movie</h2><p>Only timing commands leave this device.</p>'
  $('stats').textContent='Local decoding · no media upload'
  v.autoplay=false;v.controls=true;v.muted=false
  v.onerror=()=>note('Could not decode this file. Try a browser-compatible video.')
  $('media').onchange=()=>{
   const file=$('media').files[0];if(!file)return
   if(objectUrl)URL.revokeObjectURL(objectUrl)
   $('empty').hidden=true
   v.src=objectUrl=URL.createObjectURL(file)
   v.onloadedmetadata=()=>{if(host)broadcast();else follow()}
  }
  $('movie').onclick=()=>$('media').click()
  if(isHost){
   attach(pairPC.createDataChannel('playback'))
   for(const event of ['play','pause','seeked','ratechange','playing','waiting'])v.addEventListener(event,broadcast)
  }else pairPC.ondatachannel=e=>attach(e.channel)
 }
 return pairPC
}
function broadcast(){
 if(!host||!Number.isFinite(v.duration)||channel?.readyState!=='open'||channel.bufferedAmount>2048)return
 channel.send(JSON.stringify({sent:performance.now(),time:v.currentTime,paused:v.paused||v.readyState<3,rate:v.playbackRate,duration:v.duration}))
}
// Estimate host clock minus guest clock using only the existing playback channel.
// Prefer low-delay exchanges so a queued probe cannot move the movie timeline.
const clockSamples=[]
let probeSent=null,probeTimer
function probeClock(){
 if(channel.readyState!=='open'||channel.bufferedAmount>2048)return
 probeSent=performance.now()
 channel.send(JSON.stringify({ping:probeSent}))
}
function acceptClock(m,now){
 if(probeSent===null||m.pong!==probeSent||!Number.isFinite(m.arrived)||!Number.isFinite(m.sent)||m.sent<m.arrived)return
 const rtt=now-probeSent-(m.sent-m.arrived)
 const offset=((m.arrived-probeSent)+(m.sent-now))/2
 probeSent=null
 if(rtt<0||rtt>2000)return
 clockSamples.push({rtt,offset,at:now})
 if(clockSamples.length>5)clockSamples.shift()
 if(clockSamples.length===1&&lastState&&!lastState.paused)follow(true)
}
function transit(state){
 if(!Number.isFinite(state.sent))return 0
 let best
 for(const sample of clockSamples){
  if(performance.now()-sample.at<90000&&(!best||sample.rtt<best.rtt))best=sample
 }
 if(!best)return 0
 const age=state.received+best.offset-state.sent
 return age>=0&&age<=2000?age:0
}
function follow(calibrated=false){
 if(!lastState||!Number.isFinite(v.duration))return
 const {time,paused,rate,duration}=lastState
 if(Math.abs(v.duration-duration)>1.5){v.pause();note('Durations differ. Choose the same cut of the movie.');return}
 const elapsed=performance.now()-lastState.received+transit(lastState)
 const drift=time+(paused?0:elapsed/1000*rate)-v.currentTime
 const hardSeek=paused||v.paused||calibrated ? .08 : .45
 if(Math.abs(drift)>hardSeek)v.currentTime=Math.max(0,Math.min(v.currentTime+drift,v.duration))
 const correction=!paused&&Math.abs(drift)>.09&&Math.abs(drift)<=hardSeek?Math.sign(drift)*.03:0
 v.playbackRate=rate+correction
 if(paused)v.pause()
 else if(v.paused)v.play().catch(()=>note('Press Play once to let the browser start sound and video.'))
}
function attach(dc){
 channel=dc
 const opened=()=>{
  note('Paired. Choose the same local video on each PC. The host controls play, pause and seeking.')
  if(!host&&!syncTimer){
   probeClock()
   probeTimer=setTimeout(probeClock,750)
   syncTimer=setInterval(probeClock,30000)
  }
  if(host&&!syncTimer){broadcast();syncTimer=setInterval(broadcast,2000)}
 }
 dc.onopen=opened;if(dc.readyState==='open')opened()
 dc.onclose=()=>finish('closed')
 dc.onmessage=e=>{
  const received=performance.now()
  if(typeof e.data!=='string'||e.data.length>512)return
  try{
   const m=JSON.parse(e.data)
   if(host){
    if(Number.isFinite(m.ping)&&dc.readyState==='open'&&dc.bufferedAmount<2048)
     dc.send(JSON.stringify({pong:m.ping,arrived:received,sent:performance.now()}))
    return
   }
   if(Number.isFinite(m.pong)){acceptClock(m,received);return}
   if(![m.time,m.duration,m.rate].every(Number.isFinite)||m.time<0||m.rate<.25||m.rate>4||typeof m.paused!=='boolean')return
   lastState={...m,received};follow()
  }catch{}
 }
}
async function describe(pc,budget){
 status('Preparing connection…')
 if(host)await pc.setLocalDescription();else await answer(pc,budget)
 if(pc.iceGatheringState!=='complete')await new Promise(done=>{
  const timer=setTimeout(done,7000)
  pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(timer);done()}}
 })
 if(attempt.ended)return
 const desc=pc.localDescription
 if(!desc.sdp.includes('a=candidate:'))return finish('route')
 const a=$('download')
 a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'OpenStream3',sync:syncing,description:desc.toJSON(),videoPlan:pc.videoPlan,audioBudget})],{type:'application/json'}))
 a.download=host?'OpenStream-invite.json':'OpenStream-reply.json'
 a.hidden=false;a.textContent=host?'Save invite':'Save reply'
 $('answer').hidden=!host
 if(pc.connectionState==='connected')return
 attempt.mark(host?'invite-ready':'reply-ready')
 status('Waiting for friend')
 note(host?'Send the invite file privately. Keep this window open and open the reply your friend sends back.':'Send the reply file back privately. Leave this window open.')
}
async function pairHost(local){
 const pc=setupPair(true,local)
 if(!local)await publish(pc)
 await describe(pc)
}
$('sync').onclick=()=>pairHost(true).catch(error)
$('join').onclick=$('answer').onclick=()=>$('incoming').click()
$('incoming').onchange=async()=>{
 try{
  const file=$('incoming').files[0];if(!file)return
  if(!pairPC){host=false;manual=true}
  attempt.mark('reading-file')
  $('incoming').value=''
  if(file.size>65536)throw Error('Unexpected file size')
  const m=JSON.parse(await file.text()),reply=!!pairPC
  if(m.format!=='OpenStream3'||typeof m.sync!=='boolean'||m.description?.type!==(reply?'answer':'offer')||typeof m.description.sdp!=='string')throw Error('Select the correct OpenStream connection file.')
  if(m.sync&&/^(m=audio|m=video)/m.test(m.description.sdp))throw Error('Sync accepts only playback commands.')
  if(reply&&m.sync!==syncing)throw Error('Wrong reply type.')
  if(attempt.ended)return
  if(!reply)setupPair(false,m.sync)
  if(reply)attempt.mark('reply-loaded')
  await pairPC.setRemoteDescription(m.description)
  if(attempt.ended)return
  if(!reply){if(!syncing)await planAnswer(pairPC,m.videoPlan);await describe(pairPC,m.audioBudget)}
  else{$('pair').hidden=true;note('Reply loaded. Waiting for the connection.')}
 }catch(e){finish('file')}
}
