import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {start} from './helpers.js'
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
const run=(name,fn,options={})=>test(name,async()=>{
 const dir=mkdtempSync(join(tmpdir(),'chat-files-')),s=await start({filesDir:dir,...options})
 s.disk=()=>readdirSync(dir)
 s.put=(u,path,body,headers={},method='POST')=>fetch(s.base+'/api'+path,{method,body,headers:{origin:s.base,cookie:u.cookie(),...headers}}).then(async r=>({status:r.status,body:await r.json()}))
 s.fetch=(u,id,headers={},q='')=>fetch(`${s.base}/api/files/${id}${q}`,{headers:{cookie:u.cookie(),...headers}})
 try{await fn(s);assert.deepEqual(s.errors,[])}finally{await s.stop();rmSync(dir,{recursive:true})}
})
const settle=()=>new Promise(r=>setTimeout(r,60))
run('attachments follow channel access and are removed with their message',async s=>{
 const w=await s.world(),ann=await s.user('ann',w.code),secret=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'s',kind:'text',private:true})).body.id
 const f=(await s.put(w.owner,`/channels/${secret}/files`,PNG,{'x-file-name':'a%2F..%2Fpic.png','x-width':'1','x-height':'1'})).body.file
 assert.deepEqual([f.name,f.type,f.width],['a..pic.png','image/png',1])
 assert.equal((await s.fetch(ann,f.id)).status,404)
 assert.equal((await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'x',files:[f.id]})).status,400)
 const m=(await w.owner.call('POST',`/channels/${secret}/messages`,{files:[f.id],nonce:'n'})).body.message
 assert.equal(m.files[0].id,f.id)
 assert.equal((await w.owner.call('POST',`/channels/${secret}/messages`,{files:[f.id],nonce:'n'})).body.message.id,m.id,'a retry returns the same message')
 assert.equal((await w.owner.call('POST',`/channels/${secret}/messages`,{files:[f.id]})).status,400)
 assert.equal((await s.fetch(ann,f.id)).status,404);assert.equal((await fetch(s.base+'/api/files/'+f.id)).status,401)
 const r=await s.fetch(w.owner,f.id);assert.equal(r.headers.get('content-type'),'image/png');assert.match(r.headers.get('content-security-policy'),/sandbox/);assert.ok(Buffer.from(await r.arrayBuffer()).equals(PNG))
 await w.owner.call('DELETE','/messages/'+m.id);await settle();assert.deepEqual(s.disk(),[])
})
run('pages and scripts can never open inside the app',async s=>{
 const w=await s.world(),f=(await s.put(w.owner,`/channels/${w.general}/files`,'<script>alert(1)</script>',{'content-type':'text/html','x-file-name':'evil.html'})).body.file
 const r=await s.fetch(w.owner,f.id);assert.equal(r.headers.get('content-type'),'application/octet-stream');assert.match(r.headers.get('content-disposition'),/^attachment/);assert.equal(r.headers.get('x-content-type-options'),'nosniff')
})
run('parts of a file can be requested for seeking',async s=>{
 const w=await s.world(),f=(await s.put(w.owner,`/channels/${w.general}/files`,'0123456789')).body.file
 for(const [range,want,where] of [['bytes=2-4','234','bytes 2-4/10'],['bytes=7-','789','bytes 7-9/10'],['bytes=-3','789','bytes 7-9/10']]){const r=await s.fetch(w.owner,f.id,{range});assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),where);assert.equal(await r.text(),want)}
 assert.equal((await s.fetch(w.owner,f.id,{range:'bytes=50-'})).status,416)
})
run('attachments keep the order they were picked in',async s=>{
 const w=await s.world(),ids=[];for(const n of 'abc')ids.push((await s.put(w.owner,`/channels/${w.general}/files`,n)).body.file.id)
 const files=[ids[2],ids[0],ids[1]];assert.deepEqual((await w.owner.call('POST',`/channels/${w.general}/messages`,{files})).body.message.files.map(f=>f.id),files)
})
run('size and space limits hold and leave nothing behind',async s=>{
 const w=await s.world(),go=n=>s.put(w.owner,`/channels/${w.general}/files`,'x'.repeat(n))
 assert.equal((await go(101)).status,413);assert.equal((await go(100)).status,201);assert.equal((await go(60)).status,413);await settle();assert.equal(s.disk().length,1)
},{maxFile:100,quota:150})
run('avatars must be pictures and replace the old one',async s=>{
 const w=await s.world(),ann=await s.user('ann',w.code)
 assert.equal((await s.put(ann,'/me/avatar','nope',{},'PUT')).status,400)
 const one=(await s.put(ann,'/me/avatar',PNG,{},'PUT')).body.user.avatar,two=(await s.put(ann,'/me/avatar',PNG,{},'PUT')).body.user.avatar
 await settle();assert.notEqual(one,two);assert.deepEqual(s.disk(),[two]);assert.equal((await s.fetch(w.owner,two)).status,200)
 assert.equal((await s.put(ann,`/servers/${w.server}/icon`,PNG,{},'PUT')).status,403);assert.equal((await s.put(w.owner,`/servers/${w.server}/icon`,PNG,{},'PUT')).status,200)
 await w.owner.call('DELETE','/servers/'+w.server);await settle();assert.deepEqual(s.disk(),[two])
})
run('search finds words, people and files only where someone can look',async s=>{
 const w=await s.world(),ann=await s.user('ann',w.code),secret=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'s',kind:'text',private:true})).body.id
 const say=(c,content)=>s.app.ctx.post(w.owner.id,c,{content}),find=async(u,q)=>(await u.call('GET',`/servers/${w.server}/search?q=${encodeURIComponent(q)}`)).body.messages?.map(m=>m.content)
 const m=say(w.general,'Café popcorn tonight');say(secret,'popcorn secret');s.app.ctx.post(ann.id,w.general,{content:'popcorn too'})
 assert.deepEqual(await find(ann,'popc'),['popcorn too','Café popcorn tonight']);assert.equal((await find(w.owner,'popcorn')).length,3)
 assert.deepEqual(await find(ann,'cafe'),['Café popcorn tonight']);assert.deepEqual(await find(ann,'popcorn from:ann'),['popcorn too'])
 for(const q of ['popcorn" OR "secret','secret*','NEAR(popcorn secret)'])assert.ok(!(await find(ann,q))?.some(c=>/popcorn secret/.test(c)))
 assert.equal((await ann.call('GET',`/servers/${w.server}/search?q=%22%22`)).status,400);assert.equal((await ann.call('GET',`/channels/${secret}/search?q=popcorn`)).status,404)
 await w.owner.call('PATCH','/messages/'+m.id,{content:'nachos'});assert.deepEqual(await find(ann,'cafe'),[]);assert.deepEqual(await find(ann,'nachos'),['nachos'])
 await w.owner.call('DELETE','/channels/'+w.general);assert.equal(s.app.db.get("select count(*) n from messages_fts where messages_fts match 'nachos'").n,0,'deleting a channel clears its search entries')
})
test('an interrupted upload continues, and only for its owner',async()=>{
 const s=await start({maxFile:1000000,quota:1500000})
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),begin=(u,size,extra)=>u.call('POST',`/channels/${w.general}/uploads`,{size,name:'big.bin',...extra}),put=(u,id,from,body)=>fetch(`${s.base}/api/uploads/${id}?from=${from}`,{method:'PUT',headers:{origin:s.base,cookie:u.cookie()},body}).then(async r=>({status:r.status,body:await r.json()}))
  for(const [size,status] of [[0,400],[-1,400],[1.5,400],['9',400],[1000001,413]])assert.equal((await begin(ann,size)).status,status,String(size))
  const whole=Buffer.from(Array.from({length:300000},(_,i)=>i*7%251)),{id}=(await begin(ann,whole.length)).body
  assert.equal((await put(w.owner,id,0,whole)).status,404);assert.equal((await w.owner.call('GET','/uploads/'+id)).status,404);assert.equal((await w.owner.call('DELETE','/uploads/'+id)).status,404)
  assert.equal((await put(ann,id,5,whole.subarray(5))).status,409);assert.equal((await put(ann,id,0,Buffer.alloc(300001))).status,400)
  assert.deepEqual((await put(ann,id,0,whole.subarray(0,100000))).body,{have:100000});assert.equal((await ann.call('GET','/uploads/'+id)).body.have,100000);assert.equal((await put(ann,id,0,whole.subarray(0,100000))).status,409)
  const {file}=(await put(ann,id,100000,whole.subarray(100000))).body;assert.equal(file.size,300000);assert.deepEqual((await ann.call('GET','/uploads/'+id)).body.file,file)
  assert.ok(Buffer.from(await (await fetch(`${s.base}/api/files/${file.id}`,{headers:{cookie:ann.cookie()}})).arrayBuffer()).equals(whole))
  // Space is set aside when an upload starts, and handed back when it is cancelled.
  const two=(await begin(ann,1000000)).body.id;assert.equal((await begin(ann,300000)).status,413);await ann.call('DELETE','/uploads/'+two);assert.equal((await begin(ann,300000)).status,201)
  // Losing access during an upload means the file is not kept.
  const late=(await begin(ann,10)).body.id;await w.owner.call('DELETE',`/servers/${w.server}/members/${ann.id}`);assert.ok([403,404].includes((await put(ann,late,0,Buffer.alloc(10))).status));assert.equal(s.app.db.get('select count(*) n from files').n,1);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
