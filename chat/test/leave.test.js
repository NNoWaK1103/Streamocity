import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {chromium} from 'playwright'
import {start} from './helpers.js'
import {createApp} from '../server/app.js'
test('signing out counts only once the server confirms it',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world();await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'A private line'})
  const open=async user=>{const c=await browser.newContext(),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const tab=async()=>{const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base);await p.getByRole('log').getByText('A private line').waitFor();return p};return {c,tab}}
  const out=async p=>{await p.getByRole('button',{name:'Settings',exact:true}).click();await p.getByRole('tab',{name:'Account'}).click();await p.getByRole('button',{name:'Sign out',exact:true}).click();await p.getByLabel('I saved it somewhere safe').check();await p.getByRole('dialog').getByRole('button',{name:'Sign out',exact:true}).click()},status=async u=>(await u.call('GET','/me')).status
  const form=p=>p.getByRole('heading',{name:'Welcome back'}).waitFor(),hidden=async p=>assert.equal(await p.getByText('A private line').count(),0)
  // The ordinary case.
  const ann=await s.user('ann',w.code),a=await (await open(ann)).tab();await out(a);await form(a);await hidden(a);assert.equal(await status(ann),401);await a.reload();await form(a)
  // The request is lost. Nothing may claim success, and neither a reload nor a second tab may show the account again.
  const bob=await s.user('bob',w.code),{c,tab}=await open(bob),b=await tab(),second=await tab(),live=await bob.socket();let fail='lost'
  await c.route('**/api/logout',r=>fail==='lost'?r.abort():fail?r.fulfill({status:500,contentType:'application/json',body:'{}'}):r.continue())
  await out(b);await b.getByRole('heading',{name:'Not signed out yet'}).waitFor();await second.getByRole('heading',{name:'Not signed out yet'}).waitFor();await hidden(b);await hidden(second);assert.equal(await status(bob),200)
  await b.reload();await b.getByRole('heading',{name:'Not signed out yet'}).waitFor();await hidden(b);fail='broken';await b.getByRole('button',{name:'Try again now'}).click();await b.getByText('The server could not do it').waitFor();assert.equal(await status(bob),200)
  fail='';await b.getByRole('button',{name:'Try again now'}).click();await form(b);await form(second);await live.closed;assert.equal(await status(bob),401);await b.reload();await form(b)
  // It had already ended elsewhere, for example by a password change.
  const cat=await s.user('cat',w.code),d=await (await open(cat)).tab();await d.route('**/gateway',()=>{});s.app.db.run('delete from sessions where user_id=?',cat.id);await out(d);await form(d);await d.reload();await form(d)
  // Signing in again afterwards works as usual.
  await b.getByLabel('Username').fill('bob');await b.getByLabel('Password').fill('correct horse bob');await b.getByRole('button',{name:'Sign in',exact:true}).click();await b.getByRole('log').getByText('A private line').waitFor();await b.reload();await b.getByRole('log').getByText('A private line').waitFor()
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
test('on a public address the first account needs the setup code',async()=>{
 const app=createApp({origin:'https://chat.example.com'}),port=await app.listen()
 const call=(method,path,body)=>new Promise((ok,no)=>{const r=http.request({port,method,path:'/api'+path,headers:{host:'chat.example.com',origin:'https://chat.example.com','content-type':'application/json'}},async res=>{let t='';for await(const c of res)t+=c;ok({status:res.statusCode,body:JSON.parse(t)})});r.on('error',no);r.end(body&&JSON.stringify(body))}),join=(username,setup)=>call('POST','/register',{username,password:'correct horse '+username,setup})
 try{
  const code=app.setupCode();assert.ok(code.length>=20);assert.deepEqual((await call('GET','/setup')).body,{first:true,open:false,code:true})
  for(const bad of [undefined,'','wrong',code+'x',{},[code]])assert.equal((await join('eve',bad)).status,403);assert.ok(app.setupCode(),'nobody got in')
  // Two people with the right code at the same moment: one wins.
  assert.deepEqual((await Promise.all([join('one',code),join('two',code)])).map(r=>r.status).sort(),[201,403]);assert.equal(app.db.get('select count(*) n from users').n,1)
  assert.equal(app.setupCode(),undefined);assert.equal((await join('late',code)).status,403);assert.deepEqual((await call('GET','/setup')).body,{first:false,open:false,code:false})
 }finally{await app.close()}
 // At home nothing changes, even when anyone may register.
 const local=await start();try{assert.equal(local.app.setupCode(),undefined);await local.user('first')}finally{await local.stop()}
 const open=createApp({origin:'https://chat.example.com',open:true});try{assert.ok(open.setupCode())}finally{await open.close()}
})
