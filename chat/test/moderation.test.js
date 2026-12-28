import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start,scrambled} from './helpers.js'
import {P} from '../server/perms.js'
const run=(name,fn,options)=>test(name,async()=>{const s=await start(options);try{await fn(s);assert.deepEqual(s.errors,[])}finally{await s.stop()}})
const say=(u,c,content='hi')=>u.call('POST',`/channels/${c}/messages`,{content})
run('a timeout leaves reading only, survives rejoining and ends by itself',async s=>{
 const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),at=`/servers/${w.server}/members/${ann.id}/timeout`,everyone=s.app.db.get('select id from roles').id
 const live=await ann.socket();await live.next('ready');live.ws.send(JSON.stringify({type:'voice:join',data:{channel:w.lounge}}));await live.next('voice:ready')
 // A channel that explicitly allows writing must not get around it.
 await w.owner.call('PUT',`/channels/${w.general}/overrides/${everyone}`,{allow:P.SEND,deny:0});const mine=(await say(ann,w.general)).body.message
 assert.equal((await bob.call('PUT',at,{minutes:5})).status,403);assert.equal((await w.owner.call('PUT',at,{minutes:0})).status,400);assert.equal((await w.owner.call('PUT',at,{minutes:5})).status,200)
 await live.next('voice:left');assert.equal((await say(ann,w.general)).status,403);assert.equal((await ann.call('PUT',`/messages/${mine.id}/reactions/${encodeURIComponent('👍')}`,{})).status,403);assert.equal((await ann.call('PATCH','/messages/'+mine.id,{content:'x'})).status,403)
 assert.equal((await ann.call('GET',`/channels/${w.general}/messages`)).status,200);assert.ok(s.app.ctx.snapshot(ann.id).servers[0].timeout>Date.now());assert.equal(s.app.ctx.snapshot(bob.id).servers[0].timeouts,undefined);assert.ok(s.app.ctx.snapshot(w.owner.id).servers[0].timeouts[ann.id])
 await ann.call('DELETE',`/servers/${w.server}/members/me`);await ann.call('POST','/invites/'+w.code,{});assert.equal((await say(ann,w.general)).status,403)
 await w.owner.call('DELETE',at);assert.equal((await say(ann,w.general)).status,201)
 // Shorten a real timeout so the timer itself is what ends it.
 await w.owner.call('PUT',at,{minutes:5});s.app.db.run('update timeouts set until=?',Date.now()+150);s.app.ctx.perms.clear();await bob.call('POST','/me/password',{});await w.owner.call('PUT',`/servers/${w.server}/members/${bob.id}/timeout`,{minutes:5});live.seen.length=0
 await live.next('sync',d=>d.servers[0].timeout===undefined&&(d.servers[0].perms&P.SEND));assert.equal((await say(ann,w.general)).status,201);assert.equal((await say(bob,w.general)).status,403)
 // Administrators and people above you are out of reach.
 const role=(await w.owner.call('POST',`/servers/${w.server}/roles`,{name:'boss'})).body.id;await w.owner.call('PATCH','/roles/'+role,{perms:P.ADMIN});await w.owner.call('PUT',`/servers/${w.server}/members/${ann.id}/roles/${role}`,{});assert.equal((await w.owner.call('PUT',at,{minutes:5})).status,400)
})
run('slow mode covers a channel and its threads, but not moderators',async s=>{
 const w=await s.world(),ann=await s.user('ann',w.code);await w.owner.call('PATCH','/channels/'+w.general,{slow:3600});assert.equal((await ann.call('PATCH','/channels/'+w.general,{slow:0})).status,403)
 assert.equal((await say(ann,w.general,'')).status,400);const first=await say(ann,w.general);assert.equal(first.status,201);const second=await say(ann,w.general);assert.equal(second.status,429);assert.match(second.body.error,/Slow mode is on\. Wait 60 minutes/)
 assert.equal((await say(w.owner,w.general)).status,201);assert.equal((await say(w.owner,w.general)).status,201)
 const id=(await ann.call('POST',`/messages/${first.body.message.id}/thread`,{name:'t'})).body.id;assert.equal((await say(ann,id)).status,201);assert.equal((await say(ann,id)).status,429)
 await w.owner.call('PATCH','/channels/'+w.general,{slow:0});assert.equal((await say(ann,w.general)).status,201)
})
run('marking a server read clears it everywhere',async s=>{
 const w=await s.world(),ann=await s.user('ann',w.code),unread=()=>s.app.ctx.snapshot(ann.id).channels.filter(c=>c.kind==='text'&&!c.thread&&(c.last>c.read||c.mentions)).length
 await say(w.owner,w.general,'@ann look');assert.equal(unread(),1);assert.equal((await ann.call('POST',`/servers/${w.server}/read`,{})).status,200);assert.equal(unread(),0);assert.equal((await ann.call('POST','/servers/999/read',{})).status,404)
})
run('a webhook goes when the person who made it leaves, is banned or deletes their account',async s=>{
 const w=await s.world(),role=(await w.owner.call('POST',`/servers/${w.server}/roles`,{name:'mods'})).body.id
 await w.owner.call('PATCH','/roles/'+role,{perms:P.VIEW|P.SEND|P.MANAGE_CHANNELS})
 const post=async path=>(await fetch(s.base+path,{method:'POST',headers:{'content-type':'application/json'},body:'{"content":"hello"}'})).status
 const hook=async u=>(await u.call('POST',`/channels/${w.general}/webhooks`,{name:'Builds'})).body.path
 const mod=async name=>{const u=await s.user(name,w.code);await w.owner.call('PUT',`/servers/${w.server}/members/${u.id}/roles/${role}`,{});return u}
 const kept=await hook(w.owner),ends={ann:u=>w.owner.call('PUT',`/servers/${w.server}/bans/${u.id}`,{}),bob:u=>w.owner.call('DELETE',`/servers/${w.server}/members/${u.id}`),cat:u=>u.call('DELETE',`/servers/${w.server}/members/me`),dan:u=>u.call('DELETE','/me',{password:'correct horse dan'})}
 for(const [name,end] of Object.entries(ends)){
  const u=await mod(name),path=await hook(u);assert.equal(await post(path),204);assert.equal((await end(u)).status,200);assert.equal(await post(path),404,name)
 }
 assert.equal(await post(kept),204)
})
run('leaving first does not avoid a ban',async s=>{
 const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),at=`/servers/${w.server}/bans/`
 await ann.call('DELETE',`/servers/${w.server}/members/me`)
 assert.equal((await bob.call('PUT',at+ann.id,{})).status,403);assert.equal((await w.owner.call('PUT',at+'999',{})).status,404)
 assert.equal((await w.owner.call('PUT',at+ann.id,{})).status,200);assert.equal((await ann.call('POST','/invites/'+w.code,{})).status,403)
})
run('a blocked person cannot pin in a direct message',async s=>{
 const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),dm=(await ann.call('POST','/dms',{users:[bob.id]})).body.id
 const id=(await ann.call('POST',`/channels/${dm}/messages`,{sealed:scrambled()})).body.message.id,pin=(u,pinned)=>u.call('PUT',`/messages/${id}/pin`,{pinned})
 assert.equal((await pin(bob,true)).status,200);await ann.call('PUT','/blocks/'+bob.id,{})
 assert.equal((await pin(bob,false)).status,403);assert.equal((await pin(ann,false)).status,403)
 await ann.call('DELETE','/blocks/'+bob.id);assert.equal((await pin(bob,false)).status,200)
})
run('uploads that finish together cannot pass the storage quota',async s=>{
 const w=await s.world(),size=600000
 const begin=async()=>(await w.owner.call('POST',`/channels/${w.general}/uploads`,{name:'a.bin',size})).body.id
 const finish=id=>fetch(`${s.base}/api/uploads/${id}?from=0`,{method:'PUT',headers:{origin:s.base,cookie:w.owner.cookie()},body:Buffer.alloc(size)}).then(r=>r.status)
 // Both fit when they start, but not together.
 const first=await begin(),direct=()=>fetch(`${s.base}/api/channels/${w.general}/files`,{method:'POST',headers:{origin:s.base,cookie:w.owner.cookie()},body:Buffer.alloc(size)}).then(r=>r.status)
 assert.equal(await direct(),201);assert.equal(await finish(first),413)
 assert.equal(s.app.db.get('select sum(size) n from files').n,size)
},{quota:1000000})
test('moderation in the interface',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),page=async u=>{const c=await browser.newContext({viewport:{width:1280,height:800}}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base);return p},[a,b]=await Promise.all([page(w.owner),page(ann)])
  assert.equal((await b.locator('.composer').innerText()).trim(),'','nothing is written above the message box')
  await a.getByRole('button',{name:'Settings for general'}).click();await a.getByLabel('Slow mode').selectOption('3600');await a.getByRole('button',{name:'Save',exact:true}).click();await b.getByText('Slow mode is on').waitFor();await a.getByRole('button',{name:'Close',exact:true}).click()
  await a.locator('.members').getByRole('button',{name:/ann/}).click();await a.getByRole('button',{name:'Time out'}).click();await a.getByLabel('For how long').selectOption('60');await a.getByRole('dialog').getByRole('button',{name:'Time out'}).click();await b.getByText('You are timed out until').waitFor()
  await a.locator('.members').getByRole('button',{name:/ann/}).click();await a.getByRole('button',{name:'End timeout'}).click();await b.getByRole('textbox',{name:'Message',exact:true}).waitFor()
  // Someone who already left is banned from their name on an old message.
  await a.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click()
  await say(ann,w.general,'goodbye');await a.getByText('goodbye').waitFor();await ann.call('DELETE',`/servers/${w.server}/members/me`);await a.locator('.members').getByRole('button',{name:/ann/}).waitFor({state:'detached'})
  await a.locator('.message',{hasText:'goodbye'}).getByRole('button',{name:'ann'}).first().click();await a.getByRole('button',{name:'Ban',exact:true}).click();await a.getByRole('dialog').getByRole('button',{name:'Ban',exact:true}).click()
  await a.getByRole('dialog').waitFor({state:'detached'});assert.equal((await ann.call('POST','/invites/'+w.code,{})).status,403)
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
