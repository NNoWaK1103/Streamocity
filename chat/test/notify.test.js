import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
test('notification choices belong to one account and end on time',async()=>{
 const s=await start()
 try{
  const w=await s.world(),a=await s.user('ann',w.code),out=await s.user('eve',w.code),mine=u=>s.app.ctx.snapshot(u.id).notify,put=(u,scope,body)=>u.call('PUT','/notify/'+scope,body).then(r=>r.status)
  const one=await a.socket(),two=await a.socket();await one.next('ready');await two.next('ready')
  assert.equal(await put(a,w.general,{level:'none',minutes:60}),200);const seen=await two.next('notify');assert.equal(seen[w.general].level,'none');assert.ok(seen[w.general].until>Date.now()+3500000)
  assert.equal(await put(a,w.server,{level:'all'}),200);assert.equal(await put(a,0,{level:'all'}),200);assert.deepEqual(mine(w.owner),{})
  for(const [scope,body] of [[w.general,{level:'loud'}],[w.general,{level:'all',minutes:5}],[w.general,{level:'none',minutes:-1}]])assert.equal(await put(a,scope,body),400)
  assert.equal(await put(a,'x',{level:'all'}),404);assert.equal(await put(a,12345,{level:'all'}),404)
  s.app.db.run('update notify set until=1 where scope=?',w.general);assert.equal(mine(a)[w.general],undefined)
  // Choices for a place disappear with it.
  assert.equal(await put(out,w.general,{level:'none'}),200);assert.equal(await put(out,w.server,{level:'all'}),200);assert.equal((await out.call('DELETE',`/servers/${w.server}/members/me`)).status,200);assert.deepEqual(mine(out),{});assert.equal(await put(out,w.general,{level:'all'}),404)
  assert.equal(await put(a,w.general,{level:'none'}),200);await w.owner.call('DELETE','/channels/'+w.general);assert.equal(mine(a)[w.general],undefined);assert.equal(s.app.db.get('select count(*) n from notify where user_id=? and scope=?',a.id,w.general).n,0)
  assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('a muted channel stays quiet but still shows mentions',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),other=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'busy',kind:'text'})).body.id;assert.ok(other)
  const c=await browser.newContext(),[name,value]=ann.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])
  const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base)
  const row=p.locator('.row',{hasText:'busy'}),say=content=>w.owner.call('POST',`/channels/${other}/messages`,{content});await row.getByRole('button').first().click();await p.getByRole('heading',{name:'busy',exact:true}).first().waitFor()
  await p.getByRole('button',{name:'Notifications',exact:true}).click();await p.getByLabel('Nothing').check();await p.getByLabel('For how long').selectOption('60');await p.getByRole('button',{name:'Save',exact:true}).click();await p.locator('[aria-label=Notifications][aria-pressed=true]').waitFor()
  await p.locator('.row',{hasText:'general'}).getByRole('button').first().click();await p.getByRole('heading',{name:'general',exact:true}).first().waitFor()
  await say('chatter');await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'marker'});await p.getByRole('log').getByText('marker').waitFor();assert.equal(await p.locator('.row.unread',{hasText:'busy'}).count(),0)
  await say('hey @ann');await row.locator('.badge').waitFor()
  await p.reload();await row.getByRole('button').first().click();await p.locator('[aria-label=Notifications][aria-pressed=true]').waitFor();assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
