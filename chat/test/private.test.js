import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright'
import * as pgp from 'openpgp'
import {scrambled,start} from './helpers.js'
// Whoever runs the server is the attacker in these tests: they read and change its database and files directly.
Object.assign(pgp.config,{v6Keys:true,aeadProtect:true,preferredAEADAlgorithm:pgp.enums.aead.gcm})
const b64=b=>Buffer.from(b).toString('base64url'),raw=s=>new Uint8Array(Buffer.from(s,'base64url'))
async function stage(fn,names=['ann','bob']){
 const dir=mkdtempSync(join(tmpdir(),'private-')),s=await start({publicDir:'chat/public',database:join(dir,'chat.db'),filesDir:join(dir,'files')}),browser=await chromium.launch(),problems=[],{db}=s.app
 try{
  const w=await s.world(),people={}
  const device=async u=>{const c=await browser.newContext(),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>problems.push(e.stack));await p.goto(s.base);return p}
  // A device of its own has a session of its own.
  const login=async name=>{const c=s.client();assert.equal((await c.call('POST','/login',{username:name,password:'correct horse '+name})).status,200);return device(c)}
  for(const n of names){const u=people[n]=await s.user(n,w.code);u.page=await device(u)}
  for(const n of names)await until(()=>db.get('select 1 from keys where user_id=?',people[n].id))
  const chat=async(from,...to)=>(await from.call('POST','/dms',{users:to.map(u=>u.id)})).body.id
  const show=async(p,id)=>{await p.goto('about:blank');await p.goto(s.base+'/#/c/'+id);await p.getByRole('log').waitFor()}
  const say=async(p,text)=>{await p.getByLabel('Message',{exact:true}).fill(text);await p.keyboard.press('Enter')},sees=(p,text)=>p.getByRole('log').getByText(text).first().waitFor()
  // Everything the server has on disk, including what it deleted but did not overwrite.
  const disk=()=>{const out=[];const walk=d=>{for(const f of readdirSync(d)){const at=join(d,f);statSync(at).isDirectory()?walk(at):out.push(readFileSync(at))}};walk(dir);return Buffer.concat(out)}
  await fn({s,db,dir,w,...people,login,chat,show,say,sees,disk});assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop();rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100})}
}
async function until(fn,ms=8000){for(const end=Date.now()+ms;Date.now()<end;){const v=await fn();if(v)return v;await new Promise(r=>setTimeout(r,40))}throw Error('Nothing happened: '+fn)}
const stored=p=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage))),dialog=p=>p.getByRole('dialog')
const evil=async()=>{const {privateKey}=await pgp.generateKey({type:'curve25519',userIDs:[{name:'x'}],format:'object',date:new Date(Date.UTC(2026,0,1))});return privateKey}

