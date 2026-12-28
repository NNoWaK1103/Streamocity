import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {createDecipheriv,createECDH,createPublicKey,hkdfSync,verify} from 'node:crypto'
import {chromium} from 'playwright'
import {scrambled,start} from './helpers.js'
import {encrypt} from '../server/push.js'
const raw=s=>Buffer.from(s,'base64url')
test('encryption matches the example in RFC 8291',()=>{
 const body=encrypt('When I grow up, I want to be a watermelon',{p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'},{salt:raw('DGv6ra1nlYgDCS1FRnbzlw'),key:raw('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw')})
 assert.equal(body.toString('base64url'),'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
})
function device(){
 const k=createECDH('prime256v1');k.generateKeys();const auth=Buffer.alloc(16,7)
 return {keys:{p256dh:k.getPublicKey('base64url'),auth:auth.toString('base64url')},read(b){
  const own=b.subarray(21,86),ikm=hkdfSync('sha256',k.computeSecret(own),auth,Buffer.concat([Buffer.from('WebPush: info\0'),k.getPublicKey(),own]),32),part=(i,n)=>Buffer.from(hkdfSync('sha256',ikm,b.subarray(0,16),Buffer.from(`Content-Encoding: ${i}\0`),n))
  const d=createDecipheriv('aes-128-gcm',part('aes128gcm',16),part('nonce',12));d.setAuthTag(b.subarray(-16));const p=Buffer.concat([d.update(b.subarray(86,-16)),d.final()]);return JSON.parse(p.subarray(0,-1))
 }}
}
test('pushes reach only the right, absent people and stop on request',async()=>{
 const got=[];let answer=201
 const service=http.createServer(async(q,r)=>{const parts=[];for await(const c of q)parts.push(c);got.push({url:q.url,headers:q.headers,body:Buffer.concat(parts)});r.writeHead(answer).end()});await new Promise(r=>service.listen(0,'127.0.0.1',r));const at='http://127.0.0.1:'+service.address().port
 const s=await start({push:{contact:'https://chat.example.com',allow:u=>u.origin===at}}),settle=()=>new Promise(r=>setTimeout(r,120)),count=async n=>{await settle();assert.equal(got.length,n);return got.at(-1)}
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),d=device(),say=(u,content,c=w.general)=>u.call('POST',`/channels/${c}/messages`,{content})
  assert.equal((await ann.call('POST','/push',{endpoint:at+'/ann',keys:d.keys})).status,201)
  await say(bob,'chatter');await count(0);await say(bob,'hi @ann ||secret||')
  const one=await count(1);assert.deepEqual(d.read(one.body),{title:'bob in #general',body:'hi @ann [spoiler]',channel:w.general});assert.ok(!one.body.includes('ann'))
  const [,t,k]=/^vapid t=([^,]+), k=(.+)$/.exec(one.headers.authorization),[h,p,sig]=t.split('.'),pt=raw(k),claims=JSON.parse(raw(p));assert.equal(claims.aud,at);assert.equal(claims.sub,'https://chat.example.com')
  assert.ok(verify('sha256',Buffer.from(h+'.'+p),{key:createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:pt.subarray(1,33).toString('base64url'),y:pt.subarray(33).toString('base64url')}}),dsaEncoding:'ieee-p1363'},raw(sig)))
  // Not while looking, muted, on do not disturb, or from someone blocked.
  const live=await ann.socket();await live.next('ready');live.ws.send(JSON.stringify({type:'focus',data:{on:true}}));await settle();await say(bob,'@ann 1');await count(1);live.ws.send(JSON.stringify({type:'focus',data:{on:false}}))
  await ann.call('PUT','/notify/'+w.server,{level:'none'});await say(bob,'@ann 2');await count(1);await ann.call('PUT','/notify/'+w.server,{level:'all'});await say(bob,'plain');await count(2)
  await ann.call('PATCH','/me',{status:'dnd'});await say(bob,'@ann 3');await count(2);await ann.call('PATCH','/me',{status:'online'})
  await ann.call('PUT','/blocks/'+bob.id);await say(bob,'@ann 4');await count(2);await ann.call('DELETE','/blocks/'+bob.id)
  // Hidden channels stay hidden.
  const hidden=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'staff',kind:'text',private:true})).body.id;await say(w.owner,'@ann secret',hidden);await count(2)
  const dm=(await bob.call('POST','/dms',{users:[ann.id]})).body.id,caller=await bob.socket();await caller.next('ready');caller.ws.send(JSON.stringify({type:'voice:join',data:{channel:dm}}));assert.equal(d.read((await count(3)).body).body,'Incoming call')
  // The server cannot read direct messages, so it can only say that there is one.
  const whisper=()=>bob.call('POST',`/channels/${dm}/messages`,{sealed:scrambled()})
  // An expired subscription is forgotten, and signing out ends the rest.
  answer=410;await whisper();assert.equal(d.read((await count(4)).body).body,'New message');await whisper();await count(4)
  answer=201;await ann.call('POST','/push',{endpoint:at+'/ann',keys:d.keys});live.ws.close();await ann.call('POST','/logout',{});await whisper();await count(4);assert.deepEqual(s.errors,[])
 }finally{await s.stop();service.closeAllConnections();service.close()}
})
test('only real push services are accepted, and nothing exists while it is off',async()=>{
 const s=await start({push:{contact:'https://chat.example.com'}}),off=await start()
 try{
  const w=await s.world(),d=device(),add=(endpoint,keys=d.keys)=>w.owner.call('POST','/push',{endpoint,keys}).then(r=>r.status)
  for(const bad of ['http://fcm.googleapis.com/x','https://127.0.0.1/x','https://fcm.googleapis.com.evil.com/x','https://fcm.googleapis.com:8443/x','https://a@fcm.googleapis.com/x','https://localhost/','nonsense'])assert.equal(await add(bad),400,bad)
  assert.equal(await add('https://fcm.googleapis.com/fcm/send/abc',{p256dh:Buffer.concat([Buffer.from([4]),Buffer.alloc(64,1)]).toString('base64url'),auth:d.keys.auth}),400,'a point off the curve')
  assert.equal(await add('https://fcm.googleapis.com/fcm/send/abc'),201);assert.ok(s.app.ctx.snapshot(w.owner.id).push)
  const x=await off.world();assert.equal(off.app.ctx.snapshot(x.owner.id).push,null);assert.equal((await x.owner.call('POST','/push',{endpoint:'https://fcm.googleapis.com/a',keys:d.keys})).status,404);assert.deepEqual([...s.errors,...off.errors],[])
 }finally{await s.stop();await off.stop()}
})
test('the background worker shows a pushed message',{timeout:30000},async()=>{
 const s=await start({publicDir:'chat/public',push:{contact:'https://chat.example.com'}}),browser=await chromium.launch({channel:'chromium'}),problems=[]
 // The small headless build always refuses notifications, so this needs the full browser.
 try{
  const w=await s.world(),c=await browser.newContext(),[name,value]=w.owner.cookie().split('=');await c.grantPermissions(['notifications'],{origin:s.base});await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])
  const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));p.on('console',m=>{if(m.type()==='error')problems.push(m.text())});await p.goto(s.base)
  await p.getByRole('button',{name:'Settings',exact:true}).click();await p.getByRole('tab',{name:'Notifications'}).click();await p.getByText('Notify this device when the app is closed').waitFor()
  const cdp=await c.newCDPSession(p),reg=new Promise(ok=>cdp.on('ServiceWorker.workerRegistrationUpdated',e=>e.registrations[0]&&ok(e.registrations[0].registrationId)));await cdp.send('ServiceWorker.enable')
  await p.evaluate(async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready})
  // Note what the worker asks the browser to show. The browser's own list sometimes misses a notification it accepted.
  const worker=c.serviceWorkers()[0]??await c.waitForEvent('serviceworker')
  await worker.evaluate(()=>{self.asked=[];const show=self.registration.showNotification.bind(self.registration);self.registration.showNotification=async(title,o)=>{await show(title,o);self.asked.push([title,o.body,o.tag])}})
  await cdp.send('ServiceWorker.deliverPushMessage',{origin:s.base,registrationId:await reg,data:JSON.stringify({title:'bob',body:'hello',channel:w.general})})
  const shown=await worker.evaluate(async()=>{for(let i=0;i<180&&!self.asked.length;i++)await new Promise(f=>setTimeout(f,100));return self.asked})
  assert.deepEqual(shown,[['bob','hello','c'+w.general]]);assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
