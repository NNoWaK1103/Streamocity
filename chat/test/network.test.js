import test from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import {chromium} from 'playwright'
import {createApp} from '../server/app.js'
import {start} from './helpers.js'
// A cable that can be cut: "frozen" keeps connections open but passes nothing, like a phone leaving Wi-Fi.
async function cable(port){
 const pairs=new Set();let refuse=false,sent=0,trip=Infinity,act
 const server=net.createServer(a=>{if(refuse)return a.destroy();const b=net.connect(port,'127.0.0.1'),pair=[a,b];pairs.add(pair);for(const [x,y] of [[a,b],[b,a]]){x.on('data',d=>{if(!pair.dead)y.write(d);if(x===a){sent+=d.length;if(sent>trip){trip=Infinity;act()}}});x.on('error',()=>{});x.on('close',()=>{pairs.delete(pair);if(!pair.dead)y.destroy()})}})
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 return {port:server.address().port,freeze(){for(const p of pairs)p.dead=true},cut(){refuse=true;for(const p of pairs)for(const s of p)s.destroy()},mend(){refuse=false},after(bytes,job){trip=sent+bytes;act=job},close(){for(const p of pairs)for(const s of p)s.destroy();server.close()}}
}
async function open(s,wire,user,browser){
 const base='http://127.0.0.1:'+wire.port,c=await browser.newContext({viewport:{width:1000,height:700}}),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(12000);await p.goto(base);await p.getByRole('textbox',{name:'Message'}).waitFor();return p
}
test('a message written while offline is sent once, after reconnecting',{timeout:70000},async()=>{
 const s=await start({publicDir:'chat/public'}),wire=await cable(+new URL(s.base).port),browser=await chromium.launch()
 try{
  const w=await s.world(),p=await open(s,wire,w.owner,browser),sent=()=>s.app.db.all("select content from messages where content like 'offline%'").map(x=>x.content)
  wire.cut();await p.getByRole('textbox',{name:'Message'}).fill('offline one');await p.keyboard.press('Enter');await p.getByRole('textbox',{name:'Message'}).fill('offline two');await p.keyboard.press('Enter');await p.waitForTimeout(800);assert.deepEqual(sent(),[]);wire.mend()
  await p.waitForFunction(()=>!/Reconnecting|Cannot reach/i.test(document.body.innerText)&&document.body.innerText.includes('offline two'));await p.waitForTimeout(1500);assert.deepEqual(sent(),['offline one','offline two']);assert.equal(await p.getByText('offline one').count(),1)
 }finally{await browser.close();wire.close();await s.stop()}
})
test('a connection that silently died is noticed and replaced',{timeout:70000},async()=>{
 const s=await start({publicDir:'chat/public',beat:1200}),wire=await cable(+new URL(s.base).port),browser=await chromium.launch()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),p=await open(s,wire,w.owner,browser)
  // Leave the browser with as many spare connections as it allows, all about to die.
  await p.evaluate(()=>Promise.all(Array.from({length:6},(_,i)=>fetch('/api/setup?n='+i).then(r=>r.text()))));wire.freeze();const cut=Date.now();await ann.call('POST',`/channels/${w.general}/messages`,{content:'are you there?'});await p.getByText('are you there?').waitFor({timeout:30000});if(process.env.TIMES)console.log('noticed and replaced after',Date.now()-cut,'ms')
 }finally{await browser.close();wire.close();await s.stop()}
})
test('a message whose confirmation was lost is not posted twice',{timeout:70000},async()=>{
 const s=await start({publicDir:'chat/public',beat:1200}),wire=await cable(+new URL(s.base).port),browser=await chromium.launch()
 try{
  const w=await s.world(),p=await open(s,wire,w.owner,browser),box=p.getByRole('textbox',{name:'Message'}),stored=()=>s.app.db.get("select count(*) n from messages where content='only once'").n
  // The server stores it, and then the line goes dead before the page hears back.
  let lost=false;await p.route('**/messages',async r=>{if(r.request().method()!=='POST'||lost)return r.continue();lost=true;wire.freeze();const u=new URL(r.request().url());await fetch(s.base+u.pathname,{method:'POST',headers:{'content-type':'application/json',origin:s.base,cookie:w.owner.cookie()},body:r.request().postData()});await r.abort('connectionreset')})
  await box.fill('only once');await p.keyboard.press('Enter');await p.getByText('Waiting for a connection').waitFor();assert.equal(stored(),1)
  await p.waitForFunction(()=>!document.querySelector('.message.pending'),undefined,{timeout:30000});assert.equal(stored(),1);assert.equal(await p.locator('.message',{hasText:'only once'}).count(),1)
 }finally{await browser.close();wire.close();await s.stop()}
})
test('an upload continues after the line is cut and after it goes dead',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public',beat:1200}),wire=await cable(+new URL(s.base).port),browser=await chromium.launch()
 try{
  const w=await s.world(),p=await open(s,wire,w.owner,browser),pick=p.locator('.composer input[type=file]').first(),MB=1048576,data=Buffer.from(Uint8Array.from({length:14*MB},(_,i)=>i*31%253)),starts=[]
  p.on('request',r=>{const m=/uploads\/[\w-]+\?from=(\d+)/.exec(r.url());if(m)starts.push(+m[1])})
  wire.after(5*MB,()=>{wire.cut();setTimeout(()=>{wire.mend();wire.after(5*MB,()=>wire.freeze())},600)})
  await pick.setInputFiles({name:'film.bin',mimeType:'application/octet-stream',buffer:data});await p.getByText(/Waiting for a connection/).first().waitFor();await p.getByText('14.0 MB').waitFor({timeout:45000})
  // It lost the line twice, never went back, and never began again.
  assert.ok(starts.length>=5,String(starts));assert.deepEqual(starts,starts.toSorted((x,y)=>x-y));assert.equal(starts.filter(n=>n===0).length,1,String(starts))
  await p.getByRole('textbox',{name:'Message'}).fill('here');await p.keyboard.press('Enter');const link=p.getByRole('link',{name:'film.bin'});await link.waitFor()
  const f=s.app.db.get("select id,size from files where name='film.bin'"),got=Buffer.from(await (await fetch(`${s.base}/api/files/${f.id}`,{headers:{cookie:w.owner.cookie()}})).arrayBuffer());assert.ok(got.equals(data),'the file arrived unchanged')
  // More files than the server takes at once simply wait their turn.
  await pick.setInputFiles(Array.from({length:7},(_,i)=>({name:`n${i}.txt`,mimeType:'text/plain',buffer:Buffer.alloc(300000,i+1)})));await p.waitForFunction(()=>document.querySelectorAll('.tray li').length===7&&!document.querySelector('.tray progress'));assert.equal(await p.locator('.tray .failed').count(),0)
 }finally{await browser.close();wire.close();await s.stop()}
})
test('a call and a stream carry on when the server connection dies',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public',beat:1200}),wire=await cable(+new URL(s.base).port),steady=await cable(+new URL(s.base).port),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--auto-select-desktop-capture-source=Entire screen']})
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),a=await open(s,wire,w.owner,browser),b=await open(s,steady,ann,browser)
  for(const p of [a,b]){await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor()}
  await b.getByRole('button',{name:'Turn camera on'}).click();const playing=()=>a.waitForFunction(()=>[...document.querySelectorAll('.stream video')].some(v=>v.videoWidth>0&&!v.paused));await playing()
  // Frames really shown in two seconds, whichever video element shows them.
  const frames=()=>a.evaluate(async()=>{let n=0,on=true;const seen=new Set(),look=()=>{for(const v of document.querySelectorAll('.stream video'))if(!seen.has(v)){seen.add(v);const f=()=>{n++;if(on)v.requestVideoFrameCallback(f)};v.requestVideoFrameCallback(f)}},i=setInterval(look,50);look();await new Promise(r=>setTimeout(r,2000));on=false;clearInterval(i);return n}),joined=()=>s.app.ctx.gateway.connections(w.owner.id).filter(c=>c.voice).length
  assert.equal(joined(),1);wire.freeze();await a.getByRole('button',{name:'Reconnecting… Lounge'}).waitFor({timeout:15000});await a.getByText('Voice connected').waitFor();await playing();const shown=await frames();assert.ok(shown>=15,`only ${shown} frames in two seconds`)
  assert.equal(joined(),1);await b.getByRole('button',{name:'Turn camera off'}).waitFor();assert.deepEqual(s.errors,[])
 }finally{await browser.close();wire.close();steady.close();await s.stop()}
})
