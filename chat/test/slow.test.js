import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {readdirSync} from 'node:fs'
import {start} from './helpers.js'
const wait=ms=>new Promise(r=>setTimeout(r,ms))
// Sends one piece at a time. A piece of 0 bytes means going quiet.
function send(s,user,path,pieces,gap,type='application/octet-stream'){
 const u=new URL(s.base),size=pieces.reduce((a,b)=>a+b,0)
 return new Promise(done=>{
  const r=http.request({host:u.hostname,port:u.port,method:'POST',path:'/api'+path,headers:{host:u.host,origin:s.base,cookie:user.cookie(),'content-type':type,'content-length':size}},x=>{x.resume();done(x.statusCode)})
  r.on('error',e=>done(e.code));(async()=>{for(const n of pieces){if(n)r.write(Buffer.alloc(n,1));await wait(gap)}if(!pieces.includes(0))r.end()})()
 })
}
test('slow uploads finish, while silent or stalled requests are dropped',async()=>{
 const s=await start({patience:{request:400,upload:250}})
 try{
  const w=await s.world(),path=`/channels/${w.general}/files`,used=()=>s.app.db.get('select count(*) n from files').n
  assert.equal(await send(s,w.owner,path,Array(12).fill(1000),100),201,'three times as long as an ordinary request may take');assert.equal(used(),1)
  const before=Date.now();assert.equal(await send(s,w.owner,path,[1000,0,1000],3000),'ECONNRESET');assert.ok(Date.now()-before<2000);assert.equal(used(),1)
  assert.equal(await send(s,w.owner,`/channels/${w.general}/messages`,Array(12).fill(10),100,'application/json'),'ECONNRESET')
  // Stalled uploads must hand back their places, or four of them would lock the person out.
  await Promise.all(Array.from({length:4},()=>send(s,w.owner,path,[1000,0,1000],700)));await wait(300);assert.equal(await send(s,w.owner,path,[500],0),201);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