test('nothing people write or attach in private reaches the server readable',{timeout:90000},()=>stage(async({db,ann,bob,chat,show,say,sees,disk,w})=>{
 const dm=await chat(ann,bob),a=ann.page,b=bob.page;await show(a,dm);await show(b,dm)
 await say(a,'zebrafirst line');await sees(b,'zebrafirst line')
 // Edit, reply, poll, picture-free file, forward.
 await a.getByText('zebrafirst line').hover();await a.getByRole('button',{name:'Edit',exact:true}).click();await a.getByLabel('Edit message').fill('zebrasecond line');await a.keyboard.press('Enter');await sees(b,'zebrasecond line')
 await b.getByText('zebrasecond line').hover();await b.getByRole('button',{name:'Reply',exact:true}).click();await say(b,'zebrareply');await sees(a,'zebrareply');await a.locator('.quote',{hasText:'zebrasecond line'}).waitFor()
 await a.getByRole('button',{name:'Poll or voice message'}).click();await a.getByRole('button',{name:'Create a poll'}).click();await a.getByLabel('Question').fill('zebraquestion');await a.getByLabel('Options, one on each line').fill('zebrayes\nzebrano');await a.getByRole('button',{name:'Post poll'}).click()
 await b.getByRole('button',{name:/zebrano/}).click();await a.getByRole('button',{name:/zebrano 1 · 100%/}).waitFor()
 await a.locator('input[type=file][multiple]').setInputFiles({name:'zebraplans.txt',mimeType:'text/plain',buffer:Buffer.from('zebracontents '.repeat(500))});await a.locator('.tray').getByText('7 KB').waitFor();await say(a,'zebracaption')
 const link=b.getByRole('link',{name:'zebraplans.txt'});await link.waitFor();const [got]=await Promise.all([b.waitForEvent('download'),link.click()]);assert.equal(got.suggestedFilename(),'zebraplans.txt');assert.equal(readFileSync(await got.path(),'utf8'),'zebracontents '.repeat(500))
 // Searching happens on the device. The words are not sent.
 const asked=[];b.on('request',r=>asked.push(r.url()+(r.postData()??'')));await b.getByRole('button',{name:'Search'}).click();await b.getByLabel('Search messages').fill('ZEBRAsec');await dialog(b).getByRole('button',{name:'Search',exact:true}).click();await dialog(b).locator('.results').getByText('zebrasecond line').waitFor();assert.equal(await dialog(b).locator('.results li').count(),1);assert.ok(!asked.some(u=>/zebra/i.test(decodeURIComponent(u))));await b.keyboard.press('Escape')
 // Everything is still there after a reload, and nothing of it is on the server.
 await b.reload();for(const t of ['zebrasecond line','zebrareply','zebraquestion','zebracaption'])await sees(b,t)
 db.run('pragma wal_checkpoint');const all=disk();assert.ok(all.includes('general'),'the check can see ordinary data');assert.ok(!/zebra/i.test(all.toString('latin1')))
 // Lists of saved messages and mentions open them here as well, and the Android check only says that something is there.
 const row=b.locator('li.message',{hasText:'zebrareply'});await row.hover();await row.getByRole('button',{name:'More',exact:true}).click();await row.getByRole('button',{name:'Save message'}).click();await b.getByRole('button',{name:'Saved messages'}).click();await dialog(b).getByText('zebrareply').waitFor();await b.keyboard.press('Escape')
 await b.getByRole('button',{name:/^Mentions|mentions/i}).first().click();await dialog(b).getByText('zebracaption').waitFor();await b.keyboard.press('Escape')
 db.run('delete from reads where user_id=? and channel_id=?',bob.id,dm);const waiting=(await bob.call('GET','/waiting?after=1')).body.items.find(i=>i.channel===dm);assert.match(waiting.body,/^New message \(and \d+ more\)$/)
 // The private key and the recovery key are only on the device.
 const k=JSON.parse((await stored(a))['chat.key.'+ann.id]);for(const secret of [k.private,k.recovery,k.recovery.replaceAll('-','')])assert.ok(!all.includes(secret))
 // An independent program confirms the format: signed, and sealed with modern encryption.
 const m=db.get('select content from messages where channel_id=? order by id limit 1',dm),packets=(await pgp.readMessage({binaryMessage:raw(m.content)})).packets;assert.deepEqual(Array.from(packets,p=>p.constructor.tag),[1,1,18]);assert.equal(packets[2].version,2)
 const own=await pgp.readPrivateKey({binaryKey:raw(k.private)}),d=await pgp.decrypt({message:await pgp.readMessage({binaryMessage:raw(m.content)}),decryptionKeys:own,verificationKeys:own.toPublic(),expectSigned:true});assert.equal(JSON.parse(d.data).text,'zebrasecond line');assert.equal(Buffer.byteLength(d.data)%256,0)
 await assert.rejects((async()=>pgp.decrypt({message:await pgp.readMessage({binaryMessage:raw(m.content)}),decryptionKeys:await evil()}))())
 // Channels are not touched by any of this.
 assert.equal((await ann.call('POST',`/channels/${w.general}/messages`,{content:'open words'})).body.message.content,'open words')
}))

