import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const server=spawn(process.execPath,['host.cjs'],{env:{...process.env,PORT:'4784'}})
let b
const errors=[]
const delay=Number(process.env.DELAY_MS||0)
try{
 await once(server.stdout,'data')
 b=await chromium.launch({executablePath:process.env.CHROME,args:['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']})
 const h=await b.newPage(),v=await b.newPage()
 for(const p of [h,v]){
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  await p.context().grantPermissions(['camera'])
  await p.addInitScript(delay=>{
   if(delay){
    const send=RTCDataChannel.prototype.send
    RTCDataChannel.prototype.send=function(data){
     setTimeout(()=>{if(this.readyState==='open')send.call(this,data)},delay)
    }
   }
   // Local-only ICE and synthetic sound in the test environment.
   const Peer=RTCPeerConnection
   window.drawCount=0;const draw=WebGL2RenderingContext.prototype.drawArrays;WebGL2RenderingContext.prototype.drawArrays=function(...args){window.drawCount++;return draw.apply(this,args)}
   window.RTCPeerConnection=class extends Peer{constructor(){super();window.pc=this}}
   navigator.mediaDevices.getDisplayMedia=async()=>{
    const video=await navigator.mediaDevices.getUserMedia({video:{width:1280,height:720}})
    const ctx=new AudioContext(),tone=ctx.createOscillator(),out=ctx.createMediaStreamDestination()
    tone.connect(out);tone.start();window.testCtx=ctx;video.addTrack(out.stream.getAudioTracks()[0])
    return video
   }
  },delay)
 }
 const transfer=async(from,to)=>{
  await from.waitForSelector('#download')
  const data=await from.evaluate(async()=>await (await fetch(document.querySelector('#download').href)).text())
  await to.setInputFiles('#incoming',{name:'invite.json',mimeType:'application/json',buffer:Buffer.from(data)})
 }
 for(const preset of process.env.NEW_ONLY?['ultra','text']:process.env.PAIR_CODEC?['600000']:process.env.SYNC_ONLY?['sync']:['ultra','text','350000','600000','650000','1000000','1200000','sync']){
  for(const p of [h,v])await p.goto('http://127.0.0.1:4784/')
  if(preset==='sync')await h.click('#sync')
  else{
   if(process.env.STEREO)await h.selectOption('#audioRate',process.env.STEREO)
   if(process.env.PAIR_CODEC)await h.selectOption('#codec',process.env.PAIR_CODEC)
   await h.selectOption('#route',{index:2});await h.selectOption('#rate',preset)
   await h.click(['600000','ultra','text'].includes(preset)?'#share':'#demo')
  }
  await transfer(h,v);await transfer(v,h)
  await v.waitForFunction(()=>window.pc?.connectionState==='connected')
  if(preset==='sync'){
   for(const p of [h,v]){
    await p.setInputFiles('#media','fixtures/clock.webm')
    await p.waitForFunction(()=>document.querySelector('video').readyState>=1)
    console.log('duration',await p.evaluate(()=>document.querySelector('video').duration))
   }
   if(delay)await h.waitForTimeout(1200)
   await h.evaluate(()=>document.querySelector('video').play())
   await v.waitForFunction(()=>document.querySelector('video').currentTime>.3)
   if(delay){
    // Compare at a common instant even when browser process calls finish at different times.
    const skew=[]
    for(let i=0;i<5;i++){
     const [a,b]=await Promise.all([h,v].map(p=>p.evaluate(()=>performance.timeOrigin+performance.now()-document.querySelector('video').currentTime*1000)))
     skew.push(Math.round(b-a))
     await h.waitForTimeout(100)
    }
    const median=skew.slice().sort((a,b)=>a-b)[2]
    console.log({delay,skew,median})
    assert(Math.abs(median)<80,'Playback drift exceeded 80 ms')
   }
   await h.evaluate(()=>{const m=document.querySelector('video');m.pause();m.currentTime=2})
   await v.waitForFunction(()=>{const m=document.querySelector('video');return m.paused&&Math.abs(m.currentTime-2)<.12})
   assert.equal(await h.evaluate(()=>pc.getSenders().length),0)
   if(delay)await h.waitForTimeout(1200)
   await h.evaluate(()=>document.querySelector('video').play());await v.waitForFunction(()=>!document.querySelector('video').paused);await h.click('#stop');await v.waitForFunction(()=>document.querySelector('video').paused)
   console.log('PASS sync play pause seek, zero tracks')
  }else{
   await v.waitForFunction(()=>document.querySelector('video').videoHeight>0)
   if(['600000','ultra','text'].includes(preset)){
    await v.click('#sound')
    if(process.env.STEREO){
     assert(await h.evaluate(()=>pc.remoteDescription.sdp.includes('stereo=1')))
     await v.selectOption('#buffer','40');assert(await v.evaluate(()=>pc.getReceivers().every(r=>r.jitterBufferTarget===40)))
    }
    assert(await v.evaluate(()=>!document.querySelector('video').muted))
   }
   const result=await v.evaluate(async()=>{
    const sample=async()=>[...((await pc.getStats()).values())].filter(x=>x.type==='inbound-rtp')
    const first=await sample();await new Promise(r=>setTimeout(r,4500))
    const last=await sample()
    return last.map(s=>{const old=first.find(x=>x.id===s.id);return {kind:s.kind,width:s.frameWidth,height:s.frameHeight,fps:s.framesPerSecond,kbps:old?Math.round((s.bytesReceived-old.bytesReceived)*8/(s.timestamp-old.timestamp)):0,energy:s.totalAudioEnergy}})
   })
   console.log(preset,JSON.stringify(result),await v.innerText('#codecStats'))
   if(preset==='ultra'&&process.env.STRICT)assert((await v.innerText('#codecStats')).includes('AV1'))
   if(process.env.PAIR_CODEC){
    for(const p of [h,v]){
     const info=await p.innerText('#codecStats')
     console.log(info);assert(info.includes(process.env.PAIR_CODEC)&&info.includes('ms/frame'))
    }
   }
   assert.equal(await v.evaluate(()=>window.drawCount),0)
   const vid=result.find(s=>s.kind==='video')
   assert(vid.kbps>0&&vid.height>0&&vid.height<=({ultra:480,text:720,350000:360,600000:480,650000:720,1000000:720,1200000:480})[preset])
   if(['600000','ultra','text'].includes(preset))assert(result.some(s=>s.kind==='audio'&&s.energy>0))
  }
 }
 assert.deepEqual(errors,[])
 console.log('PASS all')
}finally{await b?.close();server.kill()}
