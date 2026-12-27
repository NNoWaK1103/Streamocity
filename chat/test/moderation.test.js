import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
import {P} from '../server/perms.js'
const run=(name,fn)=>test(name,async()=>{const s=await start();try{await fn(s);assert.deepEqual(s.errors,[])}finally{await s.stop()}})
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
test('moderation in the interface',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),page=async u=>{const c=await browser.newContext({viewport:{width:1280,height:800}}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base);return p},[a,b]=await Promise.all([page(w.owner),page(ann)])
  assert.equal((await b.locator('.composer').innerText()).trim(),'','nothing is written above the message box')
  await a.getByRole('button',{name:'Settings for general'}).click();await a.getByLabel('Slow mode').selectOption('3600');await a.getByRole('button',{name:'Save',exact:true}).click();await b.getByText('Slow mode is on').waitFor();await a.getByRole('button',{name:'Close',exact:true}).click()
  await a.locator('.members').getByRole('button',{name:/ann/}).click();await a.getByRole('button',{name:'Time out'}).click();await a.getByLabel('For how long').selectOption('60');await a.getByRole('dialog').getByRole('button',{name:'Time out'}).click();await b.getByText('You are timed out until').waitFor()
  await a.locator('.members').getByRole('button',{name:/ann/}).click();await a.getByRole('button',{name:'End timeout'}).click();await b.getByRole('textbox',{name:'Message',exact:true}).waitFor();assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