test('a server that swaps keys, forges, moves, repeats or changes messages is caught',{timeout:90000},()=>stage(async({s,db,dir,w,ann,bob,chat,show,say,sees})=>{
 const dm=await chat(ann,bob),a=ann.page,b=bob.page,add=(content,sealed=1,author=bob.id)=>{const id=db.id();db.run('insert into messages(id,channel_id,author_id,content,sealed) values(?,?,?,?,?)',id,dm,author,content,sealed);db.run('update channels set last_message=? where id=?',id,dm);return id}
 await show(a,dm);await show(b,dm);await say(b,'pay me 10');await sees(a,'pay me 10');await say(a,'fine');await sees(b,'fine')
 const real=db.get('select * from messages where author_id=? order by id',bob.id),mine=db.get('select * from messages where author_id=? order by id',ann.id),row=id=>a.locator('#m'+id)
 const forger=await evil(),open=await pgp.readKey({binaryKey:raw(JSON.parse((await stored(a))['chat.key.'+ann.id]).public)})
 const write=async(d,signingKeys=forger)=>b64(await pgp.encrypt({message:await pgp.createMessage({binary:Buffer.from(JSON.stringify({v:1,to:dm,from:bob.id,time:Date.now(),id:'n'+Math.random(),...d}))}),encryptionKeys:open,...(signingKeys?{signingKeys}:{}),format:'binary'}))
 const flipped=raw(real.content);flipped[flipped.length-40]^=1
 const ids={plain:add('pay me 500',0),forged:add(await write({text:'pay me 600'})),unsigned:add(await write({text:'pay me 700'},null)),copy:add(real.content),credited:add(mine.content),flipped:add(b64(flipped))}
 await a.reload();await sees(a,'pay me 10')
 await row(ids.plain).getByText('Not encrypted').waitFor()
 await row(ids.forged).getByText('may be forged').waitFor();await row(ids.unsigned).getByText('may be forged').waitFor();await row(ids.copy).getByText('is a copy').waitFor();await row(ids.credited).getByText('not shown').waitFor();await row(ids.flipped).getByText('cannot be opened').waitFor()
 for(const t of ['pay me 600','pay me 700'])assert.equal(await a.getByText(t).count(),0);assert.equal(await a.getByText('pay me 10',{exact:true}).count(),1);assert.equal(await a.getByText('Not encrypted').count(),1)
 // A true message in another conversation, or as an answer to something else.
 db.run('delete from messages where id in(select value from json_each(?))',JSON.stringify(Object.values(ids)));const cat=await s.user('cat',w.code);s.app.db.run("insert into relations values(?,?,'friend'),(?,?,'friend')",ann.id,cat.id,cat.id,ann.id)
 const other=await chat(ann,cat);db.run('update messages set reply_to=? where id=?',mine.id,real.id);await a.reload();await row(real.id).getByText('changed or moved').waitFor();db.run('update messages set reply_to=null,channel_id=? where id=?',other,real.id);await show(a,other);await row(real.id).getByText('changed or moved').waitFor();db.run('update messages set channel_id=? where id=?',dm,real.id)
 // The server puts its own key in place of Bob's, to read what Ann writes next.
 await show(a,dm);await sees(a,'pay me 10');const before=db.get('select count(*) n from messages').n
 db.run('update keys set current=0 where user_id=?',bob.id);db.run('insert into keys values(?,?,?,?,1,?)',bob.id,forger.getFingerprint(),b64(forger.toPublic().write()),'x',Date.now())
 s.app.ctx.gateway.resync([ann.id]);await a.getByText("bob's encryption key changed").waitFor();assert.equal(await a.getByLabel('Message',{exact:true}).count(),0)
 const signed=add(await write({text:'it is really me'}));await a.reload();await row(signed).getByText('may be forged').waitFor();await a.getByText("bob's encryption key changed").waitFor();assert.equal(db.get('select count(*) n from messages').n,before+1)
 // A key that does not match its own name is refused too.
 db.run('update keys set public=? where user_id=? and current=1',db.get('select public from keys where user_id=?',ann.id).public,bob.id);await a.getByRole('button',{name:'Accept the new key'}).click();await a.getByText('could not be loaded').waitFor();await a.getByText("bob's encryption key changed").waitFor()
 // Honest again: Ann can write.
 db.run('delete from keys where user_id=? and vault=?',bob.id,'x');db.run('update keys set current=1 where user_id=?',bob.id);s.app.ctx.gateway.resync([ann.id]);await say(a,'all good');await sees(b,'all good')
 // A third person slipped into the conversation, or put in Bob's place.
 for(const change of [()=>db.run('insert into recipients values(?,?)',dm,cat.id),()=>db.run('delete from recipients where channel_id=? and user_id=?',dm,bob.id)]){change();s.app.ctx.perms.clear();s.app.ctx.gateway.resync([ann.id]);await a.getByText('The people in this private conversation changed').waitFor();await a.waitForTimeout(100);assert.equal(await a.getByLabel('Message',{exact:true}).count(),0)}
 db.run('delete from recipients where channel_id=? and user_id=?',dm,cat.id);db.run('insert into recipients values(?,?)',dm,bob.id);s.app.ctx.perms.clear();s.app.ctx.gateway.resync([ann.id,bob.id])
 // A changed file does not open.
 await b.locator('input[type=file][multiple]').setInputFiles({name:'photo.txt',mimeType:'text/plain',buffer:Buffer.from('x'.repeat(4000))});await b.locator('.tray').getByText('4 KB').waitFor()
 const f=db.get("select id from files where user_id=?",bob.id).id,at=join(dir,'files',f),bytes=readFileSync(at);bytes[100]^=1;writeFileSync(at,bytes);await say(b,'look');await a.getByText('The file was changed and cannot be opened').waitFor()
}))

