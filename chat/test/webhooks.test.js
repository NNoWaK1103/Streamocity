import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {start} from './helpers.js'
import {github} from '../server/webhooks.js'
import {P} from '../server/perms.js'
import {open} from '../server/db.js'
const repository={full_name:'me/app'},sender={login:'nick'}
test('GitHub events become short messages',()=>{
 const commits=Array.from({length:7},(_,i)=>({message:`Fix ${i}\n\nlong body`}))
 const push=github('push',{ref:'refs/heads/main',commits,compare:'https://github.com/me/app/compare/a...b',repository,sender});assert.match(push,/^\*\*nick\*\* pushed 7 commits to main in me\/app\n> Fix 0\n/);assert.match(push,/and 2 more\nhttps:/);assert.ok(!push.includes('long body'))
 assert.match(github('pull_request',{action:'closed',pull_request:{number:3,title:'Add\nthings',merged:true,html_url:'javascript:alert(1)'},repository,sender}),/^\*\*nick\*\* merged pull request #3 in me\/app: Add things$/)
 assert.equal(github('workflow_run',{action:'completed',workflow_run:{conclusion:'success'},repository,sender}),undefined);assert.equal(github('star',{repository,sender}),undefined);assert.equal(github('push',{commits:'x',repository}),undefined)
})
test('webhooks post without a page, and only with the right address',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),at=`/channels/${w.general}/webhooks`,send=(path,body,headers={})=>fetch(s.base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body)}).then(r=>r.status)
  assert.equal((await ann.call('POST',at,{name:'x'})).status,403);assert.equal((await ann.call('GET',at)).status,403);assert.equal((await w.owner.call('POST',`/channels/${w.lounge}/webhooks`,{name:'x'})).status,400)
  const {id,path}=(await w.owner.call('POST',at,{name:'Builds'})).body,live=await ann.socket();await live.next('ready')
  assert.equal(await send(path,{content:'Done @everyone @ann'}),204);const e=await live.next('message');assert.equal(e.user.display,'Builds');assert.equal(e.user.bot,1);assert.deepEqual(e.mentions,[ann.id])
  assert.equal(await send(path,{text:'Slack style'}),204);for(const bad of [{},{content:''},{content:5},{content:'x'.repeat(4001)},'nope'])assert.equal(await send(path,bad),400)
  assert.equal(await send(path.slice(0,-1)+(path.endsWith('A')?'B':'A'),{content:'x'}),404);assert.equal(await send(path+'/github',{commits:[{message:'Hi'}],ref:'refs/heads/main',repository,sender},{'x-github-event':'push'}),204);assert.equal(await send(path+'/github',{},{'x-github-event':'star'}),204)
  // Opening this one door must not open others, and a webhook is not an account.
  assert.equal(await send('/api/servers',{name:'x'},{cookie:w.owner.cookie()}),403);assert.equal(await send('/api/hooks/../servers',{name:'x'},{cookie:w.owner.cookie()}),403);assert.equal(await send('/api/hooks/servers',{name:'x'},{cookie:w.owner.cookie()}),404)
  const u=s.app.db.get('select username from users where id=?',id).username;assert.equal((await s.client().call('POST','/login',{username:u,password:'webhook'})).status,401);assert.equal((await s.client().call('POST','/register',{username:'hook:abc',password:'correct horse x',invite:w.code})).status,400)
  assert.ok(!JSON.stringify((await w.owner.call('GET',at)).body).includes(path.split('/').at(-1)));assert.equal((await ann.call('DELETE','/webhooks/'+id)).status,403)
  // Other channels stay out of reach for someone who cannot see this one, whatever they may do server-wide.
  const role=(await w.owner.call('POST',`/servers/${w.server}/roles`,{name:'mods'})).body.id,everyone=s.app.db.get('select id from roles where everyone=1').id;await w.owner.call('PATCH','/roles/'+role,{perms:P.MANAGE_CHANNELS});await w.owner.call('PUT',`/servers/${w.server}/members/${ann.id}/roles/${role}`,{});assert.equal((await ann.call('GET',at)).status,200);await w.owner.call('PUT',`/channels/${w.general}/overrides/${everyone}`,{allow:0,deny:P.VIEW});assert.equal((await ann.call('GET',at)).status,404)
  let status;for(let i=0;i<35;i++)status=await send(path,{content:'n'+i});assert.equal(status,429);await w.owner.call('DELETE','/webhooks/'+id);assert.equal(await send(path,{content:'late'}),404);assert.ok((await w.owner.call('GET',`/channels/${w.general}/messages`)).body.messages.length>5,'old messages stay');assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('updating removes webhooks left behind by people who are gone',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'hooks-')),path=join(dir,'chat.db'),s=await start({database:path})
 let kept
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),role=(await w.owner.call('POST',`/servers/${w.server}/roles`,{name:'mods'})).body.id
  await w.owner.call('PATCH','/roles/'+role,{perms:P.MANAGE_CHANNELS});await w.owner.call('PUT',`/servers/${w.server}/members/${ann.id}/roles/${role}`,{})
  const make=async u=>(await u.call('POST',`/channels/${w.general}/webhooks`,{name:'Builds'})).body.id
  kept=await make(w.owner);await make(ann)
  // How an older version left things: the person is gone and the webhook is not.
  s.app.db.run('delete from members where user_id=?',ann.id);for(const c of ['invites drop column channel_id','users drop column dms','users drop column requests'])s.app.db.run('alter table '+c);s.app.db.run('pragma user_version=15')
 }finally{await s.stop()}
 const db=open(path)
 try{assert.deepEqual(db.all('select user_id id from webhooks').map(r=>r.id),[kept]);assert.equal(db.get('select channel_id c from invites').c,null)}finally{db.close();rmSync(dir,{recursive:true,force:true})}
})
test('creating a webhook in the interface',{timeout:30000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),c=await browser.newContext({viewport:{width:1000,height:760},colorScheme:'dark'}),[name,value]=w.owner.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base)
  // The list arrives late. What was typed in the meantime must stay.
  await p.route('**/webhooks',async r=>{if(r.request().method()==='GET')await new Promise(ok=>setTimeout(ok,400));await r.continue()});const listed=p.waitForResponse(r=>r.url().endsWith('/webhooks'))
  await p.getByRole('button',{name:'Settings for general'}).click();await p.getByRole('tab',{name:'Webhooks'}).click();await p.getByLabel('Name shown').fill('Builds');await listed;await p.waitForTimeout(100);assert.equal(await p.getByLabel('Name shown').inputValue(),'Builds');await p.getByRole('button',{name:'Create webhook'}).click();const url=await p.locator('.made .key').innerText();if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/webhook.png'})
  assert.equal((await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:'{"content":"It **works**"}'})).status,204);await p.getByRole('button',{name:'Close',exact:true}).click();await p.locator('.message',{hasText:'It works'}).getByText('Bot',{exact:true}).waitFor();assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
