import {randomBytes} from 'node:crypto'
import WebSocket from 'ws'
import {createApp} from '../server/app.js'
// Has the shape of an encrypted message, for tests that only care about where it goes.
export const scrambled=()=>Buffer.concat([Buffer.from([0xc1]),randomBytes(80)]).toString('base64url')
export async function start(options={}){
 const errors=[],app=createApp({log:e=>errors.push(e),...options}),port=await app.listen(),base='http://127.0.0.1:'+port
 const sockets=[]
 function client(){
  let cookie=''
  const call=async(method,path,body,headers={})=>{
   const r=await fetch(base+'/api'+path,{method,headers:{origin:base,cookie,...(body?{'content-type':'application/json'}:{}),...headers},body:body&&JSON.stringify(body)})
   const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0]
   return {status:r.status,body:await r.json(),headers:r.headers}
  }
  const socket=()=>new Promise((ok,no)=>{
   const ws=new WebSocket(base.replace('http','ws')+'/gateway',{origin:base,headers:{cookie}}),seen=[],waiting=[]
   sockets.push(ws)
   ws.on('message',d=>{const m=JSON.parse(d),i=waiting.findIndex(w=>w.test(m));if(i<0)seen.push(m);else waiting.splice(i,1)[0].ok(m.data)})
   ws.on('error',no)
   const next=(type,test=()=>true)=>new Promise((ok,no)=>{
    const match=m=>m.type===type&&test(m.data),i=seen.findIndex(match)
    if(i>=0)return ok(seen.splice(i,1)[0].data)
    const timer=setTimeout(()=>no(Error('No '+type+' event')),3000)
    waiting.push({test:match,ok:d=>{clearTimeout(timer);ok(d)}})
   })
   ws.on('open',()=>ok({ws,next,seen,closed:new Promise(r=>ws.on('close',r))}))
  })
  return {call,socket,cookie:()=>cookie}
 }
 async function user(name,invite){
  const c=client(),r=await c.call('POST','/register',{username:name,password:'correct horse '+name,invite})
  if(r.status!==201)throw Error(r.body.error)
  return Object.assign(c,{id:r.body.user.id})
 }
 // An owner with a server, its general channel and an invite.
 async function world(){
  const owner=await user('owner'),server=(await owner.call('POST','/servers',{name:'Home'})).body.id
  const code=(await owner.call('POST',`/servers/${server}/invites`,{})).body.code
  const general=app.db.get("select id from channels where server_id=? and kind='text'",server).id,lounge=app.db.get("select id from channels where server_id=? and kind='voice'",server).id
  return {owner,server,code,general,lounge}
 }
 return {app,base,client,user,world,errors,stop:async()=>{for(const s of sockets)s.terminate();await app.close()}}
}
