import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import {chromium} from 'playwright'
import {createApp} from '../server/app.js'
import {start} from './helpers.js'
// A cable that can be cut: "frozen" keeps connections open but passes nothing, like a phone leaving Wi-Fi.
async function cable(port){
 const pairs=new Set();let frozen=false,refuse=false
 const server=net.createServer(a=>{if(refuse)return a.destroy();const b=net.connect(port,'127.0.0.1'),pair=[a,b];pairs.add(pair);for(const [x,y] of [[a,b],[b,a]]){x.on('data',d=>{if(!pair.dead)y.write(d)});x.on('error',()=>{});x.on('close',()=>{pairs.delete(pair);if(!pair.dead)y.destroy()})}if(frozen)pair.dead=true})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 return {port:server.address().port,freeze(){for(const p of pairs)p.dead=true},cut(){refuse=true;for(const p of pairs)for(const s of p)s.destroy()},mend(){refuse=false},close(){for(const p of pairs)for(const s of p)s.destroy();server.close()}}
}
async function open(s,wire,user,browser){
 const base='http://127.0.0.1:'+wire.port,c=await browser.newContext({viewport:{width:1000,height:700}}),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(12000);await p.goto(base);await p.getByRole('textbox',{name:'Message'}).waitFor();return p
}
test('a message written while offline is sent once, after reconnecting',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),wire=await cable(+new URL(s.base).port),browser=await chromium.launch()
 try{
  const w=await s.world(),p=await open(s,wire,w.owner,browser),sent=()=>s.app.db.all("select content from messages where content like 'offline%'").map(x=>x.content)
  wire.cut();await p.getByRole('textbox',{name:'Message'}).fill('offline one');await p.keyboard.press('Enter');await p.getByRole('textbox',{name:'Message'}).fill('offline two');await p.keyboard.press('Enter');await p.waitForTimeout(800);assert.deepEqual(sent(),[]);wire.mend()
  await p.waitForFunction(()=>!/Reconnecting|Cannot reach/i.test(document.body.innerText)&&document.body.innerText.includes('offline two'));await p.waitForTimeout(1500);assert.deepEqual(sent(),['offline one','offline two']);assert.equal(await p.getByText('offline one').count(),1)
 }finally{await browser.close();wire.close();await s.stop()}
})
test('a connection that silently died is noticed and replaced',{timeout:50000},async()=>{
 const s=await start({publicDir:'chat/public',beat:500}),wire=await cable(+new URL(s.base).port),browser=await chromium.launch()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),p=await open(s,wire,w.owner,browser);wire.freeze();await ann.call('POST',`/channels/${w.general}/messages`,{content:'are you there?'});await p.getByText('are you there?').waitFor({timeout:12000})
 }finally{await browser.close();wire.close();await s.stop()}
})
test('a message whose confirmation was lost is not posted twice',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public',beat:500}),wire=await cable(+new URL(s.base).port),browser=await chromium.launch()
 try{
  const w=await s.world(),p=await open(s,wire,w.owner,browser),box=p.getByRole('textbox',{name:'Message'}),stored=()=>s.app.db.get("select count(*) n from messages where content='only once'").n
  // The server stores it, and then the line goes dead before the page hears back.
  let lost=false;await p.route('**/messages',async r=>{if(r.request().method()!=='POST'||lost)return r.continue();lost=true;wire.freeze();const u=new URL(r.request().url());await fetch(s.base+u.pathname,{method:'POST',headers:{'content-type':'application/json',origin:s.base,cookie:w.owner.cookie()},body:r.request().postData()});await r.abort('connectionreset')})
  await box.fill('only once');await p.keyboard.press('Enter');await p.getByText('Waiting for a connection').waitFor();assert.equal(stored(),1)
  await p.waitForFunction(()=>!document.querySelector('.message.pending'),undefined,{timeout:15000});assert.equal(stored(),1);assert.equal(await p.locator('.message',{hasText:'only once'}).count(),1)
 }finally{await browser.close();wire.close();await s.stop()}
})
