import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
test('60 fps options arrive at 60 fps and keep to their size and bitrate',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),page=async u=>{
   const c=await browser.newContext({viewport:{width:1100,height:760}}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>problems.push(e.message))
   await p.addInitScript(()=>{navigator.mediaDevices.getDisplayMedia=async q=>{window.asked=q.video;const c=document.createElement('canvas');c.width=1920;c.height=1080;const g=c.getContext('2d');let t=0;setInterval(()=>{t++;g.fillStyle='#234';g.fillRect(0,0,1920,1080);g.fillStyle='#fc6';g.fillRect(t*8%1800,300,120,120)},1000/60);return c.captureStream(60)}
    const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends R{constructor(...a){super(...a);pcs.push(this)}}})
   await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p}
  const [a,b]=[await page(w.owner),await page(await s.user('ann',w.code))]
  for(const [name,size,rate] of [['Smooth','1280×720',1500000],['Game HD','1920×1080',4500000]]){
   await a.getByRole('button',{name:'Share screen'}).click();await a.getByLabel(name).check();if(process.env.SHOTS&&name==='Smooth')await a.screenshot({path:process.env.SHOTS+'/share60.png'});await a.getByRole('button',{name:'Choose what to share'}).click();if(name==='Smooth')await b.getByRole('button',{name:'Watch',exact:true}).click() // The second share continues by itself.
   // Slower test machines may miss some frames, but never as many as a 30 fps stream.
   await b.locator('.stream figcaption small').filter({hasText:new RegExp(size+' · (4[5-9]|5\\d|6\\d) fps')}).waitFor()
   assert.equal(await a.evaluate(()=>asked.frameRate.max),60)
   const sent=await a.evaluate(()=>pcs.flatMap(p=>p.getSenders()).filter(x=>x.track?.kind==='video'&&x.transport?.state==='connected').map(x=>x.getParameters().encodings[0]));assert.equal(sent.length,1);assert.equal(sent[0].maxBitrate,rate);assert.equal(sent[0].maxFramerate,60)
   await a.getByRole('button',{name:'Stop sharing'}).click();await b.locator('.stream').waitFor({state:'detached'})
  }
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
