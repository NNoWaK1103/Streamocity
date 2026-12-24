import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import WebSocket from 'ws'
import {start} from './helpers.js'
import {limiter} from '../server/limits.js'
import {open} from '../server/db.js'
const run=(name,fn)=>test(name,async()=>{const s=await start();try{await fn(s);assert.deepEqual(s.errors,[])}finally{await s.stop()}})

run('the first account needs no invite and later ones do',async s=>{
 assert.equal((await s.client().call('GET','/setup')).body.first,true)
 const w=await s.world()
 assert.equal((await s.client().call('POST','/register',{username:'eve',password:'long enough pw'})).status,403)
 assert.equal((await s.client().call('POST','/register',{username:'eve',password:'long enough pw',invite:'nope'})).status,404)
 await s.user('friend',w.code)
 assert.equal((await s.client().call('POST','/register',{username:'FRIEND',password:'long enough pw',invite:w.code})).status,409)
 assert.equal((await s.client().call('POST','/register',{username:'short',password:'short',invite:w.code})).status,400)
})
run('two simultaneous first registrations cannot both skip the invite',async s=>{
 const r=await Promise.all(['one','two'].map(username=>s.client().call('POST','/register',{username,password:'long enough pw'})))
 assert.deepEqual(r.map(x=>x.status).sort(),[201,403])
})
run('sign in, sign out and password change',async s=>{
 const a=await s.user('owner'),b=s.client()
 assert.equal((await b.call('POST','/login',{username:'owner',password:'wrong password'})).status,401)
 const ok=await b.call('POST','/login',{username:'Owner',password:'correct horse owner'})
 assert.equal(ok.status,200)
 assert.match(ok.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/)
 const live=await b.socket();await live.next('ready')
 assert.equal((await a.call('POST','/me/password',{current:'nope nope nope',password:'a brand new one'})).status,403)
 assert.equal((await a.call('POST','/me/password',{current:'correct horse owner',password:'a brand new one'})).body.signedOut,1)
 assert.equal(await live.closed,4001)
 assert.equal((await b.call('GET','/me')).status,401)
 await a.call('POST','/logout')
 assert.equal((await a.call('GET','/me')).status,401)
})
run('stored credentials are hashed',async s=>{
 const a=await s.user('owner'),row=s.app.db.get('select password from users'),token=a.cookie().split('=')[1]
 assert.match(row.password,/^scrypt\$/)
 assert.notEqual(s.app.db.get('select hash from sessions').hash,token)
})
run('messages arrive live and support edit, reply, reaction and delete',async s=>{
 const w=await s.world(),f=await s.user('friend',w.code),live=await f.socket()
 await live.next('ready')
 const sent=(await w.owner.call('POST',`/channels/${w.general}/messages`,{content:' hello @friend '})).body.message
 const got=await live.next('message')
 assert.equal(got.message.content,'hello @friend');assert.deepEqual(got.mentions,[f.id])
 assert.equal((await f.call('PATCH','/messages/'+sent.id,{content:'hacked'})).status,403)
 await w.owner.call('PATCH','/messages/'+sent.id,{content:'edited'})
 assert.equal((await live.next('edit')).content,'edited')
 await f.call('PUT',`/messages/${sent.id}/reactions/${encodeURIComponent('👍')}`)
 assert.equal((await live.next('reaction')).count,1)
 assert.equal((await f.call('PUT',`/messages/${sent.id}/reactions/abc`)).status,400)
 await f.call('POST',`/channels/${w.general}/messages`,{content:'yes',reply:sent.id})
 const list=(await f.call('GET',`/channels/${w.general}/messages`)).body
 assert.equal(list.messages[1].reply.content,'edited')
 assert.deepEqual(list.messages[0].reactions,[{emoji:'👍',count:1,mine:true}])
 assert.equal((await f.call('DELETE','/messages/'+sent.id)).status,403)
 assert.equal((await w.owner.call('DELETE','/messages/'+sent.id)).status,200)
 await live.next('delete')
})
run('a repeated nonce posts once',async s=>{
 const w=await s.world(),go=()=>w.owner.call('POST',`/channels/${w.general}/messages`,{content:'once',nonce:'abc'})
 const [a,b]=[await go(),await go()]
 assert.equal(a.body.message.id,b.body.message.id)
 assert.equal(s.app.db.get('select count(*) n from messages').n,1)
})
run('history pages in order without gaps',async s=>{
 const w=await s.world()
 for(let i=0;i<120;i++)s.app.ctx.post(w.owner.id,w.general,{content:'m'+i})
 const get=async q=>(await w.owner.call('GET',`/channels/${w.general}/messages?${q}`)).body.messages
 const last=await get('limit=50'),prev=await get('limit=50&before='+last[0].id)
 assert.equal(last.at(-1).content,'m119');assert.equal(prev.at(-1).content,'m69')
 assert.deepEqual((await get('limit=5&after='+prev.at(-1).id)).map(m=>m.content),['m70','m71','m72','m73','m74'])
 assert.ok((await get('limit=20&around='+prev[0].id)).some(m=>m.id===prev[0].id))
 assert.equal((await w.owner.call('GET',`/channels/${w.general}/messages?limit=9999`)).status,400)
})
run('unread and mention counts follow the read marker',async s=>{
 const w=await s.world(),f=await s.user('friend',w.code)
 const m=s.app.ctx.post(w.owner.id,w.general,{content:'@friend look'})
 const state=()=>s.app.ctx.snapshot(f.id).channels.find(c=>c.id===w.general)
 assert.equal(state().mentions,1);assert.ok(state().last>state().read)
 await f.call('PUT',`/channels/${w.general}/read`,{message:m.id})
 assert.equal(state().mentions,0);assert.equal(state().last,state().read)
})
run('private channels stay hidden everywhere',async s=>{
 const w=await s.world(),f=await s.user('friend',w.code),live=await f.socket();await live.next('ready')
 const secret=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'secret',kind:'text',private:true})).body.id
 const sync=await live.next('sync')
 assert.ok(!sync.channels.some(c=>c.id===secret))
 const m=(await w.owner.call('POST',`/channels/${secret}/messages`,{content:'hidden @friend'})).body.message
 for(const [method,path,body] of [['GET',`/channels/${secret}/messages`],['POST',`/channels/${secret}/messages`,{content:'x'}],['POST',`/channels/${secret}/typing`,{}],['PUT',`/channels/${secret}/read`,{message:1}],['GET',`/channels/${secret}/pins`],['DELETE','/messages/'+m.id],['PUT',`/messages/${m.id}/pin`,{}],['PUT',`/messages/${m.id}/reactions/${encodeURIComponent('👍')}`],['PATCH','/channels/'+secret,{name:'x'}]])
  assert.equal((await f.call(method,path,body)).status,404,method+path)
 await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'visible'})
 assert.equal((await live.next('message')).message.content,'visible')
 assert.ok(!live.seen.some(e=>JSON.stringify(e).includes('hidden')))
})
run('outsiders cannot reach a server and members cannot manage it',async s=>{
 const w=await s.world(),f=await s.user('friend',w.code)
 assert.equal((await f.call('PATCH','/servers/'+w.server,{name:'Mine'})).status,403)
 assert.equal((await f.call('POST',`/servers/${w.server}/channels`,{name:'x',kind:'text'})).status,403)
 assert.equal((await f.call('DELETE','/servers/'+w.server)).status,403)
 await f.call('DELETE',`/servers/${w.server}/members/me`)
 assert.equal((await f.call('GET',`/channels/${w.general}/messages`)).status,404)
 assert.equal((await f.call('POST',`/servers/${w.server}/invites`,{})).status,404)
 assert.equal((await w.owner.call('DELETE',`/servers/${w.server}/members/me`)).status,400)
})
run('invite use limits hold',async s=>{
 const w=await s.world(),code=(await w.owner.call('POST',`/servers/${w.server}/invites`,{uses:1})).body.code
 await s.user('friend',code)
 await assert.rejects(s.user('late',code),/invalid or has expired/)
})
run('cross-site and unknown-host requests are refused',async s=>{
 const a=await s.user('owner')
 assert.equal((await a.call('POST','/servers',{name:'x'},{origin:'https://evil.example'})).status,403)
 const code=await new Promise(ok=>{const ws=new WebSocket(s.base.replace('http','ws')+'/gateway',{origin:'https://evil.example',headers:{cookie:a.cookie()}});ws.on('unexpected-response',(_,r)=>{ok(r.statusCode);ws.terminate()});ws.on('error',()=>{})})
 assert.equal(code,401)
 const {request}=await import('node:http')
 const status=await new Promise(ok=>request(s.base+'/api/setup',{headers:{host:'evil.example'}},r=>{r.resume();ok(r.statusCode)}).end())
 assert.equal(status,421)
})
run('bad input is refused cleanly',async s=>{
 const w=await s.world()
 for(const body of [{content:''},{content:'x'.repeat(4001)},{content:5},{content:'x',reply:1}])assert.equal((await w.owner.call('POST',`/channels/${w.general}/messages`,body)).status,400)
 assert.equal((await w.owner.call('GET','/channels/abc/messages')).status,400)
 assert.equal((await w.owner.call('GET','/nothing')).status,404)
 assert.equal((await w.owner.call('POST','/servers',{name:'x'.repeat(70000)})).status,413)
})
test('rate limits refill over time',()=>{
 let t=0;const l=limiter(()=>t)
 l.take('a',2,10);l.take('a',2,10);assert.throws(()=>l.take('a',2,10),/Too many/)
 t=5000;l.take('a',2,10);l.stop()
})
test('data and ID order survive a restart',()=>{
 const dir=mkdtempSync(join(tmpdir(),'chat-'))
 try{
  const a=open(join(dir,'x.db')),id=a.id()
  a.run('insert into users(id,username,display,password,created) values(?,?,?,?,?)',id,'u','u','x',1);a.close()
  const b=open(join(dir,'x.db'));assert.equal(b.get('select id from users').id,id);assert.ok(b.id()>id);b.close()
 }finally{rmSync(dir,{recursive:true})}
})
