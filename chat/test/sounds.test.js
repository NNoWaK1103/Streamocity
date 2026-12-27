import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
// A real tone, so the browser has something to play.
function wav(sec){const n=8000*sec,b=Buffer.alloc(44+n*2);b.write('RIFF');b.writeUInt32LE(36+n*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(8000,24);b.writeUInt32LE(16000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);for(let i=0;i<n;i++)b.writeInt16LE(Math.sin(i/3)*9000,44+i*2);return b}
test('sounds: who may add them, who hears them, and how often',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),other=(await w.owner.call('POST','/servers',{name:'Other'})).body.id,up=(u,sid,body,name='horn')=>fetch(`${s.base}/api/servers/${sid}/sounds`,{method:'POST',headers:{origin:s.base,cookie:u.cookie(),'x-file-name':name},body}).then(r=>r.status),mine=sid=>s.app.ctx.snapshot(w.owner.id).servers.find(x=>x.id===sid).sounds
  assert.equal(await up(ann,w.server,wav(.1)),403);assert.equal(await up(w.owner,w.server,Buffer.from('<script>alert(1)</script>')),400);assert.equal(await up(w.owner,w.server,wav(70)),413);assert.equal(await up(w.owner,w.server,wav(.1)),201);assert.equal(await up(w.owner,other,wav(.1),'secret'),201)
  const [a,b,c]=await Promise.all([w.owner,ann,bob].map(u=>u.socket())),say=(x,type,data)=>x.ws.send(JSON.stringify({type,data}));for(const x of [a,b,c])await x.next('ready')
  const horn=mine(w.server)[0],secret=mine(other)[0];say(b,'sound:play',{sound:horn.id})
  for(const x of [a,b]){say(x,'voice:join',{channel:w.lounge});await x.next('voice:ready')}
  for(const bad of [secret.id,'x',null,-1])say(b,'sound:play',{sound:bad});for(let i=0;i<3;i++)say(b,'sound:play',{sound:horn.id})
  assert.deepEqual(await a.next('sound'),{name:'horn',file:horn.file,user:ann.id});await b.next('sound');await new Promise(r=>setTimeout(r,150));for(const x of [a,b,c])assert.ok(!x.seen.some(m=>m.type==='sound'),'one press, one sound, only in the call')
  assert.equal((await ann.call('DELETE',`/servers/${w.server}/sounds/${horn.id}`)).status,403);assert.equal((await w.owner.call('DELETE',`/servers/${w.server}/sounds/${secret.id}`)).status,404);assert.equal((await w.owner.call('DELETE',`/servers/${w.server}/sounds/${horn.id}`)).status,200);assert.equal((await w.owner.call('GET','/files/'+horn.file)).status,404)
  await w.owner.call('DELETE','/servers/'+other);assert.equal(s.app.db.get("select count(*) n from files where kind='sound'").n,0);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('the soundboard plays for everyone in the call',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),page=async u=>{const c=await browser.newContext({viewport:{width:1100,height:760},colorScheme:'dark'}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>problems.push(e.message));p.on('console',m=>{if(m.type()==='error')problems.push(m.text())})
   await p.addInitScript(()=>{window.played=[];const real=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.src.includes('/api/files/'))this.addEventListener('ended',()=>played.push(this.volume));return real.call(this)}});await p.goto(s.base);return p},[a,b]=await Promise.all([page(w.owner),page(ann)])
  await a.getByRole('button',{name:'Server settings'}).click();await a.getByRole('tab',{name:'Sounds'}).click();const file=(name,sec)=>({name,mimeType:'audio/wav',buffer:wav(sec)})
  await a.getByLabel('Name').fill('Too long');await a.getByLabel('Sound file').setInputFiles(file('l.wav',12));await a.getByRole('button',{name:'Add sound'}).click();await a.getByText('at most 10 seconds').waitFor()
  await a.getByLabel('Name').fill('Air horn');await a.getByLabel('Sound file').setInputFiles(file('h.wav',.4));await a.getByRole('button',{name:'Add sound'}).click();await a.getByRole('button',{name:'Remove Air horn'}).waitFor();await a.getByRole('button',{name:'Close',exact:true}).click()
  for(const p of [a,b]){await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor()}
  await b.getByRole('button',{name:'Soundboard'}).click();await b.getByRole('button',{name:'Air horn'}).click();await a.getByText('ann played Air horn').waitFor();if(process.env.SHOTS)await b.screenshot({path:process.env.SHOTS+'/sounds.png'});for(const p of [a,b])await p.waitForFunction(()=>played.length===1&&played[0]===.5)
  await b.getByLabel('How loud').fill('0');await b.waitForTimeout(700);await b.getByRole('button',{name:'Air horn'}).click();await a.waitForFunction(()=>played.length===2);assert.equal(await b.evaluate(()=>played.length),1);assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
