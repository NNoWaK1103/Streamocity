import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const s=spawn(process.execPath,['host.cjs'],{env:{...process.env,PORT:'4793'}})
let browser
try{
 await once(s.stdout,'data')
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']})
 const h=await browser.newPage(),v=await browser.newPage()
 for(const page of [h,v])await page.context().grantPermissions(['camera'])
 await h.addInitScript(()=>{
  navigator.mediaDevices.getDisplayMedia=async()=>{
   const c=window.fixture=document.createElement('canvas')
   c.width=1280;c.height=720
   const ctx=c.getContext('2d')
   setInterval(()=>{ctx.fillStyle='blue';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='white';ctx.fillText(''+performance.now(),30,50)},80)
   const stream=c.captureStream(12)
   stream.getVideoTracks()[0].applyConstraints=async()=>{}
   return stream
  }
 })
 await h.goto('http://127.0.0.1:4793/')
 await h.click('#share');await h.waitForSelector('#copy')
 await v.goto(await h.getAttribute('#copy','data-link'))
 for(const [w,hgt] of [[1280,720],[1920,1080],[720,1280],[640,360]]){
  await h.evaluate(([w,h])=>{fixture.width=w;fixture.height=h},[w,hgt])
  await h.waitForFunction(w=>document.querySelector('video').videoWidth===w,w,{timeout:7000})
  await v.waitForFunction(tall=>{const m=document.querySelector('video');return m.videoWidth>0&&m.videoHeight>0&&(m.videoHeight>m.videoWidth)===tall&&m.videoWidth<=854&&m.videoHeight<=480},hgt>w,{timeout:8000})
  await v.waitForTimeout(1200)
  const [x,y]=await v.evaluate(()=>{const m=document.querySelector('video');return [m.videoWidth,m.videoHeight]})
  console.log(w,hgt,'=>',x,y)
  assert(x>0&&y>0&&x<=854&&y<=480&&Math.abs(x/y-w/hgt)<.05)
 }
 console.log('PASS resize')
}finally{await browser?.close();s.kill()}
