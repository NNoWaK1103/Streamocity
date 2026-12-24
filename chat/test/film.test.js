import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright'
import {start} from './helpers.js'
// A playable clip padded with an empty block, so it takes several pieces to send.
function film(size){const clip=readFileSync('fixtures/clock.webm'),pad=Buffer.alloc(size);for(let i=0;i<size;i+=4)pad.writeUInt32LE(i*2654435761%4294967296,i);const head=Buffer.alloc(9);head[0]=0xec;head.writeUInt32BE(0x01000000,1);head.writeUInt32BE(size,5);return Buffer.concat([clip,head,pad])}
test('a film goes from friend to friend, continues after a break, and stays for next time',{timeout:120000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[],data=film(24<<20),path=join(tmpdir(),'openstream-film-'+process.pid+'.webm')
 const {writeFileSync,rmSync}=await import('node:fs');writeFileSync(path,data)
 try{
  const w=await s.world(),page=async user=>{const c=await browser.newContext({viewport:{width:1100,height:760},colorScheme:'dark'}),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>problems.push(e.message))
   await p.addInitScript(()=>{const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends R{constructor(...a){super(...a);pcs.push(this)}}
    // Slow enough to interrupt halfway.
    const send=RTCDataChannel.prototype.send;window.sent=0;RTCDataChannel.prototype.send=function(d){if(this.label==='film'&&d.byteLength)window.sent+=d.byteLength;return send.call(this,d)}});await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p}
  const [a,b]=[await page(w.owner),await page(await s.user('ann',w.code))];await a.getByLabel('Watch a file together',{exact:true}).first().setInputFiles(path)
  await b.getByRole('button',{name:/Get it from owner/}).click();await b.getByText('Waiting for owner to agree').waitFor();assert.equal(await a.evaluate(()=>sent),0,'nothing is sent before a yes')
  await a.getByRole('button',{name:'Not now'}).click();await b.getByText('They did not send the film').waitFor();await b.getByRole('button',{name:/Get it from owner/}).click();if(process.env.SHOTS)await a.getByRole('button',{name:'Send',exact:true}).last().waitFor().then(()=>a.screenshot({path:process.env.SHOTS+'/film-ask.png'}))
  await a.locator('.party').getByRole('button',{name:'Send',exact:true}).click();await b.waitForFunction(()=>document.querySelector('.getting progress')?.value>5e6);if(process.env.SHOTS)await b.screenshot({path:process.env.SHOTS+'/film-get.png'})
  // The connection breaks. Finished pieces are kept, and no second yes is needed.
  await a.evaluate(()=>pcs.filter(p=>p.sctp).forEach(p=>p.close()));await b.evaluate(()=>pcs.filter(p=>p.sctp).forEach(p=>{const d=p.onconnectionstatechange;p.close();Object.defineProperty(p,'connectionState',{value:'failed'});d?.()}))
  await b.getByText('This copy came from').waitFor({timeout:40000});const total=await a.evaluate(()=>sent);assert.ok(total<data.length*1.7,'continued instead of starting again: '+total)
  const hash=await b.evaluate(async()=>{const all=await (await navigator.storage.getDirectory()).getDirectoryHandle('films'),parts=[];for await(const dir of all.values())for(let n=0;;n++){const h=await dir.getFileHandle(String(n)).catch(()=>null);if(!h)break;parts.push(await h.getFile())}const d=await new Blob(parts).arrayBuffer();return [...new Uint8Array(await crypto.subtle.digest('SHA-256',d))].map(x=>x.toString(16).padStart(2,'0')).join('')});assert.equal(hash,createHash('sha256').update(data).digest('hex'),'every byte arrived')
  await a.getByRole('button',{name:'Play for everyone'}).click();await b.waitForFunction(()=>document.querySelector('.party video').currentTime>.3)
  // Coming back later finds the film without asking again.
  await b.reload();await b.getByRole('button',{name:'Lounge',exact:true}).click();await b.locator('.party video').waitFor();assert.equal(await a.evaluate(()=>sent),total)
  await b.getByRole('button',{name:'Remove it now'}).click();await b.getByRole('button',{name:/Get it from owner/}).waitFor();const t0=Date.now();await b.waitForFunction(async()=>{for await(const _ of (await (await navigator.storage.getDirectory()).getDirectoryHandle('films')).keys())return false;return true},undefined,{timeout:5000});if(process.env.TIMES)console.log('removed after',Date.now()-t0,'ms')
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{rmSync(path,{force:true});await browser.close();await s.stop()}
})
test('sending gives way as soon as replies slow down',async()=>{
 // Only the arithmetic, taken out of the browser module.
 const src=readFileSync('chat/client/film.js','utf8').match(/export function pace[^]*?\n}\n/)[0].replace('export ',''),pace=Function('MB',src+';return pace')(1<<20),p=pace()
 let now=0;const say=(n,ms,busy=true)=>{for(let i=0;i<n;i++)p.reply(ms,busy,now+=250)}
 say(12,20);const fast=p.rate;assert.ok(fast>5e6);p.reply(140,true,now+=250);const after=p.rate;assert.equal(after,fast/2);p.reply(300,true,now+100);assert.equal(p.rate,after,'an older question does not count twice')
 say(80,400);assert.equal(p.rate,30000);say(5,21,false);assert.equal(p.rate,30000,'an idle spell does not raise the speed');say(5,21);assert.ok(p.rate>40000)
})
test('starting another film ends the old transfer',{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),page=async user=>{const c=await browser.newContext({viewport:{width:1100,height:760}}),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>problems.push(e.message));await p.addInitScript(()=>{const W=WebSocket;window.WebSocket=class extends W{constructor(...a){super(...a);window.ws=this}}});await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p}
  const [a,b,c]=[await page(w.owner),await page(await s.user('ann',w.code)),await page(await s.user('bob',w.code))],pick=(p,name,size)=>p.getByLabel('Watch a file together',{exact:true}).first().setInputFiles({name,mimeType:'video/webm',buffer:film(size)})
  await pick(a,'first.webm',40<<20);await b.getByRole('button',{name:/Get it from owner/}).click();await a.locator('.party').getByRole('button',{name:'Send',exact:true}).click();await b.locator('.getting progress').waitFor()
  // Pausing does not change who has the film.
  await c.getByRole('button',{name:'Play for everyone'}).click();await c.getByRole('button',{name:'Pause for everyone'}).click();await c.getByRole('button',{name:/Get it from owner/}).waitFor();await b.locator('.getting progress').waitFor()
  // Two people starting a film at the same moment: the second one replaces the first without a stop in between.
  await c.evaluate(()=>ws.send(JSON.stringify({type:'party:start',data:{name:'other.webm',size:1000,duration:5}})));await b.getByRole('button',{name:/Get it from bob/}).waitFor();assert.equal(await b.locator('.getting').count(),0);await a.locator('.sending').waitFor({state:'detached'})
  await a.getByRole('button',{name:'Stop for everyone'}).click();await pick(c,'second.webm',2<<20);await b.getByText('second.webm').waitFor();assert.equal(await b.locator('.getting').count(),0);assert.equal(await a.locator('.sending').count(),0)
  await b.getByRole('button',{name:/Get it from bob/}).click();await c.locator('.party').getByRole('button',{name:'Send',exact:true}).click();await b.locator('.party video').waitFor();assert.equal(await b.locator('.warn').count(),0);assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
