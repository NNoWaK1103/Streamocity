import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
import {base32,totp} from '../server/account.js'
const shots=process.env.SHOTS,now=(key,off=0)=>totp(key,Math.floor(Date.now()/30000)+off)
const unbase=s=>{let bits='';for(const c of s)bits+='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5,'0');return Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)))}
test('codes match the published examples',()=>{
 const secret=Buffer.from('12345678901234567890');for(const [t,code] of [[59,'287082'],[1111111109,'081804'],[1234567890,'005924'],[2000000000,'279037']])assert.equal(totp(secret,Math.floor(t/30)),code)
 assert.equal(base32(Buffer.from('foobar')),'MZXW6YTBOI');assert.equal(base32(Buffer.from('fo')),'MZXQ')
})
test('two-step sign-in cannot be skipped, guessed or replayed',async()=>{
 const s=await start()
 try{
  const u=await s.user('owner'),password='correct horse owner',login=code=>s.client().call('POST','/login',{username:'owner',password,code})
  assert.equal((await u.call('POST','/me/totp',{password:'wrong'})).status,403);const {key}=(await u.call('POST','/me/totp',{password})).body,secret=unbase(key)
  assert.ok((await login()).body.user,'an unfinished setup changes nothing');assert.equal((await u.call('POST','/me/totp/confirm',{code:'000000'===now(secret)?'111111':'000000'})).status,400)
  const code=now(secret,-1),{codes}=(await u.call('POST','/me/totp/confirm',{code})).body;assert.equal(new Set(codes).size,8)
  const half=await login();assert.deepEqual(half.body,{code:true});assert.equal(half.headers['set-cookie'],undefined);assert.equal((await login(code)).status,401,'a used code is refused')
  const good=now(secret);assert.ok((await login(good)).body.user);assert.equal((await login(good)).status,401);assert.ok((await login(codes[0].toUpperCase())).body.user);assert.equal((await login(codes[0])).status,401)
  assert.equal((await s.client().call('POST','/login',{username:'owner',password:'nope nope nope',code:codes[1]})).status,401);for(const bad of [null,'abc'])assert.equal((await login(bad)).status,401)
  let r;for(let i=0;i<12;i++)r=await login('123456');assert.equal(r.status,429,'guessing is limited')
  assert.ok(!JSON.stringify(s.app.db.all('select * from recovery')).includes(codes[2].replaceAll('-','')));assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('devices can be listed and signed out, but only your own',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),phone=s.client();await phone.call('POST','/login',{username:'owner',password:'correct horse owner'});const live=await phone.socket();await live.next('ready')
  const list=(await w.owner.call('GET','/me/devices')).body.devices,other=list.find(d=>!d.current);assert.equal(list.length,2);assert.ok(other.online);assert.ok(!JSON.stringify(list).includes(s.app.db.get('select hash from sessions').hash))
  assert.equal((await ann.call('DELETE','/me/devices/'+other.id)).status,404);assert.equal((await w.owner.call('DELETE','/me/devices/'+other.id)).status,200);await live.closed;assert.equal((await phone.call('GET','/me')).status,401);assert.equal((await w.owner.call('GET','/me')).status,200)
  await phone.call('POST','/login',{username:'owner',password:'correct horse owner'});assert.equal((await w.owner.call('DELETE','/me/devices')).body.signedOut,1);assert.equal((await ann.call('GET','/me')).status,200);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('turning on two-step sign-in and signing in with it',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),page=async()=>{const p=await (await browser.newContext({viewport:{width:1000,height:820},colorScheme:'dark'})).newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));return p},a=await page(),[name,value]=w.owner.cookie().split('=')
  await a.context().addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);await a.goto(s.base);await a.getByRole('button',{name:'Settings',exact:true}).click();await a.getByRole('tab',{name:'Security'}).click();await a.getByText('This device').waitFor()
  await a.getByRole('button',{name:'Turn on…'}).click();await a.getByLabel('Your password').fill('correct horse owner');await a.getByRole('button',{name:'Continue'}).click();const key=(await a.locator('.key').innerText()).replaceAll(' ','');if(shots)await a.screenshot({path:shots+'/twostep.png'})
  assert.equal(await a.getByLabel('6-digit code').inputValue(),'','the password must not carry over');await a.getByLabel('6-digit code').fill(now(unbase(key),-1));await a.getByRole('button',{name:'Turn on',exact:true}).click();const codes=(await a.locator('.codes').innerText()).trim().split(/\s+/);assert.equal(codes.length,8);await a.getByRole('button',{name:'I saved them'}).click()
  const b=await page();await b.goto(s.base);await b.getByLabel('Username').fill('owner');await b.getByLabel('Password').fill('correct horse owner');await b.getByRole('button',{name:'Sign in'}).click();assert.equal(await b.getByLabel('Code, or a recovery code').inputValue(),'','the password must not carry over');await b.getByLabel('Code, or a recovery code').fill(now(unbase(key)));await b.getByRole('button',{name:'Sign in'}).click();await b.getByRole('button',{name:'Settings',exact:true}).waitFor()
  await a.getByRole('button',{name:'Settings',exact:true}).click();await a.getByRole('tab',{name:'Security'}).click();await a.getByText('Online now').waitFor();await a.getByRole('button',{name:'Turn off…'}).click();await a.getByLabel('Your password').fill('correct horse owner');await a.getByLabel('Code from your app').fill(codes[0]);await a.getByRole('button',{name:'Turn off',exact:true}).click();await a.getByText('Two-step sign-in is off').waitFor()
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
