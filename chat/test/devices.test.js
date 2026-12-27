import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
// The browser's question can stay open for a long time. Its answer belongs to the call it was asked in.
test('a device allowed after leaving the call is switched off, and never reaches the next call',{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),c=await browser.newContext(),[name,value]=w.owner.cookie().split('=');await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'Second',kind:'voice'});await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])
  const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>problems.push(e.message))
  await p.addInitScript(()=>{
   const m=navigator.mediaDevices,real=m.getUserMedia.bind(m);window.streams=[];window.asked=[];window.hold=true;window.contexts=[]
   const ask=what=>async o=>{if(hold)await new Promise(allow=>asked.push(allow));const x=await real(what??o);streams.push(x);return x}
   m.getUserMedia=ask();m.getDisplayMedia=ask({video:true})
   const A=AudioContext;window.AudioContext=class extends A{constructor(...a){super(...a);contexts.push(this)}}
   window.live=()=>[streams.flatMap(x=>x.getTracks()).filter(t=>t.readyState==='live').map(t=>t.kind).sort().join(),contexts.filter(x=>x.state!=='closed').length].join('|')
  })
  await p.goto(s.base);const lounge=p.getByRole('button',{name:'Lounge',exact:true}),second=p.getByRole('button',{name:'Second',exact:true}),leave=()=>p.getByRole('button',{name:/^Leave/}).first().click(),asks=n=>p.waitForFunction(n=>asked.length===n,n),allow=i=>p.evaluate(async i=>{const n=streams.length;asked[i]();while(streams.length===n)await new Promise(r=>setTimeout(r,20));await new Promise(r=>setTimeout(r,400))},i),live=()=>p.evaluate(()=>live()),connected=name=>p.getByRole('button',{name:new RegExp('^Voice connected ?'+name)}).waitFor()
  // Left while the question was open.
  await lounge.click();await asks(1);await leave();await allow(0);assert.equal(await live(),'|0');assert.equal(await p.getByText('Voice connected').count(),0)
  // Left and joined another call. The late answer to the first question changes nothing.
  await lounge.click();await asks(2);await second.click();await asks(3);await allow(2);await connected('Second');assert.equal(await live(),'audio|1');await allow(1);assert.equal(await live(),'audio|1');assert.equal(await p.evaluate(()=>streams.at(-1).getTracks()[0].readyState),'ended')
  // A screen and a camera chosen for this call must not appear in the next one.
  await p.getByRole('button',{name:/^Share (your )?screen/}).first().click();await p.getByRole('dialog').getByRole('button',{name:/share|start/i}).last().click();await asks(4);await p.keyboard.press('Escape');await p.getByRole('dialog').waitFor({state:'detached'})
  await p.evaluate(()=>{window.hold=false});await lounge.click();await connected('Lounge');await allow(3);assert.equal(await live(),'audio|1','the screen was not shared with the other call');assert.equal(await p.getByRole('button',{name:/stop shar/i}).count(),0)
  await p.evaluate(()=>{window.hold=true});await p.getByRole('button',{name:/camera/i}).first().click();await asks(5);await p.evaluate(()=>{window.hold=false});await second.click();await connected('Second');await allow(4);assert.equal(await live(),'audio|1')
  // The ordinary way still works.
  await p.getByRole('button',{name:/camera/i}).first().click();await p.waitForFunction(()=>live()==='audio,video|1');await leave();await p.waitForFunction(()=>live()==='|0')
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
