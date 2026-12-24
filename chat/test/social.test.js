import test from 'node:test'
import assert from 'node:assert/strict'
import {scrambled,start} from './helpers.js'
import {P,DEFAULT} from '../server/perms.js'
const run=(name,fn)=>test(name,async()=>{const s=await start();try{await fn(s);assert.deepEqual(s.errors,[])}finally{await s.stop()}})
const ok=(r,status=200)=>{assert.ok(r.status===status||status===200&&r.status===201,JSON.stringify(r));return r.body}
run('friend requests, acceptance and blocking',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),b=await s.user('bob',w.code),kind=(x,y)=>s.app.ctx.snapshot(x.id).relations.find(r=>r.id===y.id)?.kind
 assert.equal((await a.call('POST','/friends',{username:'ann'})).status,404)
 ok(await a.call('POST','/friends',{username:'@Bob'}));assert.equal(kind(b,a),'in')
 assert.equal((await a.call('PUT','/friends/'+b.id,{})).status,404)
 ok(await b.call('PUT','/friends/'+a.id,{}));assert.equal(kind(a,b),'friend')
 const dm=ok(await a.call('POST','/dms',{users:[b.id]})).id
 ok(await b.call('PUT','/blocks/'+a.id,{}));assert.equal(kind(a,b),undefined);assert.equal(kind(b,a),'block')
 assert.equal((await a.call('POST',`/channels/${dm}/messages`,{sealed:scrambled()})).status,403)
 assert.equal(ok(await a.call('POST','/friends',{username:'bob'})).state,'out');assert.equal(kind(a,b),undefined)
 assert.equal((await a.call('POST',`/channels/${dm}/typing`,{})).status,403)
 ok(await b.call('DELETE','/blocks/'+a.id));ok(await a.call('POST',`/channels/${dm}/messages`,{sealed:scrambled()}))
})
run('direct messages are private and reused',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),b=await s.user('bob',w.code)
 const dm=ok(await a.call('POST','/dms',{users:[b.id]})).id
 assert.equal(ok(await b.call('POST','/dms',{users:[a.id]})).id,dm)
 const m=ok(await a.call('POST',`/channels/${dm}/messages`,{sealed:scrambled()})).message
 for(const [method,path,body] of [['GET',`/channels/${dm}/messages`],['DELETE','/messages/'+m.id],['PATCH','/channels/'+dm,{name:'x'}]])assert.equal((await w.owner.call(method,path,body)).status,404)
 assert.ok(!JSON.stringify(s.app.ctx.snapshot(w.owner.id)).includes(String(dm)))
 assert.equal(s.app.ctx.snapshot(b.id).channels.find(c=>c.id===dm).mentions,1)
})
run('strangers cannot open conversations',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code);await a.call('DELETE',`/servers/${w.server}/members/me`)
 assert.equal((await a.call('POST','/dms',{users:[w.owner.id]})).status,403)
})
run('groups can grow, be renamed and be left',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),b=await s.user('bob',w.code),c=await s.user('cat',w.code)
 const g=ok(await a.call('POST','/dms',{users:[b.id,w.owner.id],name:'Trio'})).id
 assert.equal((await c.call('PATCH','/groups/'+g,{name:'x'})).status,404)
 ok(await b.call('PUT',`/groups/${g}/${c.id}`,{}));ok(await c.call('PATCH','/groups/'+g,{name:'Four'}))
 ok(await a.call('DELETE','/groups/'+g));assert.equal((await a.call('GET',`/channels/${g}/messages`)).status,404)
})
run('role managers cannot raise themselves',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),b=await s.user('bob',w.code),role=async(name,perms)=>{const id=ok(await w.owner.call('POST',`/servers/${w.server}/roles`,{name})).id;ok(await w.owner.call('PATCH','/roles/'+id,{perms}));return id}
 const admin=await role('Admin',P.ADMIN);const mod=await role('Mod',P.MANAGE_ROLES|P.KICK|P.BAN);const low=await role('Low',0)
 // New roles are added at the bottom, so Admin > Mod > Low.
 ok(await w.owner.call('PUT',`/servers/${w.server}/members/${a.id}/roles/${mod}`,{}))
 for(const [method,path,body] of [['PUT',`/servers/${w.server}/members/${a.id}/roles/${admin}`,{}],['PATCH','/roles/'+mod,{perms:P.ADMIN}],['PATCH','/roles/'+low,{perms:P.ADMIN}],['PATCH','/roles/'+low,{perms:P.MANAGE_SERVER}],['DELETE','/roles/'+admin],['POST',`/roles/${low}/move`,{up:true}],['DELETE',`/servers/${w.server}/members/${w.owner.id}`],['PUT',`/servers/${w.server}/bans/${w.owner.id}`,{}]])assert.equal((await a.call(method,path,body)).status,403,method+path)
 ok(await a.call('PATCH','/roles/'+low,{perms:P.KICK}));ok(await a.call('PUT',`/servers/${w.server}/members/${b.id}/roles/${low}`,{}))
 assert.equal((await b.call('DELETE',`/servers/${w.server}/members/${a.id}`)).status,403)
 ok(await a.call('DELETE',`/servers/${w.server}/members/${b.id}`))
 assert.equal((await b.call('GET',`/channels/${w.general}/messages`)).status,404)
})
run('bans block rejoining until lifted',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code)
 ok(await w.owner.call('PUT',`/servers/${w.server}/bans/${a.id}`,{reason:'spam'}))
 assert.equal((await a.call('POST','/invites/'+w.code,{})).status,403)
 assert.equal(ok(await w.owner.call('GET',`/servers/${w.server}/bans`)).bans[0].reason,'spam')
 ok(await w.owner.call('DELETE',`/servers/${w.server}/bans/${a.id}`));ok(await a.call('POST','/invites/'+w.code,{}))
 assert.equal(ok(await w.owner.call('GET',`/servers/${w.server}/audit`)).entries.length,2)
})
run('channel overrides open and close access live',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),live=await a.socket();await live.next('ready')
 const id=ok(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'vip',kind:'text',private:true})).id,vip=ok(await w.owner.call('POST',`/servers/${w.server}/roles`,{name:'VIP'})).id
 ok(await w.owner.call('PUT',`/channels/${id}/overrides/${vip}`,{allow:P.VIEW,deny:0}))
 assert.equal((await a.call('GET',`/channels/${id}/messages`)).status,404)
 ok(await w.owner.call('PUT',`/servers/${w.server}/members/${a.id}/roles/${vip}`,{}))
 await live.next('sync',d=>d.channels.some(c=>c.id===id));ok(await a.call('GET',`/channels/${id}/messages`))
 ok(await w.owner.call('PUT',`/channels/${id}/overrides/${vip}`,{allow:P.VIEW,deny:P.SEND}))
 assert.equal((await a.call('POST',`/channels/${id}/messages`,{content:'x'})).status,403)
 assert.equal((await w.owner.call('PUT',`/channels/${id}/overrides/${vip}`,{allow:P.ADMIN,deny:0})).status,400)
})
run('a channel manager can see the private channel they made',async s=>{
 const w=await s.world(),a=await s.user('ann',w.code),r=ok(await w.owner.call('POST',`/servers/${w.server}/roles`,{name:'Builder'})).id
 ok(await w.owner.call('PATCH','/roles/'+r,{perms:P.MANAGE_CHANNELS}));ok(await w.owner.call('PUT',`/servers/${w.server}/members/${a.id}/roles/${r}`,{}))
 const id=ok(await a.call('POST',`/servers/${w.server}/channels`,{name:'mine',kind:'text',private:true})).id
 ok(await a.call('POST',`/channels/${id}/messages`,{content:'made it'}))
})