test('both people see the same safety code, and a key in the middle changes it',{timeout:60000},()=>stage(async({s,db,ann,bob,chat,show,say,sees,login})=>{
 const dm=await chat(ann,bob),code=async(p,n)=>{await p.getByRole('button',{name:'Encryption',exact:true}).click();const t=await p.getByLabel('Safety code with '+n).textContent();return t.replace(/\s/g,'')}
 // Before they ever wrote, the server gives Ann a false key for Bob. First contact cannot notice that. The code can.
 const forger=await evil(),honest=db.get('select fingerprint from keys where user_id=?',bob.id).fingerprint;db.run('update keys set current=0 where user_id=?',bob.id);db.run('insert into keys values(?,?,?,?,1,?)',bob.id,forger.getFingerprint(),b64(forger.toPublic().write()),'x',Date.now())
 await show(ann.page,dm);await say(ann.page,'hello');await sees(ann.page,'hello')
 db.run('delete from keys where vault=?','x');db.run('update keys set current=1 where user_id=? and fingerprint=?',bob.id,honest)
 await show(bob.page,dm);await say(bob.page,'hey you');await sees(bob.page,'hey you');const a=await code(ann.page,'bob'),b=await code(bob.page,'ann');assert.match(a,/^\d{60}$/);assert.notEqual(a,b)
 await ann.page.keyboard.press('Escape');await ann.page.reload();await ann.page.getByRole('button',{name:'Accept the new key'}).click();await ann.page.getByLabel('Message',{exact:true}).waitFor();assert.equal(await code(ann.page,'bob'),b)
 await ann.page.getByRole('button',{name:'The digits match'}).click();await dialog(ann.page).getByText('Checked').waitFor()
}))

