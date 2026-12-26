import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {start} from './helpers.js'
// Two of these have the same name, size and ends. Only the middle differs.
function film(mark,size=2<<20){const head=Buffer.alloc(9);head[0]=0xec;head.writeUInt32BE(0x01000000,1);head.writeUInt32BE(size,5);const pad=Buffer.alloc(size,7);pad[size>>1]=mark;return Buffer.concat([readFileSync('fixtures/clock.webm'),head,pad])}
async function scene(run){
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),as=async(c,u)=>{const [name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])}
  const join=async p=>{await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor()}
  const page=async(u,before)=>{const c=await browser.newContext({viewport:{width:1100,height:760}});await as(c,u);const p=await c.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>problems.push(e.message));if(before)await p.addInitScript(before);await p.goto(s.base);await join(p);return p}
  const play=(p,mark)=>p.getByLabel('Watch a file together',{exact:true}).first().setInputFiles({name:'film.webm',mimeType:'video/webm',buffer:film(mark)}),stop=async p=>{await p.getByRole('button',{name:'Stop for everyone'}).click();await p.locator('.party').waitFor({state:'detached'})}
  const offer=p=>p.getByRole('button',{name:/Get it from owner/}),get=async(a,b)=>{await offer(b).click();await a.locator('.party').getByRole('button',{name:'Send',exact:true}).click()},got=p=>p.getByText('This copy came from').waitFor()
  const kept=p=>p.evaluate(async()=>{const d=await (await navigator.storage.getDirectory()).getDirectoryHandle('films',{create:true}),out=[];for await(const x of d.values()){let n=0;try{for await(const _ of x.keys())n++}catch(e){if(e.name==='NotFoundError')continue;throw e}out.push(x.name.split('-')[0]+':'+n)}return out}),empty=async p=>{for(let i=0;(await kept(p)).length;i++){assert.ok(i<30,'still on disk: '+await kept(p));await p.waitForTimeout(100)}}
  await run({s,w,as,join,page,play,stop,offer,get,got,kept,empty});assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
}
test('a received film belongs to one account and goes when it signs out',{timeout:60000},()=>scene(async({s,w,as,join,page,play,offer,get,got,kept,empty})=>{
 const ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),a=await page(w.owner),b=await page(ann);await play(a,1);await get(a,b);await got(b);assert.deepEqual(await kept(b),[ann.id+':3'])
 // Another account in the same browser, without a sign-out in between.
 await as(b.context(),bob);await b.reload();await join(b);await offer(b).waitFor();await empty(b);assert.equal(await b.locator('.party video').count(),0)
 await get(a,b);await got(b);await b.getByRole('button',{name:'Settings',exact:true}).click();await b.getByRole('tab',{name:'Account'}).click();await b.getByRole('button',{name:'Sign out',exact:true}).click();await b.getByLabel('I saved it somewhere safe').check();await b.getByRole('dialog').getByRole('button',{name:'Sign out',exact:true}).click();await b.getByRole('heading',{name:'Welcome back'}).waitFor();await empty(b);assert.equal(await b.evaluate(()=>localStorage.getItem('chat.film')),'null')
}))
test('a film with the same name and size but other content is not mistaken for it',{timeout:60000},()=>scene(async({s,w,page,play,stop,offer,get,got,kept})=>{
 const ann=await s.user('ann',w.code),a=await page(w.owner),b=await page(ann);await play(a,1);await get(a,b);await got(b);await stop(a);await b.locator('.party').waitFor({state:'detached'})
 // The first film again: found here, with nothing sent.
 await play(a,1);await got(b);await stop(a);await b.locator('.party').waitFor({state:'detached'})
 await play(a,2);await offer(b).waitFor();await b.waitForTimeout(1500);assert.equal(await b.locator('.party video').count(),0);await get(a,b);await got(b);assert.deepEqual(await kept(b),[ann.id+':3'])
}))
test('a received film ends after three days, also while the app stays open',{timeout:60000},()=>scene(async({s,w,page,play,stop,offer,get,got,empty})=>{
 const a=await page(w.owner),b=await page(await s.user('ann',w.code)),age=()=>b.evaluate(()=>{const f=JSON.parse(localStorage.getItem('chat.film'));f.at-=3*86400000+1000;localStorage.setItem('chat.film',JSON.stringify(f))})
 await play(a,1);await get(a,b);await got(b);await stop(a);await b.locator('.party').waitFor({state:'detached'});await age();await play(a,1);await offer(b).waitFor();await empty(b)
 await get(a,b);await got(b);await age();await b.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await offer(b).waitFor();await empty(b);assert.equal(await b.locator('.party video').count(),0)
}))
test('a damaged piece is discarded and never opened',{timeout:60000},()=>scene(async({s,w,page,play,get,offer,kept})=>{
 const a=await page(w.owner,()=>{const send=RTCDataChannel.prototype.send;let n=0;RTCDataChannel.prototype.send=function(d){if(this.label==='film'&&d.byteLength&&(n+=d.byteLength)>1.2e6&&!window.hurt){window.hurt=true;d=d.slice();d[5]^=1}return send.call(this,d)}}),b=await page(await s.user('ann',w.code))
 await play(a,1);await get(a,b);await b.getByText('not the film that was announced').waitFor();await offer(b).waitFor();assert.equal(await b.locator('.party video').count(),0);assert.ok((await kept(b)).every(x=>+x.split(':')[1]<3))
}))
test('only the person who brought the film can say what it is',async()=>{
 const s=await start();try{
  const w=await s.world(),ann=await s.user('ann',w.code),a=await w.owner.socket(),b=await ann.socket(),say=(x,type,data)=>x.ws.send(JSON.stringify({type,data}));for(const x of [a,b]){say(x,'voice:join',{channel:w.lounge});await x.next('voice:ready')}
  say(a,'party:start',{name:'f.webm',size:10,duration:5});const {party}=await b.next('party',d=>d.party),good='a'.repeat(64)+'-10',set=(x,print,id=party.id)=>say(x,'party:print',{id,print})
  set(b,'b'.repeat(64)+'-10');set(a,'a'.repeat(64)+'-11');set(a,'../x-10');set(a,good,'other');set(a,good);set(a,'c'.repeat(64)+'-10');say(a,'party:move',{id:party.id,position:1,playing:false})
  assert.equal((await b.next('party',d=>d.party?.print)).party.print,good);assert.equal((await b.next('party',d=>d.party?.position===1)).party.print,good);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('the early player reads only this account\'s pieces',{timeout:60000},()=>scene(async({s,w,page,play,get,got})=>{
 const ann=await s.user('ann',w.code),a=await page(w.owner),b=await page(ann);await play(a,1);await get(a,b);await got(b)
 const src=await b.evaluate(()=>JSON.parse(localStorage.getItem('chat.film'))),load=(who,wait)=>b.evaluate(async([path,wait])=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready;while(!navigator.serviceWorker.controller)await new Promise(r=>setTimeout(r,50));const v=document.createElement('video');return Promise.race([new Promise(r=>{v.onloadedmetadata=()=>r('plays');v.onerror=()=>r('error');v.src=path}),new Promise(r=>setTimeout(()=>r('nothing'),wait))])},[`/film/${who}-${src.print}?type=video/webm`,wait])
 assert.equal(await load(ann.id,8000),'plays');assert.notEqual(await load(w.owner.id,2500),'plays')
}))
