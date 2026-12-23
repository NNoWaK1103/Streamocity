import http from 'node:http'
import {readFileSync,readdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {AccessToken} from 'livekit-server-sdk'
const {PORT=4780,HOST='127.0.0.1',ORIGIN,LIVEKIT_URL,LIVEKIT_API_KEY,LIVEKIT_API_SECRET,ICE_SERVERS='[]'}=process.env
const sfu=!!(LIVEKIT_URL&&LIVEKIT_API_KEY&&LIVEKIT_API_SECRET)
const files=new Map(['index.html','style.css','client.js'].map((f,i)=>[i?'/'+f:'',[['text/html','text/css','text/javascript'][i],readFileSync('public/'+f)]]))
for(const f of readdirSync('public'))if(/^relay-.*[.]js$/.test(f))files.set('/'+f,['text/javascript',readFileSync('public/'+f)])
const server=http.createServer((req,res)=>{
 const file=files.get(req.url==='/'?'':req.url)
 if(!file)return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':file[0]+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}).end(file[1])
})
const rooms=new Map(),ws=new WebSocketServer({noServer:true,maxPayload:65536})
server.on('upgrade',(req,s,head)=>{
 if(req.url!='/room'||req.headers.origin!==(ORIGIN||'http://127.0.0.1:'+PORT))return s.destroy()
 ws.handleUpgrade(req,s,head,c=>ws.emit('connection',c))
})
const id=()=>randomBytes(18).toString('base64url')
const send=(c,data)=>{if(c.readyState===1)c.send(JSON.stringify(data))}
ws.on('connection',c=>{
 let room,host=false,uid=id(),busy=false
 c.alive=true
 c.on('pong',()=>c.alive=true)
 c.on('message',async raw=>{
  try{
   const m=JSON.parse(raw)
   if(!room){
    if(busy)return
    busy=true
    host=m.type==='create'
    if(host){
     if(rooms.size>=100)throw Error('capacity')
     room={id:id(),host:c,peers:new Map(),relay:sfu&&m.relay===true}
     rooms.set(room.id,room)
    }else{
     room=rooms.get(m.id)
     if(!room||room.peers.size>=(room.relay?50:3)){
      room=null;send(c,{type:'error',text:'Room closed or full'});return c.close()
     }
     room.peers.set(uid,c)
    }
    const ready={type:'ready',id:room.id,relay:room.relay,available:sfu,ice:JSON.parse(ICE_SERVERS)}
    if(room.relay){
     const token=new AccessToken(LIVEKIT_API_KEY,LIVEKIT_API_SECRET,{identity:uid,ttl:'10m'})
     token.addGrant({roomJoin:true,room:room.id,canPublish:host,canSubscribe:!host,canPublishData:false})
     Object.assign(ready,{url:LIVEKIT_URL,token:await token.toJwt()})
    }
    send(c,ready)
    if(!host)send(room.host,{type:'join',uid})
   }else if(m.type==='signal'&&!room.relay){
    const dest=host?room.peers.get(m.uid):room.host
    if(dest)send(dest,{type:'signal',uid:host?'host':uid,data:m.data})
   }
  }catch{c.close()}
 })
 c.on('close',()=>{
  if(!room)return
  if(host){rooms.delete(room.id);for(const p of room.peers.values())p.close()}
  else{room.peers.delete(uid);send(room.host,{type:'leave',uid})}
 })
})
setInterval(()=>{for(const c of ws.clients){if(!c.alive)c.terminate();else{c.alive=false;c.ping()}}},20000).unref()
server.listen(+PORT,HOST,()=>console.log('OpenStream listening on '+HOST+':'+PORT))
