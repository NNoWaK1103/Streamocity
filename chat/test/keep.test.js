import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
test('unread marks and saved messages belong to one person',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),say=async c=>(await w.owner.call('POST',`/channels/${w.general}/messages`,{content:c})).body.message.id,mine=()=>s.app.ctx.snapshot(ann.id),row=()=>mine().channels.find(c=>c.id===w.general)
  const [a,b,c]=[await say('one'),await say('two @ann'),await say('three @ann')];await ann.call('PUT',`/channels/${w.general}/read`,{message:c});assert.equal(row().mentions,0)
  const sock=await ann.socket();await sock.next('ready');assert.equal((await ann.call('PUT',`/messages/${b}/unread`,{})).status,200);const d=await sock.next('unread');assert.deepEqual([d.message,d.mentions],[b-1,2]);assert.equal(row().read,b-1);assert.equal(row().mentions,2)
  for(const id of [a,b,b])assert.equal((await ann.call('PUT',`/messages/${id}/saved`,{})).status,200);assert.deepEqual(new Set(mine().saved),new Set([a,b]));assert.deepEqual(s.app.ctx.snapshot(w.owner.id).saved,[])
  const list=async()=>(await ann.call('GET','/saved')).body.messages.map(m=>m.id);assert.deepEqual(new Set(await list()),new Set([a,b]));await w.owner.call('DELETE','/messages/'+a);assert.deepEqual(await list(),[b])
  for(const bad of ['-1','x','1.5'])assert.equal((await ann.call('GET','/saved?skip='+bad)).status,400,bad)
  // Someone who lost access keeps the bookmark but cannot read the message with it.
  await w.owner.call('DELETE',`/servers/${w.server}/members/${ann.id}`);assert.deepEqual(await list(),[]);assert.equal((await ann.call('PUT',`/messages/${c}/saved`,{})).status,404);assert.equal((await ann.call('PUT',`/messages/${c}/unread`,{})).status,404);assert.equal((await ann.call('DELETE',`/messages/${b}/saved`)).status,200);assert.deepEqual(mine().saved,[]);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('only the owner can hand over a server, with their password',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),password=u=>s.app.db.get('select username from users where id=?',u.id).username,give=(u,to,p)=>u.call('PUT',`/servers/${w.server}/owner`,{user:to,password:p}).then(r=>r.status),owner=()=>s.app.db.get('select owner_id o from servers where id=?',w.server).o
  const right=w.password??s.password?.(password(w.owner))??'correct horse '+password(w.owner)
  assert.equal(await give(ann,ann.id,'correct horse ann'),403);assert.ok([400,401,403].includes(await give(w.owner,ann.id,'wrong password')));assert.equal(owner(),w.owner.id);assert.equal(await give(w.owner,w.owner.id,right),400);assert.equal(await give(w.owner,123,right),404)
  await w.owner.call('PUT',`/servers/${w.server}/members/${ann.id}/timeout`,{minutes:60});const twice=await Promise.all([give(w.owner,ann.id,right),give(w.owner,bob.id,right)]);assert.deepEqual(twice.toSorted(),[200,403]);const now=owner()===ann.id?ann:bob,other=now===ann?bob:ann
  assert.equal((await w.owner.call('DELETE','/servers/'+w.server)).status,403);assert.equal((await w.owner.call('PATCH','/servers/'+w.server,{name:'x'})).status,403);assert.equal((await now.call('PATCH','/servers/'+w.server,{name:'Mine now'})).status,200);assert.equal((await other.call('PATCH','/servers/'+w.server,{name:'x'})).status,403);assert.equal((await now.call('POST',`/channels/${w.general}/messages`,{content:'hi'})).status,201)
  assert.equal((await w.owner.call('DELETE',`/servers/${w.server}/members/me`)).status,200);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('marking as unread holds on every open device',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),page=async()=>{const c=await browser.newContext({viewport:{width:1100,height:760},colorScheme:'dark'}),[name,value]=ann.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base+'/#/c/'+w.general);await p.getByRole('textbox',{name:'Message'}).waitFor();return p}
  for(const c of ['first','second','third'])await w.owner.call('POST',`/channels/${w.general}/messages`,{content:c});const [a,b]=[await page(),await page()],read=()=>s.app.db.get('select message_id r from reads where user_id=? and channel_id=?',ann.id,w.general)?.r,ids=s.app.db.all('select id from messages where channel_id=? order by id',w.general).map(m=>m.id)
  await a.getByText('third').waitFor();await b.getByText('third').waitFor();const m=a.locator('.message',{hasText:'second'});await m.hover();await m.getByRole('button',{name:'More',exact:true}).click();await m.getByRole('button',{name:'Mark as unread from here'}).click()
  for(const p of [a,b]){await p.locator('.row.unread',{hasText:'general'}).waitFor();await p.locator('.day.new').waitFor()}
  await b.locator('.scroll').hover();await b.mouse.wheel(0,200);await a.waitForTimeout(700);assert.equal(read(),ids[1]-1,'looking at it does not undo it')
  await m.hover();await m.getByRole('button',{name:'More',exact:true}).click();await m.getByRole('button',{name:'Save message'}).click();await a.getByRole('button',{name:'Saved messages'}).click();const list=a.getByRole('dialog');await list.getByText('second').waitFor();if(process.env.SHOTS)await a.screenshot({path:process.env.SHOTS+'/saved.png'})
  await list.getByRole('button',{name:'Remove from saved'}).click();await list.getByText('Only you can see this list').waitFor();await list.getByRole('button',{name:'Close',exact:true}).click()
  await a.locator('.row',{hasText:'general'}).getByRole('button').first().click();await a.locator('.row.unread',{hasText:'general'}).waitFor({state:'detached'});await a.waitForTimeout(300);assert.equal(read(),ids[2]);await b.locator('.row.unread',{hasText:'general'}).waitFor({state:'detached'});assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
