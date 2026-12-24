import {WebSocketServer} from 'ws'
import {P} from './perms.js'
export function gateway({db,perms,snapshot,onMessage,onOffline,beforeSync,every=25000}){
 const wss=new WebSocketServer({noServer:true,maxPayload:128*1024,perMessageDeflate:{threshold:2048,serverNoContextTakeover:true,clientNoContextTakeover:true,concurrencyLimit:4}}),users=new Map()
 let closed=false
 const online=user=>users.has(user),unseen=new Set(),visible=user=>users.has(user)&&!unseen.has(user)
 function push(c,raw){
  if(c.readyState!==1)return
  // A stalled client reconnects and resyncs instead of growing server memory.
  if(c.bufferedAmount>4*1024*1024)return c.terminate()
  c.send(raw)
 }
 const raw=(type,data)=>JSON.stringify({type,data})
 const toUsers=(ids,type,data)=>{const body=raw(type,data);for(const id of new Set(ids))for(const c of users.get(id)??[])push(c,body)}
 const membersOf=server=>db.all('select user_id from members where server_id=?',server).map(r=>r.user_id)
 const audience=channel=>[...users.keys()].filter(u=>perms.channel(u,channel)&P.VIEW)
 const peersOf=user=>db.all('select distinct b.user_id id from members a join members b on a.server_id=b.server_id where a.user_id=?1 union select b.user_id from recipients a join recipients b on a.channel_id=b.channel_id where a.user_id=?1 union select other_id from relations where user_id=?1 and kind=\'friend\'',user).map(r=>r.id)
 const stale=new Set();let syncing=false
 function refresh(){
  if(closed)return
  const until=Date.now()+8
  for(const id of stale){
   stale.delete(id)
   const set=users.get(id);if(set?.size){const body=raw('sync',snapshot(id));for(const c of set)push(c,body)}
   if(Date.now()>=until)break
  }
  if(stale.size)setImmediate(refresh);else syncing=false
 }
 const api={
  wss,online,visible,hidden:(user,on)=>on?unseen.add(user):unseen.delete(user),connections:user=>[...users.get(user)??[]],toUsers,audience,membersOf,peersOf,
  toChannel:(channel,type,data)=>toUsers(audience(channel),type,data),
  toServer:(server,type,data)=>toUsers(membersOf(server),type,data),
  // Structure changed: each person gets a fresh view limited to what they may see.
  // Views are built in short slices, so a large server never blocks everyone's messages.
  resync(ids){beforeSync?.();for(const id of ids)if(users.has(id))stale.add(id);if(!syncing&&stale.size){syncing=true;setImmediate(refresh)}},
  drop(user,hash){for(const c of [...users.get(user)??[]])if(!hash||c.session===hash)c.close(4001,'Signed out')},
  accept(req,socket,head,session){
   wss.handleUpgrade(req,socket,head,c=>{
    c.user=session.user;c.session=session.hash;c.alive=true;c.budget=60
    const first=!online(c.user)
    if(first){users.set(c.user,new Set());if(db.get('select status from users where id=?',c.user).status==='invisible')unseen.add(c.user)}
    users.get(c.user).add(c)
    c.on('pong',()=>c.alive=true)
    c.on('error',()=>c.terminate())
    c.on('message',data=>{
     if(--c.budget<0)return c.close(4008,'Too many messages')
     try{onMessage?.(c,JSON.parse(data))}catch{c.close(4000,'Bad message')}
    })
    c.on('close',()=>{
     if(closed)return // The database may already be shut.
     const set=users.get(c.user);set?.delete(c)
     onOffline?.(c)
     if(set&&!set.size){users.delete(c.user);if(!unseen.delete(c.user))toUsers(peersOf(c.user),'presence',{user:c.user,online:false})}
    })
    push(c,raw('ready',snapshot(c.user)));push(c,raw('beat',every))
    if(first&&visible(c.user))toUsers(peersOf(c.user).filter(u=>u!==c.user),'presence',{user:c.user,online:true})
   })
  },
  close(){closed=true;clearInterval(beat);clearInterval(topUp);for(const c of wss.clients)c.terminate();wss.close()}
 }
 // Pages cannot see pings, so they also get a small message. When those stop, the page knows its connection died.
 const beat=setInterval(()=>{for(const c of wss.clients){if(!c.alive)c.terminate();else{c.alive=false;c.ping();push(c,raw('beat',every))}}},every)
 const topUp=setInterval(()=>{for(const c of wss.clients)c.budget=Math.min(240,c.budget+60)},1000)
 beat.unref();topUp.unref()
 return api
}
