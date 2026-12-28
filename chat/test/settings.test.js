import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS
test('people decide who may message them and ask to be friends',async()=>{
 const s=await start();try{
  const w=await s.world(),[ann,bob,cat]=[await s.user('ann',w.code),await s.user('bob',w.code),await s.user('cat',w.code)],dm=(from,...to)=>from.call('POST','/dms',{users:to.map(u=>u.id)}),privacy=(u,x)=>u.call('PUT','/me/privacy',x)
  const old=(await dm(cat,ann)).body.id
  for(const bad of ['no',0,null])assert.equal((await privacy(ann,{dms:bad})).status,400)
  const live=await ann.socket();assert.deepEqual((await live.next('ready')).privacy,{dms:true,requests:true})
  assert.equal((await privacy(ann,{dms:false,requests:false})).status,200);assert.deepEqual((await live.next('sync',d=>!d.privacy.dms)).privacy,{dms:false,requests:false})
  assert.equal((await dm(bob,ann)).status,403);assert.equal((await dm(bob,cat,ann)).status,403);assert.equal((await bob.call('POST','/friends',{username:'ann'})).status,403)
  const group=(await dm(bob,cat,w.owner)).body.id;assert.equal((await bob.call('PUT',`/groups/${group}/members/${ann.id}`,{})).status>=400,true)
  // What already existed stays, and Ann can still reach others.
  assert.equal((await dm(cat,ann)).body.id,old);assert.equal((await dm(ann,bob)).status,201)
  assert.equal((await ann.call('POST','/friends',{username:'cat'})).body.state,'out');assert.equal((await cat.call('POST','/friends',{username:'ann'})).body.state,'friend')
  assert.equal((await dm(cat,ann,bob)).status,201);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('microphone, looks and shortcuts follow the settings',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),page=async u=>{const c=await browser.newContext({viewport:{width:1100,height:900},colorScheme:'dark',locale:'en-US'}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>problems.push(e.message))
   await p.addInitScript(()=>{
    // A steady tone instead of a microphone, and the loudest sample that arrives from the other side.
    navigator.mediaDevices.getUserMedia=async()=>{const c=new AudioContext(),o=c.createOscillator(),g=c.createGain(),d=c.createMediaStreamDestination();g.gain.value=.1;o.connect(g).connect(d);o.start();return d.stream}
    window.chimes=[];const real=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){if(a.length)chimes.push(Math.round(this.frequency.value));return real.apply(this,a)}
    const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends R{constructor(...a){super(...a);pcs.push(this)}}
    let ctx,an,seen;window.heard=()=>{const t=pcs.filter(p=>p.connectionState==='connected').flatMap(p=>p.getReceivers()).find(r=>r.track?.kind==='audio')?.track;if(!t)return -1;if(seen!==t){seen=t;ctx??=new AudioContext();an=ctx.createAnalyser();an.fftSize=2048;ctx.createMediaStreamSource(new MediaStream([t])).connect(an)}const d=new Float32Array(2048);an.getFloatTimeDomainData(d);return Math.max(...d.map(Math.abs))}
   });await p.goto(s.base);return p}
  const a=await page(w.owner),b=await page(await s.user('ann',w.code));for(const p of [a,b])await p.getByRole('button',{name:'Lounge',exact:true}).click()
  for(const p of [a,b])await p.getByText('Voice connected').waitFor()
  await a.waitForFunction(()=>chimes.includes(659));const hears=(lo,hi)=>b.waitForFunction(([lo,hi])=>{const h=heard();window.ok=h>=lo&&h<=hi?(window.ok??0)+1:0;return window.ok>=5},[lo,hi],{polling:60})
  await hears(.05,.16)
  const slide=(name,v)=>a.getByLabel(name).evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))},v)
  await a.getByRole('button',{name:'Settings',exact:true}).click();await a.getByRole('tab',{name:'Voice'}).click()
  await slide('Microphone volume',2);await hears(.17,.4);await slide('Microphone volume',.5);await hears(.02,.08);await slide('Microphone volume',1)
  // The tone is at about 74 on the scale, so a mark at 80 closes it off and one at 60 lets it through.
  await slide('Input sensitivity',80);await hears(0,.003);await slide('Input sensitivity',60);await hears(.05,.16)
  await a.getByRole('button',{name:'Test microphone'}).click();await a.waitForFunction(()=>{const v=document.querySelector('meter').value;return v>65&&v<85});if(shots)await a.screenshot({path:shots+'/voice.png'});await a.getByRole('button',{name:'Stop test'}).click()
  await slide('Volume of voices',.3)
  // Back to the untouched microphone, and nobody lost the call.
  await slide('Input sensitivity',0);await hears(.05,.16)
  await a.getByRole('tab',{name:'Appearance'}).click();const size=()=>a.evaluate(()=>getComputedStyle(document.documentElement).fontSize);assert.equal(await size(),'15px')
  await a.getByLabel('Large',{exact:true}).check();assert.equal(await size(),'17.25px');await a.getByLabel('Compact').check();await a.getByLabel('24-hour').check();await a.getByLabel('Reduce motion').check();if(shots)await a.screenshot({path:shots+'/looks.png'})
  await a.getByRole('tab',{name:'Privacy'}).click();const box=a.getByLabel('People from my servers can message me');assert.equal(await box.isChecked(),true);await box.click();for(let i=0;s.app.db.get('select dms from users where id=?',w.owner.id).dms;i++){assert.ok(i<50);await a.waitForTimeout(50)}await a.waitForFunction(()=>!document.querySelector('dialog input[type=checkbox]').checked)
  await a.keyboard.press('Escape');await a.getByRole('button',{name:'general',exact:true}).click();await a.getByRole('textbox',{name:'Message',exact:true}).fill('What time is it?');await a.keyboard.press('Enter');await a.locator('.message time',{hasText:/^Today at \d\d:\d\d$/}).first().waitFor();if(shots)await a.screenshot({path:shots+'/compact.png'})
  await a.keyboard.press('Control+Shift+M');await b.locator('.in-voice li',{hasText:'owner'}).locator('svg').waitFor();await a.keyboard.press('Control+Shift+M');await b.locator('.in-voice li',{hasText:'owner'}).locator('svg').waitFor({state:'detached'})
  await a.reload();await a.waitForFunction(()=>document.documentElement.dataset.density==='compact');assert.equal(await size(),'17.25px')
  await b.waitForFunction(()=>chimes.includes(392));assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
