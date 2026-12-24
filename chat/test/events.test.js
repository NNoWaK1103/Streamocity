import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
import {P} from '../server/perms.js'
const shots=process.env.SHOTS,hour=3600000
test('events: rules, hidden places and a reminder only for those going',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),other=(await w.owner.call('POST','/servers',{name:'Other'})).body.id,out=await s.user('out',(await w.owner.call('POST',`/servers/${other}/invites`,{})).body.code),at=`/servers/${w.server}/events`,mine=u=>s.app.ctx.snapshot(u.id).servers.find(x=>x.id===w.server).events
  for(const bad of [{starts:Date.now()-1},{starts:Date.now()+400*24*hour},{starts:'x'},{name:''},{place:w.general},{place:5}])assert.equal((await ann.call('POST',at,{name:'Movie',starts:Date.now()+hour,...bad})).status,400,JSON.stringify(bad))
  assert.equal((await out.call('POST',at,{name:'x',starts:Date.now()+hour})).status,404)
  const id=(await ann.call('POST',at,{name:'Movie',starts:Date.now()+hour,place:w.lounge})).body.id;assert.deepEqual(mine(bob)[0].going,[ann.id])
  assert.equal((await bob.call('PATCH','/events/'+id,{name:'Mine',starts:Date.now()+hour})).status,403);assert.equal((await bob.call('DELETE','/events/'+id)).status,403);assert.equal((await out.call('PUT',`/events/${id}/going`,{going:true})).status,404)
  await w.owner.call('PUT',`/events/${id}/going`,{going:true});assert.equal(mine(bob)[0].going.length,2)
  const live=await Promise.all([ann,bob].map(u=>u.socket()));for(const l of live)await l.next('ready')
  s.app.db.run('update events set starts=?',Date.now()+250);await w.owner.call('PUT',`/events/${id}/going`,{going:false})
  const told=await live[0].next('event');assert.equal(told.name,'Movie');assert.equal(told.channel,w.lounge);assert.ok(!live[1].seen.some(e=>e.type==='event'));assert.equal(s.app.db.get('select told from events').told,1)
  // Someone who cannot see the channel learns nothing about the event.
  const everyone=s.app.db.get('select id from roles').id;await w.owner.call('PUT',`/channels/${w.lounge}/overrides/${everyone}`,{allow:0,deny:P.VIEW});assert.deepEqual(mine(bob),[]);assert.equal((await bob.call('PUT',`/events/${id}/going`,{going:true})).status,404);assert.equal(mine(w.owner).length,1)
  await ann.call('DELETE',`/servers/${w.server}/members/me`);assert.equal(s.app.db.get('select count(*) n from going').n,0);assert.equal((await w.owner.call('DELETE','/events/'+id)).status,200);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('forwarding copies real text, keeps the writer and pings nobody',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),secret=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'secret',kind:'text'})).body.id,everyone=s.app.db.get('select id from roles').id;await w.owner.call('PUT',`/channels/${secret}/overrides/${everyone}`,{allow:0,deny:P.VIEW})
  const say=(u,c,b)=>u.call('POST',`/channels/${c}/messages`,b),hidden=(await say(w.owner,secret,{content:'plans'})).body.message,open=(await say(w.owner,w.general,{content:'hi @ann'})).body.message
  assert.equal((await say(ann,w.general,{forward:hidden.id})).status,404);const f=(await say(ann,w.general,{forward:open.id,content:'forged'})).body.message;assert.equal(f.content,'hi @ann');assert.equal(f.forward,'owner');assert.equal(f.author,ann.id)
  assert.equal(s.app.db.get('select count(*) n from mentions where message_id=?',f.id).n,0);assert.equal((await say(w.owner,w.general,{forward:f.id})).body.message.forward,'owner');assert.equal((await ann.call('PATCH','/messages/'+f.id,{content:'changed'})).status,400);assert.equal((await say(ann,w.general,{forward:open.id,reply:open.id})).status,400);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('events and forwarding in the interface',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),page=async u=>{const c=await browser.newContext({viewport:{width:1000,height:760},colorScheme:'dark',timezoneId:'America/New_York'}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));p.on('console',m=>{if(m.type()==='error')problems.push(m.text())});await p.goto(s.base);return p},[a,b]=await Promise.all([page(w.owner),page(ann)])
  await a.getByRole('button',{name:/^Events/}).click();await a.getByRole('button',{name:'Plan an event'}).click();await a.getByLabel('Name').fill('Movie night');const y=new Date().getFullYear()+1;await a.getByLabel('Starts').fill(y+'-01-15T20:30');await a.getByRole('button',{name:'Plan event'}).click();await a.getByText('1 going').waitFor()
  assert.equal(s.app.db.get('select starts from events').starts,Date.UTC(y,0,16,1,30),'the time is read in the local zone')
  await b.getByRole('button',{name:/Events.*Movie night/}).click();await b.getByRole('button',{name:'I am going'}).click();await a.getByText('2 going').waitFor();if(shots)await b.screenshot({path:shots+'/events.png'});await b.getByRole('button',{name:'Close',exact:true}).click()
  s.app.db.run('update events set starts=?',Date.now()+300);await ann.call('PUT',`/events/${s.app.db.get('select id from events').id}/going`,{going:true});await b.getByText('Movie night is starting now').waitFor()
  await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'Bring snacks'});const m=b.locator('.message',{hasText:'Bring snacks'});await m.hover();await m.getByRole('button',{name:'More',exact:true}).click();await m.getByRole('button',{name:'Forward'}).click();await b.getByRole('dialog').getByRole('button',{name:'Forward'}).click();await b.getByText('Forwarded from owner').waitFor()
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
