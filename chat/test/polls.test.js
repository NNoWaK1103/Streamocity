import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS
test('poll rules, private votes and closing',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),post=(poll,content='Lunch?')=>w.owner.call('POST',`/channels/${w.general}/messages`,{content,poll}),live=await w.owner.socket();await live.next('ready')
  for(const bad of [{options:['a']},{options:['a','A']},{options:Array(11).fill(0).map(String)},{options:['a',5]},{options:['a','b'],hours:0},null])assert.equal((await post(bad)).status,400);assert.equal((await post({options:['a','b']},'')).status,400)
  const m=(await post({options:['Pizza','Soup','Rice']})).body.message,vote=(u,options,id=m.id)=>u.call('PUT',`/messages/${id}/vote`,{options}).then(r=>r.status);assert.deepEqual(m.poll.counts,[0,0,0])
  for(const bad of [[0,1],[3],[-1],['0'],'0',[.5]])assert.equal(await vote(ann,bad),400)
  live.seen.length=0;assert.equal(await vote(ann,[1]),200);const seen=await live.next('poll');assert.deepEqual(seen,{id:m.id,channel:w.general,counts:[0,1,0]});assert.ok(!live.seen.some(e=>e.type==='vote'))
  assert.equal(await vote(ann,[2]),200);const view=async u=>(await u.call('GET',`/channels/${w.general}/messages`)).body.messages.find(x=>x.id===m.id).poll;assert.deepEqual((await view(ann)).mine,[2]);assert.deepEqual((await view(w.owner)).mine,[]);assert.deepEqual((await view(w.owner)).counts,[0,0,1])
  assert.equal(await vote(ann,[]),200);assert.deepEqual((await view(ann)).counts,[0,0,0]);assert.equal((await w.owner.call('PATCH','/messages/'+m.id,{content:'Dinner?'})).status,400)
  const many=(await post({options:['a','b'],multi:true},'Which?')).body.message;assert.equal(await vote(ann,[0,1],many.id),200);assert.equal(await vote(ann,[0,0],many.id),400)
  s.app.db.run('update polls set closes=1');assert.equal(await vote(ann,[0]),400);await w.owner.call('DELETE','/messages/'+many.id);assert.equal(s.app.db.get('select count(*) n from votes').n,0);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('polls and voice messages in the interface',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']}),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),page=async u=>{const c=await browser.newContext({viewport:{width:1000,height:760},colorScheme:'dark'}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));p.on('console',m=>{if(m.type()==='error')problems.push(m.text())});await p.goto(s.base);return p},[a,b]=await Promise.all([page(w.owner),page(ann)])
  await a.getByRole('button',{name:'Poll or voice message'}).click();await a.getByRole('button',{name:'Create a poll'}).click();await a.getByLabel('Question').fill('Movie night?');await a.getByLabel('Options, one on each line').fill('Friday\nSaturday\n');await a.getByRole('button',{name:'Post poll'}).click()
  await b.getByRole('button',{name:/Saturday/}).click();await a.getByRole('button',{name:/Saturday 1 · 100%/}).waitFor();await b.locator('.poll [aria-pressed=true]').waitFor()
  await a.getByRole('button',{name:'Poll or voice message'}).click();await a.getByRole('button',{name:'Record a voice message'}).click();await a.getByText('0:01').waitFor();await a.getByRole('button',{name:'Done'}).click();await a.locator('.tray').getByText(/KB|\d B/).waitFor();await a.getByRole('button',{name:'Send',exact:true}).click()
  const sound=b.locator('.voice-message audio');await sound.waitFor();assert.ok(await sound.evaluate(async e=>{e.muted=true;await e.play();await new Promise(r=>setTimeout(r,500));return e.currentTime>.1&&!e.error}));if(shots)await b.screenshot({path:shots+'/poll.png'})
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
