import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
test('a viewer who agreed passes a stream on, and nobody is stranded',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),people=[w.owner,...await Promise.all(['ann','bob','cat'].map(n=>s.user(n,w.code)))]
  const page=async user=>{
   const c=await browser.newContext({viewport:{width:1100,height:760}}),[name,value]=user.cookie().split('=')
   await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>problems.push(e.message))
   await p.addInitScript(()=>{const Real=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends Real{constructor(...a){super(...a);pcs.push(this)}};window.sending=()=>pcs.filter(x=>x.connectionState==='connected'&&x.getSenders().some(t=>t.track?.kind==='video')).length})
   await p.goto(s.base);return p
  }
  const [a,b,c,d]=await Promise.all(people.map(page)),watch=async p=>{await p.getByRole('button',{name:'Watch',exact:true}).click();await plays(p)},plays=p=>p.waitForFunction(()=>{const v=document.querySelector('.stream.screen video');return v?.videoWidth>0&&v.currentTime>.4}),sends=(p,n)=>p.waitForFunction(n=>sending()===n,n)
  for(const p of [a,b,c,d]){await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor()}
  await a.getByRole('button',{name:'Share screen'}).click();await a.getByLabel('Save my upload').check();await a.getByRole('button',{name:'Choose what to share'}).click()
  // Nobody has agreed yet, so the second viewer is served directly.
  await watch(b);await watch(c);assert.equal(await a.evaluate(()=>sending()),2);assert.equal(await b.evaluate(()=>sending()),0)
  await c.getByRole('button',{name:'Stop watching'}).click();await sends(a,1)
  await b.getByRole('button',{name:'Picture options'}).click();await b.getByLabel('Help pass streams on').check();await b.getByRole('button',{name:'Close',exact:true}).click()
  await watch(c);await watch(d);assert.equal(await a.evaluate(()=>sending()),1,'the sharer uploads once');assert.equal(await b.evaluate(()=>sending()),2)
  await c.getByText('passed on by ann').waitFor();await b.getByText('you pass it on to 2').waitFor();await a.getByText('3 watching').waitFor()
  // Withdrawing the offer moves both viewers back to the source, still playing.
  await b.getByRole('button',{name:'Picture options'}).click();await b.getByLabel('Help pass streams on').uncheck();await sends(a,3);await sends(b,0);await Promise.all([plays(c),plays(d)]);assert.equal(await c.getByText('passed on by').count(),0)
  await d.evaluate(()=>{window.gaps=0;window.look=setInterval(()=>{if(!(document.querySelector('.stream.screen video')?.videoWidth>0))gaps++},20)})
  await b.getByLabel('Help pass streams on').check();await b.getByRole('button',{name:'Close',exact:true}).click()
  await c.getByText('passed on by ann').waitFor();await a.getByText('3 watching').waitFor()
  // Viewers who were already watching move to a helper without losing the picture.
  await sends(a,1);await sends(b,2);await d.getByText('passed on by ann').waitFor();await plays(d);const gap=await d.evaluate(()=>{clearInterval(look);return gaps});assert.equal(gap,0,'the picture never disappears')
  // The helper vanishes without a goodbye.
  await b.context().close();await sends(a,2);await plays(c);await a.getByText('2 watching').waitFor()
  await a.getByRole('button',{name:'Stop sharing'}).click();for(const p of [c,d])await p.locator('.stream.screen').waitFor({state:'detached'})
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