test('the end of a film goes first and every byte has one place',async()=>{
 const src=readFileSync('chat/client/film.js','utf8').match(/export const piece[^]*?\n\/\/ Sends faster/)[0].replaceAll('export ',''),{piece,order,enough}=Function('MB',src+'\nreturn {piece,order,enough}')(1<<20),MB=1<<20
 for(const size of [1,MB-1,MB,MB+1,2*MB,2*MB+5,3*MB,7*MB+3,300*MB+9,5000*MB+1]){
  const o=order(size),step=piece(size);let at=0;const seen=new Set()
  for(const n of o.pieces){assert.equal(o.place(at),n*step,size+' '+n);seen.add(n);at+=Math.min(step,size-n*step)}
  assert.equal(at,size);assert.equal(seen.size,Math.ceil(size/step));assert.equal(o.head(size),size)
  if(o.pieces.length>2)assert.deepEqual([...o.pieces.slice(0,3)],[o.pieces.length-2,o.pieces.length-1,0])
 }
 const GB=1e9,hours=7200;assert.equal(enough(2*GB,hours,5e7,4e5,0),true,'arrives faster than it plays');assert.equal(enough(2*GB,hours,5e7,2.7e5,0),false,'too slow');assert.equal(enough(2*GB,hours,1.2*GB,2.7e5,0),true,'enough has been collected');assert.equal(enough(2*GB,hours,5e7,1e7,3600),false,'the others are further along')
})
test('a film can be watched while it is still arriving',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[],data=film(10<<20)
 try{
  const w=await s.world(),page=async user=>{const c=await browser.newContext({viewport:{width:1100,height:760}}),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>problems.push(e.message))
   // Holds the film back halfway until the test lets go.
   await p.addInitScript(()=>{const {arrayBuffer}=Blob.prototype;let read=0;const gate=new Promise(r=>window.release=r);Blob.prototype.arrayBuffer=async function(){if(this.size===1<<20&&++read>8)await gate;return arrayBuffer.call(this)}})
   await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p}
  const a=await page(w.owner),b=await page(await s.user('ann',w.code));await a.getByLabel('Watch a file together',{exact:true}).first().setInputFiles({name:'early.webm',mimeType:'video/webm',buffer:data})
  await b.getByRole('button',{name:/Get it from owner/}).click();await a.locator('.party').getByRole('button',{name:'Send',exact:true}).click()
  await b.locator('.party video').waitFor();await a.getByText('can already watch').waitFor();await a.getByRole('button',{name:'Play for everyone'}).click();await b.waitForFunction(()=>document.querySelector('.party video').currentTime>.3)
  const half=await b.locator('.getting progress').evaluate(e=>e.value/e.max);assert.ok(half<1,'played with '+half+' of the film')
  await a.evaluate(()=>release());await b.getByText('This copy came from').waitFor();assert.match(await b.locator('.party video').getAttribute('src'),/^\/film\//,'the picture is not interrupted when the rest has arrived')
  const [saved]=await Promise.all([b.waitForEvent('download'),b.getByRole('button',{name:'Save it'}).click()]);assert.equal(createHash('sha256').update(readFileSync(await saved.path())).digest('hex'),createHash('sha256').update(data).digest('hex'),'every byte arrived')
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