test('a new device needs the recovery key, and starting over warns friends',{timeout:90000},()=>stage(async({db,ann,bob,chat,show,say,sees,login})=>{
 const dm=await chat(ann,bob),a=ann.page,b=bob.page;await show(a,dm);await show(b,dm);await say(b,'our old story');await sees(a,'our old story')
 await a.getByRole('button',{name:'Show it'}).click();const code=(await dialog(a).locator('pre').textContent()).trim();assert.match(code,/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/);await a.getByLabel('I saved it somewhere safe').check();await a.getByRole('button',{name:'Done'}).click();await a.getByText('Save your recovery key').waitFor({state:'detached'})
 // Someone with Ann's session, even with her password, still cannot read anything.
 const other=await login('ann');await show(other,dm);await other.getByText('This device needs your recovery key').waitFor();await other.getByText('Locked. Enter your recovery key').waitFor();assert.equal(await other.getByText('our old story').count(),0);assert.equal(await other.getByLabel('Message',{exact:true}).count(),0)
 const enter=async(p,text)=>{await p.getByLabel('Recovery key').fill(text);await dialog(p).getByRole('button',{name:'Open',exact:true}).click()}
 await other.getByRole('button',{name:'Enter recovery key'}).click();await enter(other,'nonsense');await dialog(other).getByText('32 letters and numbers').waitFor();await enter(other,code.slice(0,-1)+(code.endsWith('A')?'B':'A'));await dialog(other).getByText('does not fit this account').waitFor()
 await enter(other,code.toLowerCase().replaceAll('-',' ').replaceAll('0','o').replaceAll('1','l'));await sees(other,'our old story');await say(other,'from my new phone');await sees(b,'from my new phone')
 // Signing out leaves nothing behind.
 await other.getByRole('button',{name:'Settings',exact:true}).click();await other.getByRole('tab',{name:'Account'}).click();await other.getByRole('button',{name:'Sign out',exact:true}).click();await other.getByRole('heading',{name:'Welcome back'}).waitFor();assert.deepEqual(Object.keys(await stored(other)).filter(k=>/key|people|rooms/.test(k)),[])
 // Bob lost everything. His password alone brings him back in, but not his old messages.
 assert.equal((await bob.call('PUT','/me/key',{...(({fingerprint,public:p,vault})=>({fingerprint,public:p,vault}))(db.get('select * from keys where user_id=?',ann.id))})).status,409);assert.equal((await bob.call('PUT','/me/key',{fingerprint:'a'.repeat(64),public:'a'.repeat(100),vault:'a'.repeat(100),replace:true,password:'wrong password'})).status,403)
 const fresh=await login('bob');await show(fresh,dm);await fresh.getByRole('button',{name:'Enter recovery key'}).click();await fresh.getByRole('button',{name:'I do not have it'}).click();await fresh.getByLabel('Your password').fill('correct horse bob');await fresh.getByRole('button',{name:'Make a new key'}).click()
 await fresh.getByLabel('I saved it somewhere safe').check();await fresh.getByRole('button',{name:'Done'}).click();await fresh.getByText('locked for a different key').first().waitFor();assert.equal(await fresh.getByText('our old story').count(),0)
 await b.getByText('Your encryption key was replaced').waitFor();await a.getByText("bob's encryption key changed").waitFor();assert.equal(await a.getByLabel('Message',{exact:true}).count(),0)
 await say(fresh,'it is me again');await a.getByText('may be forged').waitFor();await a.getByRole('button',{name:'Accept the new key'}).click();await sees(a,'it is me again');await sees(a,'our old story');await say(a,'welcome back');await sees(fresh,'welcome back')
}))

test('groups announce new readers, who cannot read what came before',{timeout:90000},()=>stage(async({db,ann,bob,cat,dan,chat,show,say,sees,s,w})=>{
 for(const x of [bob,cat,dan])db.run("insert or replace into relations values(?,?,'friend'),(?,?,'friend')",ann.id,x.id,x.id,ann.id)
 const g=await chat(ann,bob,cat);await show(ann.page,g);await show(bob.page,g);await say(ann.page,'only us three');await sees(bob.page,'only us three')
 await ann.call('PUT',`/groups/${g}/${dan.id}`,{});await bob.page.getByText('dan joined this group').waitFor();assert.equal(await bob.page.getByLabel('Message',{exact:true}).count(),0)
 await show(dan.page,g);await dan.page.getByText('locked for a different key').waitFor();assert.equal(await dan.page.getByText('only us three').count(),0)
 await bob.page.getByRole('button',{name:'OK, continue'}).click();await say(bob.page,'hello dan');await sees(dan.page,'hello dan')
 // Leaving means what follows is not locked for them any more, and coming back is announced again.
 await dan.call('DELETE','/groups/'+g);await until(()=>!s.app.ctx.snapshot(bob.id).channels.find(c=>c.id===g).recipients.includes(dan.id));await bob.page.waitForTimeout(150);await say(bob.page,'dan is gone');await sees(ann.page,'dan is gone').catch(async()=>{await ann.page.reload();await sees(ann.page,'dan is gone')})
 const last=db.get('select content from messages where channel_id=? order by id desc limit 1',g).content;assert.equal((await pgp.readMessage({binaryMessage:raw(last)})).packets.filter(p=>p.constructor.tag===1).length,3)
 await ann.call('PUT',`/groups/${g}/${dan.id}`,{});await bob.page.getByText('dan joined this group').waitFor()
 // Someone who never opened the app has no key. Nothing goes out half encrypted.
 const eve=await s.user('eve',w.code);db.run("insert into relations values(?,?,'friend'),(?,?,'friend')",ann.id,eve.id,eve.id,ann.id);const dm=await chat(ann,eve);await show(ann.page,dm);await ann.page.getByText('eve has to open the updated app').waitFor();assert.equal(await ann.page.getByLabel('Message',{exact:true}).count(),0)
},['ann','bob','cat','dan']))

