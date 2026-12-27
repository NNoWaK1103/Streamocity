import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from './helpers.js'
import {P} from '../server/perms.js'
const run=(name,fn)=>test(name,async()=>{const s=await start();try{await fn(s);assert.deepEqual(s.errors,[])}finally{await s.stop()}})
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
run('threads follow their channel in every way',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),live=await a.socket();await live.next('ready')
 const m=(await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'topic'})).body.message
 const id=(await a.call('POST',`/messages/${m.id}/thread`,{name:'Side talk'})).body.id
 assert.equal((await w.owner.call('POST',`/messages/${m.id}/thread`,{name:'Again'})).body.id,id)
 const inside=(await a.call('POST',`/channels/${id}/messages`,{content:'inside'})).body.message
 await live.next('thread',d=>d.thread.count===1)
 assert.equal((await a.call('POST',`/messages/${inside.id}/thread`,{name:'nested'})).status,400)
 assert.equal((await a.call('GET',`/channels/${w.general}/messages`)).body.messages[0].thread.name,'Side talk')
 // Hiding the channel hides the thread, and it cannot be moved or given its own permissions.
 const everyone=s.app.db.get('select id from roles').id
 assert.equal((await w.owner.call('PUT',`/channels/${id}/overrides/${everyone}`,{allow:P.VIEW,deny:0})).status,400);assert.equal((await w.owner.call('PATCH','/channels/'+id,{parent:null})).status,400)
 await w.owner.call('PUT',`/channels/${w.general}/overrides/${everyone}`,{allow:0,deny:P.VIEW})
 assert.equal((await a.call('GET',`/channels/${id}/messages`)).status,404);assert.ok(!s.app.ctx.snapshot(a.id).channels.some(c=>c.id===id))
 assert.deepEqual((await a.call('GET',`/servers/${w.server}/search?q=inside`)).body.messages,[])
 await w.owner.call('DELETE','/channels/'+w.general);assert.equal(s.app.db.get('select count(*) n from channels where id=?',id).n,0);assert.equal(s.app.db.get('select count(*) n from messages').n,0)
})
run('invisible looks exactly like offline',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),watch=await w.owner.socket();await watch.next('ready')
 const one=await a.socket();await one.next('ready');await watch.next('presence',d=>d.online)
 await a.call('PATCH','/me',{status:'invisible',note:'hi'});await watch.next('presence',d=>!d.online);await one.next('status')
 const seen=JSON.stringify(s.app.ctx.snapshot(w.owner.id));assert.ok(!seen.includes('invisible'));assert.ok(!s.app.ctx.snapshot(w.owner.id).online.includes(a.id));assert.equal(s.app.ctx.snapshot(a.id).status,'invisible')
 watch.seen.length=0;one.ws.close();await one.closed;const two=await a.socket();await two.next('ready');await new Promise(r=>setTimeout(r,80))
 assert.ok(!watch.seen.some(m=>m.type==='presence'),'coming and going stays hidden');assert.ok(!watch.seen.some(m=>JSON.stringify(m).includes('invisible')))
 await a.call('PATCH','/me',{status:'dnd'});await watch.next('presence',d=>d.online);assert.equal((await a.call('PATCH','/me',{status:'x'})).status,400)
})
run('custom emoji need permission, a free name and a real picture',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),add=(u,name,body=PNG)=>fetch(`${s.base}/api/servers/${w.server}/emojis`,{method:'POST',body,headers:{origin:s.base,cookie:u.cookie(),'x-name':name}}).then(r=>r.status)
 assert.equal(await add(a,'wave'),403);assert.equal(await add(w.owner,'bad name'),400);assert.equal(await add(w.owner,'wave','text'),400);assert.equal(await add(w.owner,'wave'),201);assert.equal(await add(w.owner,'wave'),409)
 const e=s.app.ctx.snapshot(a.id).servers[0].emojis[0];assert.equal(e.name,'wave');assert.equal((await fetch(`${s.base}/api/files/${e.file}`,{headers:{cookie:a.cookie()}})).status,200)
 assert.equal((await w.owner.call('DELETE',`/servers/${w.server}/emojis/wave`)).status,200);assert.equal((await fetch(`${s.base}/api/files/${e.file}`,{headers:{cookie:a.cookie()}})).status,404)
})
run('emoji outlive the account that added them, and new members start caught up',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),everyone=s.app.db.get('select id from roles').id
 await w.owner.call('PATCH','/roles/'+everyone,{perms:P.VIEW|P.SEND|P.INVITE|P.CONNECT|P.STREAM|P.ATTACH|P.MANAGE_SERVER})
 assert.equal((await fetch(`${s.base}/api/servers/${w.server}/emojis`,{method:'POST',body:PNG,headers:{origin:s.base,cookie:a.cookie(),'x-name':'wave'}})).status,201)
 const m=(await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'topic'})).body.message,id=(await a.call('POST',`/messages/${m.id}/thread`,{name:'Side'})).body.id
 const inside=(await a.call('POST',`/channels/${id}/messages`,{content:'one'})).body.message
 const bob=await s.user('bob',w.code),mine=s.app.ctx.snapshot(bob.id).channels;assert.equal(mine.find(c=>c.id===id).read,0);assert.ok(mine.find(c=>c.id===w.general).read>0)
 const live=await bob.socket();await live.next('ready');await a.call('DELETE','/messages/'+inside.id);await live.next('thread',d=>d.thread.count===0)
 assert.equal((await a.call('DELETE','/me',{password:'correct horse ann'})).status,200)
 const e=s.app.ctx.snapshot(bob.id).servers[0].emojis[0];assert.equal((await fetch(`${s.base}/api/files/${e.file}`,{headers:{cookie:bob.cookie()}})).status,200)
})
run('one account cannot open endless connections',async s=>{
 const w=await s.world(),open=[];for(let i=0;i<20;i++)open.push(await w.owner.socket())
 await assert.rejects(w.owner.socket(),/429/);open[0].ws.close();await open[0].closed;await new Promise(r=>setTimeout(r,50));await w.owner.socket()
})
