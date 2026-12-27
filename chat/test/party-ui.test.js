import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS
test('two people watch their own copies in sync',{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code)
  const page=async user=>{const c=await browser.newContext({viewport:{width:1280,height:800},colorScheme:'dark'}),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>problems.push(e.message));p.on('console',m=>{if(m.type()==='error')problems.push(m.text())});await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p}
  const [a,b]=await Promise.all([page(w.owner),page(ann)]),clip='fixtures/clock.webm'
  await a.getByLabel('Watch a file together',{exact:true}).first().setInputFiles(clip)
  await b.getByText('Choose your copy').waitFor();if(shots)await b.screenshot({path:shots+'/party-join.png'})
  await b.getByLabel('Choose my copy').first().setInputFiles(clip)
  await b.locator('.party video').waitFor();await a.getByRole('button',{name:'Play for everyone'}).click()
  const playing=p=>p.waitForFunction(()=>{const v=document.querySelector('.party video');return v&&!v.paused&&v.currentTime>.4});await Promise.all([playing(a),playing(b)]);await a.waitForTimeout(1200)
  // Both report distance from the shared clock, so their difference is the real gap.
  const drift=p=>p.evaluate(()=>+document.querySelector('.party video').dataset.drift),gap=Math.abs(await drift(a)-await drift(b));console.log('Gap between viewers: '+gap+' ms');assert.ok(gap<200,'gap '+gap)
  if(shots)await b.screenshot({path:shots+'/party.png'})
  await b.getByRole('button',{name:'Pause for everyone'}).click();for(const p of [a,b])await p.waitForFunction(()=>document.querySelector('.party video').paused);await b.getByRole('button',{name:'Play for everyone'}).waitFor()
  await b.getByLabel('Position for everyone').fill('0.5');await a.waitForFunction(()=>Math.abs(document.querySelector('.party video').currentTime-.5)<.1)
  await a.getByRole('button',{name:'Stop for everyone'}).click();await b.locator('.party').waitFor({state:'detached'})
  // A freshly recorded file carries no length, and must still work.
  const made=await a.evaluate(async()=>{const c=document.createElement('canvas');c.width=320;c.height=180;const g=c.getContext('2d'),t=setInterval(()=>{g.fillStyle='hsl('+Date.now()/9%360+' 60% 50%)';g.fillRect(0,0,320,180)},30),r=new MediaRecorder(c.captureStream(30),{mimeType:'video/webm'}),parts=[];r.ondataavailable=e=>parts.push(e.data);r.start(200);await new Promise(f=>setTimeout(f,1500));await new Promise(f=>{r.onstop=f;r.stop()});clearInterval(t);const blob=new Blob(parts),v=document.createElement('video');v.src=URL.createObjectURL(blob);await new Promise(f=>v.onloadedmetadata=f);return {length:String(v.duration),bytes:[...new Uint8Array(await blob.arrayBuffer())]}})
  assert.equal(made.length,'Infinity','the clip must really lack a length')
  await a.getByLabel('Watch a file together',{exact:true}).first().setInputFiles({name:'recorded.webm',mimeType:'video/webm',buffer:Buffer.from(made.bytes)})
  await b.getByText('recorded.webm').waitFor();assert.match(await b.locator('.party time').innerText(),/ \/ 0:0[12]$/)
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