test('the server refuses readable private messages',async()=>{
 const s=await start(),{db}=s.app
 try{
  const w=await s.world(),a=await s.user('ann',w.code),b=await s.user('bob',w.code),dm=(await a.call('POST','/dms',{users:[b.id]})).body.id,at=`/channels/${dm}/messages`,send=body=>a.call('POST',at,body).then(r=>r.status)
  // An app from before the update, and things that only claim to be encrypted.
  for(const body of [{content:'plain'},{content:'plain',sealed:''},{sealed:'plain words'},{sealed:'a'.repeat(100)},{sealed:scrambled().slice(0,20)},{sealed:{}},{sealed:scrambled()+'!'},{sealed:'wQ'+'A'.repeat(40001)}])assert.equal(await send(body),400,JSON.stringify(body).slice(0,60))
  assert.equal(db.get('select count(*) n from messages').n,0)
  const m=(await a.call('POST',at,{sealed:scrambled(),content:'ignored words'})).body.message;assert.equal(m.content,'');assert.ok(m.sealed);assert.ok(!JSON.stringify(db.all('select * from messages')).includes('ignored'))
  assert.equal((await a.call('PATCH','/messages/'+m.id,{content:'plain'})).status,400);assert.equal((await a.call('PATCH','/messages/'+m.id,{sealed:scrambled()})).status,200)
  assert.equal((await a.call('POST',`/channels/${w.general}/messages`,{sealed:scrambled()})).status,400)
  const later=body=>b.call('POST',at,body).then(r=>r.status);assert.equal(await later({sealed:scrambled(),poll:{options:['Pizza','Pasta']}}),400);assert.equal(await later({sealed:scrambled(),poll:{options:['1','2']}}),201)
  // The server copies no text between the two worlds.
  const open=(await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'public'})).body.message;assert.equal(await later({forward:open.id}),400);assert.equal((await b.call('POST',`/channels/${w.general}/messages`,{forward:m.id})).status,400)
  const up=await fetch(s.base+`/api/channels/${dm}/files`,{method:'POST',headers:{origin:s.base,cookie:a.cookie(),'x-file-name':'secret-plan.png','x-width':'5','x-height':'5'},body:Buffer.from('\x89PNG\r\n\x1a\n and more','latin1')}).then(r=>r.json());assert.deepEqual([up.file.name,up.file.type,up.file.width],['file','application/octet-stream',null])
  // Scrambled text never enters the search index, and older readable messages stay searchable until edited.
  const old=db.id();db.run('insert into messages(id,channel_id,author_id,content) values(?,?,?,?)',old,dm,a.id,'ancient words');const hits=()=>db.all("select rowid from messages_fts where messages_fts match 'ancient'").length;assert.equal(hits(),1);await a.call('PATCH','/messages/'+old,{sealed:scrambled()});assert.equal(hits(),0);await a.call('DELETE','/messages/'+old);db.run("insert into messages_fts(messages_fts) values('integrity-check')")
  // Only the owner of a locked private key may fetch it.
  const key={fingerprint:'ab'.repeat(32),public:'A'.repeat(100),vault:'B'.repeat(100)};for(const bad of [{...key,fingerprint:'x'},{...key,vault:undefined},{...key,public:'<script>'.repeat(20)}])assert.equal((await a.call('PUT','/me/key',bad)).status,400)
  assert.equal((await a.call('PUT','/me/key',key)).status,200);assert.equal((await a.call('GET','/me/key')).body.vault,key.vault);assert.equal((await b.call('GET','/me/key')).status,404);const seen=(await b.call('GET',`/users/${a.id}/keys`)).body;assert.deepEqual(seen.keys,[{fingerprint:key.fingerprint,public:key.public,current:true}]);assert.equal(s.app.ctx.snapshot(b.id).keys[a.id],key.fingerprint);assert.ok(!JSON.stringify(s.app.ctx.snapshot(b.id)).includes(key.vault))
  assert.equal((await s.client().call('GET',`/users/${a.id}/keys`)).status,401);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
