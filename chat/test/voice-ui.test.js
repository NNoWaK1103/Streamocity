import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS
test('voice, screen sharing and calls carry real media',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 const shot=(p,n)=>shots&&p.screenshot({path:`${shots}/${n}.png`})
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code)
  const page=async user=>{
   const c=await browser.newContext({viewport:{width:1280,height:800},colorScheme:'dark'}),[name,value]=user.cookie().split('=')
   await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(12000);p.on('pageerror',e=>problems.push(e.message))
   // Count connections and inspect real statistics without changing the app.
   await p.addInitScript(()=>{const Real=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends Real{constructor(...a){super(...a);window.pcs.push(this)}};window.total=async(dir,kind)=>{let n=0;for(const pc of pcs)if(pc.connectionState==='connected')for(const r of (await pc.getStats()).values())if(r.type===dir&&r.kind===kind)n+=r.bytesReceived??r.bytesSent??0;return n}})
   await p.goto(s.base);return p
  }
  const [a,b,c]=await Promise.all([page(w.owner),page(ann),page(bob)])
  for(const p of [a,b,c]){await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor()}
  for(const p of [a,b,c])await p.waitForFunction(async()=>pcs.filter(x=>x.connectionState==='connected').length===2&&await total('inbound-rtp','audio')>2000)
  await b.getByRole('button',{name:'Mute',exact:true}).click();await a.locator('.in-voice li',{hasText:'ann'}).locator('svg').waitFor()
  // Sharing sends nothing until somebody watches.
  await a.getByRole('button',{name:'Share screen'}).click();await shot(a,'share');await a.getByRole('button',{name:'Choose what to share'}).click()
  await b.getByRole('button',{name:'Watch',exact:true}).waitFor();await a.waitForTimeout(800)
  assert.equal(await a.evaluate(()=>total('outbound-rtp','video')),0)
  await b.getByRole('button',{name:'Watch',exact:true}).click()
  const video=b.locator('.stream.screen video');await video.waitFor();await b.waitForFunction(()=>{const v=document.querySelector('.stream.screen video');return v?.videoWidth>0&&v.currentTime>.5})
  await b.locator('.stream figcaption small',{hasText:'fps'}).waitFor()
  const size=await video.evaluate(v=>[v.videoWidth,v.videoHeight]);assert.ok(size[0]<=854&&size[1]<=480,size.join('x'))
  assert.equal(await c.evaluate(()=>total('inbound-rtp','video')),0,'someone who is not watching receives no video')
  await a.getByText('1 watching').waitFor();
  // Call controls stay reachable while a stream fills the stage.
  assert.ok(await b.getByRole('button',{name:'Leave',exact:true}).evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e}));await Promise.all([shot(a,'sharing'),shot(b,'watching')])
  // The viewer's own graphics card can improve an enlarged picture. The received size stays reported.
  await b.getByRole('button',{name:'Picture options'}).click();await b.getByLabel('Cleaner').check();await b.getByLabel('Delay').selectOption('250');await b.getByRole('button',{name:'Close',exact:true}).click()
  assert.ok(await b.evaluate(()=>pcs.flatMap(x=>x.connectionState==='connected'?x.getReceivers():[]).some(r=>r.track.kind==='video'&&r.jitterBufferTarget===250)))
  assert.equal(await b.locator('.screen canvas:visible').count(),0,'no work while the picture is not enlarged')
  await b.locator('.stream.screen').getByRole('button',{name:'Full screen'}).click();const canvas=b.locator('.screen canvas:visible');await canvas.waitFor()
  const drawn=await canvas.evaluate(c=>c.width);assert.ok(drawn>size[0],drawn+' from '+size[0]);/* A busy computer steps down to a cheaper filter by design. */await b.getByText(/\d+×\d+ .* shown at \d+ × \d+ · (Clean|Detail|Fast|Linear)/).waitFor();await shot(b,'cleaner')
  await b.evaluate(()=>document.exitFullscreen());await b.getByRole('button',{name:'Picture options'}).click();await b.getByLabel('Original').check();await b.getByRole('button',{name:'Close',exact:true}).click();assert.equal(await b.locator('.screen canvas').count(),0)
  // A dropped server connection recovers the call and the stream by itself.
  for(const x of s.app.ctx.gateway.wss.clients)x.terminate()
  await b.waitForFunction(()=>pcs.length>5);await b.waitForFunction(()=>{const v=document.querySelector('.stream.screen video');return v?.videoWidth>0&&v.currentTime>.3})
  await a.getByRole('button',{name:'Stop sharing'}).click();await video.waitFor({state:'detached'})
  await c.getByRole('button',{name:'Turn camera on'}).click();await b.waitForFunction(()=>document.querySelector('.stream.camera video')?.videoWidth>0)
  for(const p of [a,b,c])await p.getByRole('button',{name:'Leave',exact:true}).click()
  assert.equal(await a.evaluate(()=>pcs.filter(x=>x.connectionState!=='closed').length),0)
  // Direct call.
  await a.getByRole('complementary',{name:'Members'}).getByRole('button',{name:/ann/}).click();await a.getByRole('button',{name:'Message',exact:true}).click()
  await a.getByRole('button',{name:'Start call'}).click();await b.getByRole('alertdialog',{name:'Incoming call'}).waitFor();await shot(b,'ringing')
  await b.getByRole('button',{name:'Join',exact:true}).click();await b.waitForFunction(async()=>pcs.at(-1).connectionState==='connected')
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
