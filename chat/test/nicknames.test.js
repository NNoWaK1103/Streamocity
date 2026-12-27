import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
test('who may set a nickname, and where it is used',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),other=(await w.owner.call('POST','/servers',{name:'Other'})).body.id,set=(u,who,nick,sid=w.server)=>u.call('PUT',`/servers/${sid}/members/${who}/nick`,{nick}).then(r=>r.status),nick=(sid,who)=>s.app.ctx.snapshot(w.owner.id).servers.find(x=>x.id===sid).members.find(m=>m.id===who)?.nick
  assert.equal(await set(ann,ann.id,'  Annie  '),200);assert.equal(nick(w.server,ann.id),'Annie');assert.equal(await set(ann,bob.id,'Bobby'),403);assert.equal(await set(ann,w.owner.id,'Boss'),403);assert.equal(await set(ann,ann.id,'x'.repeat(33)),400);assert.equal(await set(ann,ann.id,{a:1}),400)
  assert.ok([403,404].includes(await set(ann,ann.id,'Spy',other)));assert.equal(await set(w.owner,bob.id,'Bobby'),200);assert.equal(nick(w.server,bob.id),'Bobby');assert.equal(await set(w.owner,ann.id,'Ghost',other),404)
  assert.equal(await set(w.owner,w.owner.id,'Chief',other),200);assert.equal(nick(w.server,w.owner.id),null);assert.equal(await set(ann,ann.id,''),200);assert.equal(nick(w.server,ann.id),null)
  // Coming back later starts without the old nickname.
  await w.owner.call('DELETE',`/servers/${w.server}/members/${bob.id}`);await bob.call('POST','/invites/'+w.code,{});assert.equal(nick(w.server,bob.id),null);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('a nickname shows everywhere in its server and nowhere else',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),page=async u=>{const c=await browser.newContext({viewport:{width:1100,height:760},colorScheme:'dark'}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base);await p.getByRole('textbox',{name:'Message'}).waitFor();return p},[a,b]=await Promise.all([page(w.owner),page(ann)])
  await ann.call('POST',`/channels/${w.general}/messages`,{content:'hi all'});await a.getByText('hi all').waitFor()
  await b.locator('.members').getByRole('button',{name:'ann'}).click();await b.getByLabel('Nickname in').fill('Captain Ann');await b.getByRole('button',{name:'Save nickname'}).click();await b.getByText('ann · @ann').waitFor();if(process.env.SHOTS)await b.screenshot({path:process.env.SHOTS+'/nick.png'})
  await a.locator('.members').getByText('Captain Ann').waitFor();await a.locator('.message',{hasText:'hi all'}).locator('.head').getByText('Captain Ann').waitFor()
  const box=a.getByRole('textbox',{name:'Message'});await box.pressSequentially('hey @capt');await a.getByRole('option',{name:/Captain Ann/}).waitFor();await a.keyboard.press('Enter');await a.keyboard.press('Enter');await a.locator('.message .mention',{hasText:'@Captain Ann'}).waitFor();assert.ok(s.app.db.get("select 1 from messages where content='hey @ann'"),'the username is what is stored')
  await ann.call('POST',`/channels/${w.general}/typing`,{});await a.getByText('Captain Ann is typing').waitFor()
  await b.getByRole('button',{name:'Close',exact:true}).click();assert.equal(await b.locator('.me b').first().innerText(),'ann');assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
