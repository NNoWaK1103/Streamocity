import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
test('streams use AV1, move to VP9 when frames go missing, and keep playing',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),page=async(u,weak)=>{
   const c=await browser.newContext({viewport:{width:1100,height:760}}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>problems.push(e.message))
   // A calm picture that can turn into fast noise, the hardest thing to compress.
   await p.addInitScript(()=>{navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=1280;c.height=720;const g=c.getContext('2d'),n=document.createElement('canvas');n.width=2000;n.height=1100;const h=n.getContext('2d');for(let i=0;i<40000;i++){h.fillStyle=`hsl(${i*37%360} 70% ${15+i%70}%)`;h.fillRect(i*71%2000,i*131%1100,9,7)}let t=0;setInterval(()=>{t++;g.drawImage(n,window.fast?-(t*53%700):-40,window.fast?-(t*31%350):-40);g.fillRect(t%1200,20,40,40)},41);return c.captureStream(24)}})
   if(weak)await p.addInitScript(()=>{const real=navigator.mediaCapabilities.decodingInfo.bind(navigator.mediaCapabilities);navigator.mediaCapabilities.decodingInfo=async q=>({...await real(q),supported:true,powerEfficient:false,smooth:!/AV1/.test(q.video.contentType)})})
   await p.addInitScript(()=>{const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends R{constructor(...a){super(...a);pcs.push(this)}}})
   await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p}
  const [a,b]=[await page(w.owner),await page(await s.user('ann',w.code))];await a.getByRole('button',{name:'Share screen'}).click();await a.getByLabel('Movie HD').check();await a.getByRole('button',{name:'Choose what to share'}).click();await b.getByRole('button',{name:'Watch',exact:true}).click()
  const line=b.locator('.stream figcaption small');await line.filter({hasText:/1280×720 .* AV1/}).waitFor()
  await a.evaluate(()=>{window.fast=true});await line.filter({hasText:'VP9'}).waitFor();const at=await b.evaluate(()=>document.querySelector('.stream video').currentTime);await b.waitForFunction(t=>document.querySelector('.stream video').currentTime>t+1,at)
  // A device that cannot play AV1 smoothly never gets it, also not after a calm spell.
  await a.evaluate(()=>{window.fast=false});const c=await page(await s.user('bob',w.code),true);await c.getByRole('button',{name:'Watch',exact:true}).click();await c.locator('.stream figcaption small').filter({hasText:'VP9'}).waitFor()
  assert.equal(await a.evaluate(()=>pcs.filter(x=>x.connectionState==='connected'&&x.remoteDescription.sdp.includes('m=video')&&!x.remoteDescription.sdp.includes('AV1')).length),1)
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
