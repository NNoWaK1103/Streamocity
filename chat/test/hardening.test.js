import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {scrambled,start} from './helpers.js'
import {P} from '../server/perms.js'
const run=(name,fn,options)=>test(name,async()=>{const s=await start(options);try{await fn(s);assert.deepEqual(s.errors,[])}finally{await s.stop()}})
run('a block stops edits, reactions and calls',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),b=await s.user('bob',w.code),dm=(await a.call('POST','/dms',{users:[b.id]})).body.id,m=(await a.call('POST',`/channels/${dm}/messages`,{sealed:scrambled()})).body.message
 const live=await a.socket(),other=await b.socket();await live.next('ready');await other.next('ready')
 live.ws.send(JSON.stringify({type:'voice:join',data:{channel:dm}}));await live.next('voice:ready')
 await b.call('PUT','/blocks/'+a.id,{});await live.next('voice:left')
 assert.equal((await a.call('PATCH','/messages/'+m.id,{content:'rude'})).status,403)
 assert.equal((await a.call('PUT',`/messages/${m.id}/reactions/${encodeURIComponent('👍')}`)).status,403)
 live.ws.send(JSON.stringify({type:'voice:join',data:{channel:dm}}));await live.next('voice:left')
 assert.equal((await b.call('GET',`/channels/${dm}/messages`)).body.messages.length,1)
})
run('invites can be listed and cancelled, and a ban cancels them',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),mine=(await a.call('POST',`/servers/${w.server}/invites`,{})).body.code
 assert.deepEqual((await a.call('GET',`/servers/${w.server}/invites`)).body.invites.map(i=>i.code),[mine])
 assert.equal((await a.call('DELETE',`/servers/${w.server}/invites/${w.code}`)).status,404)
 assert.equal((await w.owner.call('GET',`/servers/${w.server}/invites`)).body.invites.length,2)
 await w.owner.call('PUT',`/servers/${w.server}/bans/${a.id}`,{});assert.equal((await s.client().call('GET','/invites/'+mine)).status,404)
 assert.equal((await w.owner.call('DELETE',`/servers/${w.server}/invites/${w.code}`)).status,200);assert.equal((await s.client().call('GET','/invites/'+w.code)).status,404)
})
run('deleting an account removes the person but keeps the conversation',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code);await a.call('PATCH','/me',{display:'Ann Example',bio:'private bio'})
 await a.call('POST',`/channels/${w.general}/messages`,{content:'hello'})
 assert.equal((await a.call('DELETE','/me',{password:'wrong password'})).status,403);assert.equal((await w.owner.call('DELETE','/me',{password:'correct horse owner'})).status,400)
 assert.equal((await a.call('DELETE','/me',{password:'correct horse ann'})).status,200)
 assert.equal((await s.client().call('POST','/login',{username:'ann',password:'correct horse ann'})).status,401)
 const d=(await w.owner.call('GET',`/channels/${w.general}/messages`)).body;assert.equal(d.messages[0].content,'hello');assert.equal(d.users[0].display,'Deleted user')
 assert.ok(!/Ann Example|private bio/.test(JSON.stringify(s.app.db.all('select * from users'))));await s.user('ann',w.code)
})
run('rapid changes reach everyone with the latest state',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),live=await a.socket();await live.next('ready')
 for(let i=0;i<10;i++)await w.owner.call('PATCH','/servers/'+w.server,{name:'Name '+i})
 await live.next('sync',d=>d.servers[0].name==='Name 9')
 const role=(await w.owner.call('POST',`/servers/${w.server}/roles`,{name:'R'})).body.id;await w.owner.call('PATCH','/roles/'+role,{perms:P.KICK});await w.owner.call('PUT',`/servers/${w.server}/members/${a.id}/roles/${role}`,{})
 const last=await live.next('sync',d=>d.servers[0].perms&P.KICK);assert.deepEqual(last.servers[0].members.find(m=>m.id===a.id).roles,[role])
})
run('the client is compressed and cached',async s=>{
 const r=await fetch(s.base+'/client.js',{headers:{'accept-encoding':'br'}});assert.equal(r.headers.get('content-encoding'),'br');assert.ok((await r.text()).length>50000)
 assert.equal((await fetch(s.base+'/client.js',{headers:{'if-none-match':r.headers.get('etag')}})).status,304)
},{publicDir:'chat/public'})
test('the server owner can reset a forgotten password',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'chat-reset-'));let s
 try{
  s=await start({database:join(dir,'chat.db')});await s.user('owner');await s.stop()
  const password=/: (\S+)/.exec(execFileSync(process.execPath,['chat/host.cjs','reset-password','owner'],{env:{...process.env,DATA:dir}}))[1]
  s=await start({database:join(dir,'chat.db')});const c=s.client()
  assert.equal((await c.call('POST','/login',{username:'owner',password:'correct horse owner'})).status,401);assert.equal((await c.call('POST','/login',{username:'owner',password})).status,200)
 }finally{await s?.stop();rmSync(dir,{recursive:true})}
})
