import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {start} from './helpers.js'
import {reply} from '../server/stun.js'
import {P} from '../server/perms.js'
const run=(name,fn,options)=>test(name,async()=>{const s=await start(options);try{await fn(s);assert.deepEqual(s.errors,[])}finally{await s.stop()}})
const say=(c,type,data)=>c.ws.send(JSON.stringify({type,data}))
async function pair(s){const w=await s.world(),ann=await s.user('ann',w.code),a=await w.owner.socket(),b=await ann.socket();return {w,ann,a,b}}
run('voice members, signals and leaving',async s=>{
 const {w,ann,a,b}=await pair(s)
 say(a,'voice:join',{channel:w.lounge});const ra=await a.next('voice:ready');assert.deepEqual(ra.peers,[])
 say(b,'voice:join',{channel:w.lounge,muted:true});const rb=await b.next('voice:ready');assert.equal(rb.peers[0].peer,ra.peer)
 const both=await a.next('voice',d=>d.members.length===2);assert.equal(both.members.find(m=>m.user===ann.id).muted,true)
 say(b,'voice:signal',{to:ra.peer,data:{hello:1}});assert.deepEqual(await a.next('voice:signal'),{from:rb.peer,data:{hello:1}})
 b.ws.close();await a.next('voice',d=>d.members.length===1)
})
run('losing access ends a call and streaming needs permission',async s=>{
 const {w,ann,a,b}=await pair(s)
 const everyone=s.app.db.get('select id from roles').id
 await w.owner.call('PUT',`/channels/${w.lounge}/overrides/${everyone}`,{allow:0,deny:P.STREAM})
 say(b,'voice:join',{channel:w.lounge,screen:true});await b.next('voice:ready')
 assert.equal((await a.next('voice')).members[0].screen,false)
 await w.owner.call('DELETE',`/servers/${w.server}/members/${ann.id}`)
 assert.match((await b.next('voice:left')).reason,/no longer/);assert.equal(s.app.ctx.snapshot(w.owner.id).voice[w.lounge],undefined)
})
run('voice in a hidden or text channel is refused and signals stay in the room',async s=>{
 const {w,a,b}=await pair(s),hidden=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'Staff',kind:'voice',private:true})).body.id
 for(const channel of [hidden,w.general,'x',null]){say(b,'voice:join',{channel});await b.next('voice:left')}
 say(a,'voice:join',{channel:hidden});const ra=await a.next('voice:ready')
 say(b,'voice:join',{channel:w.lounge});await b.next('voice:ready')
 say(b,'voice:signal',{to:ra.peer,data:{}});say(b,'nonsense',{});await new Promise(r=>setTimeout(r,100))
 assert.ok(!a.seen.some(m=>m.type==='voice:signal'))
 assert.ok(!b.seen.some(m=>JSON.stringify(m).includes(ra.peer)))
})
run('rooms have a limit and hand out short-lived relay credentials',async s=>{
 const {w,a,b}=await pair(s)
 say(a,'voice:join',{channel:w.lounge});const {ice}=await a.next('voice:ready')
 assert.equal(ice[0].credential,createHmac('sha1','shh').update(ice[0].username).digest('base64'))
 say(b,'voice:join',{channel:w.lounge});assert.match((await b.next('voice:left')).reason,/full/)
},{voice:{limit:1,turn:{urls:['turn:example.com'],secret:'shh'}}})
run('joining on a second device moves the call',async s=>{
 const w=await s.world(),a=await w.owner.socket(),b=await w.owner.socket()
 say(a,'voice:join',{channel:w.lounge});await a.next('voice:ready')
 say(b,'voice:join',{channel:w.lounge});await b.next('voice:ready');assert.match((await a.next('voice:left')).reason,/somewhere else/)
 assert.equal(s.app.ctx.snapshot(w.owner.id).voice[w.lounge].length,1)
})
test('address lookup answers only well-formed requests',()=>{
 const m=Buffer.alloc(20);m.writeUInt16BE(1,0);m.writeUInt32BE(0x2112a442,4);m.fill(7,8)
 const r=reply(m,'203.0.113.9',40000)
 assert.equal(r.readUInt16BE(26)^0x2112,40000);assert.deepEqual([...r.subarray(28)].map((b,i)=>b^m[4+i]),[203,0,113,9])
 assert.equal(reply(m,'2001:db8::1',5).length,44);assert.equal(reply(m.subarray(0,10),'1.2.3.4',5),undefined);m[0]=1;assert.equal(reply(m,'1.2.3.4',5),undefined)
})
