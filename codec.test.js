import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const server=spawn(process.execPath,['host.cjs'],{env:{...process.env,PORT:'4788'}})
let b
const errors=[]
try{
 await once(server.stdout,'data')
 b=await chromium.launch({executablePath:process.env.CHROME,args:['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']})
 const h=await b.newPage(),v=await b.newPage()
 for(const p of [h,v]){
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e)})
  await p.context().grantPermissions(['camera'])
  if(process.env.MOCK_COMMON)await p.addInitScript(common=>{
   const probe=async({video})=>({supported:true,smooth:true,powerEfficient:video.contentType==='video/'+common})
   Object.defineProperty(navigator,'mediaCapabilities',{value:{encodingInfo:probe,decodingInfo:probe}})
  },process.env.MOCK_COMMON)
  await p.addInitScript(()=>{
   const Peer=window.RTCPeerConnection
   window.RTCPeerConnection=class extends Peer{constructor(config){super(config);window.pc=this}}
  })
 }
 const snapshot=p=>p.evaluate(async()=>{
  const report=await window.pc.getStats()
  const s=[...report.values()].find(x=>x.kind==='video'&&(x.type==='outbound-rtp'||x.type==='inbound-rtp'))
  return {codec:report.get(s.codecId)?.mimeType,frames:s.framesEncoded??s.framesDecoded,seconds:s.totalEncodeTime??s.totalDecodeTime,bytes:s.bytesSent??s.bytesReceived,time:s.timestamp,w:s.frameWidth,h:s.frameHeight,drops:s.framesDropped,impl:s.encoderImplementation??s.decoderImplementation}
 })
 for(const choice of (process.env.CHOICES||'browser,auto,VP8,H264,VP9,AV1').split(',')){
  await v.goto('about:blank')
  await h.goto('http://127.0.0.1:4788/')
  if(process.env.PRESET)await h.selectOption('#rate',process.env.PRESET)
  if(choice!=='preset')await h.selectOption('#codec',choice)
  await h.click('#demo')
  await h.waitForSelector('#copy')
  await v.goto(await h.getAttribute('#copy','data-link'))
  await v.waitForFunction(()=>document.querySelector('video').videoHeight>0)
  await v.waitForTimeout(1700)
  const [a,before]=await Promise.all([snapshot(h),snapshot(v)])
  await v.waitForTimeout(4500)
  const [z,after]=await Promise.all([snapshot(h),snapshot(v)])
  const ms=(a,z)=>+(1000*(z.seconds-a.seconds)/(z.frames-a.frames)).toFixed(2)
  console.log(JSON.stringify({choice,actual:after.codec,encoder:z.impl,decoder:after.impl,width:after.w,height:after.h,kbps:Math.round(8*(after.bytes-before.bytes)/(after.time-before.time)),fps:+((after.frames-before.frames)*1000/(after.time-before.time)).toFixed(1),encode:ms(a,z),decode:ms(before,after),drops:after.drops-before.drops}))
  assert(z.frames>a.frames&&after.frames>before.frames&&after.codec===z.codec)
  if(await h.locator('#codec').count()){
   for(const p of [h,v])assert((await p.innerText('#codecStats')).includes(after.codec.split('/')[1]))
   if(process.env.MOCK_COMMON&&choice==='auto')assert.equal(after.codec,'video/'+process.env.MOCK_COMMON)
   if(choice==='preset'&&process.env.PRESET==='ultra'&&process.env.STRICT)assert.equal(after.codec,'video/AV1')
   if(process.env.STRICT&&choice!=='preset'&&choice!=='auto'&&choice!=='browser')assert.equal(after.codec,'video/'+choice)
  }
 }
 assert.deepEqual(errors,[])
}finally{await b?.close();server.kill()}
