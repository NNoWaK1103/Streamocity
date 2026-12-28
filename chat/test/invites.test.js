import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
import {P} from '../server/perms.js'
const shots=process.env.SHOTS
const run=(name,fn)=>test(name,async()=>{const s=await start();try{await fn(s,await s.world());assert.deepEqual(s.errors,[])}finally{await s.stop()}})
const make=(who,w,body)=>who.call('POST',`/servers/${w.server}/invites`,body),channel=async(w,body)=>(await w.owner.call('POST',`/servers/${w.server}/channels`,{kind:'text',...body})).body.id
run('a channel link leads to its channel',async(s,w)=>{
 const id=await channel(w,{name:'films'}),{code}=(await make(w.owner,w,{channel:id,uses:1})).body
 assert.deepEqual((await s.client().call('GET','/invites/'+code)).body.channel,{name:'films',kind:'text'})
 const r=await s.client().call('POST','/register',{username:'ann',password:'correct horse ann',invite:code});assert.equal(r.status,201);assert.equal(r.body.channel,id);assert.equal(r.body.server,w.server)
 const open=(await make(w.owner,w,{channel:w.lounge})).body.code,bob=await s.user('bob',w.code);assert.deepEqual((await bob.call('POST','/invites/'+open,{})).body,{server:w.server,channel:w.lounge})
 assert.equal((await w.owner.call('GET',`/servers/${w.server}/invites`)).body.invites.find(i=>i.code===open).channel,w.lounge)
 // Without its channel the link still leads to the server.
 await w.owner.call('DELETE','/channels/'+w.lounge);assert.deepEqual((await bob.call('POST','/invites/'+open,{})).body,{server:w.server});assert.equal((await s.client().call('GET','/invites/'+open)).body.channel,undefined)
})
run('a channel link never reveals or opens a private channel',async(s,w)=>{
 const ann=await s.user('ann',w.code),hidden=await channel(w,{name:'secret',private:true}),later=await channel(w,{name:'later'})
 assert.equal((await make(ann,w,{channel:hidden})).status,404);assert.equal((await make(w.owner,w,{channel:hidden})).status,400)
 for(const bad of ['x',0,999,null])assert.ok((await make(w.owner,w,{channel:bad})).status>=400,String(bad))
 const other=(await w.owner.call('POST','/servers',{name:'Other'})).body.id;assert.equal((await w.owner.call('POST',`/servers/${other}/invites`,{channel:w.general})).status,404)
 const {code}=(await make(ann,w,{channel:later})).body,all=s.app.db.get('select id from roles where server_id=? and everyone=1',w.server).id
 assert.equal((await w.owner.call('PUT',`/channels/${later}/overrides/${all}`,{allow:0,deny:P.VIEW})).status,200)
 assert.ok(!JSON.stringify((await s.client().call('GET','/invites/'+code)).body).includes('later'))
 const bob=await s.user('bob',w.code);assert.deepEqual((await bob.call('POST','/invites/'+code,{})).body,{server:w.server})
})
test('people arrive in the channel they were invited to',{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),films=await channel(w,{name:'films'})
  const page=async(u,size={width:1280,height:800})=>{const c=await browser.newContext({viewport:size,colorScheme:'dark'});if(u){const [name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])}const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>problems.push(e.message));return p}
  const at=p=>p.getByRole('heading',{name:'films',exact:true}).first().waitFor(),a=await page(w.owner);await a.goto(s.base)
  await a.getByRole('button',{name:'films',exact:true}).hover();await a.getByRole('button',{name:'Invite to films'}).click();await a.getByRole('heading',{name:'Invite people to #films'}).waitFor();if(shots)await a.screenshot({path:shots+'/invite.png'})
  // One use only: it must not be spent twice by the same newcomer.
  await a.getByLabel('Maximum uses').selectOption('1');await a.getByRole('button',{name:'Create link'}).click();const link=await a.getByLabel('Send this link').inputValue()
  const b=await page();await b.goto(link);await b.getByText('owner invited you to #films').waitFor();if(shots)await b.screenshot({path:shots+'/join.png'});await b.getByLabel('Username').fill('kit');await b.getByLabel('Password').fill('another password');await b.getByRole('button',{name:'Create account'}).click();await at(b);assert.equal(new URL(b.url()).hash,'#/c/'+films);assert.equal(await b.getByText('invalid').count(),0)
  // Somebody who has an account, signed in or not, and a phone.
  const {code}=(await make(w.owner,w,{channel:films})).body,visitor=await s.user('ann',w.code),c=await page(visitor);await c.goto(s.base+'/invite/'+code);await at(c)
  const d=await page(null,{width:390,height:800});await d.goto(s.base+'/invite/'+code);await d.getByRole('button',{name:'I already have an account'}).click();await d.getByLabel('Username').fill('ann');await d.getByLabel('Password').fill('correct horse ann');await d.getByRole('button',{name:'Sign in'}).click();await at(d);if(shots)await d.screenshot({path:shots+'/phone.png'})
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
