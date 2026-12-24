import {createHmac,randomBytes} from 'node:crypto'
import {P} from './perms.js'
// Membership and connection setup only. Voice and video travel directly between people.
export function voice(ctx,{ice=[],turn,limit=10}={}){
 const {db,perms}=ctx,rooms=new Map()
 const view=channel=>[...rooms.get(channel)?.values()??[]].map(({peer,user,muted,deaf,screen,camera})=>({peer,user,muted,deaf,screen,camera}))
 const tell=(c,type,data)=>{if(c.readyState===1)c.send(JSON.stringify({type,data}))}
 const announce=channel=>ctx.gateway.toChannel(channel,'voice',{channel,members:view(channel)})
 function leave(c,reason){
  const v=c.voice;if(!v)return
  c.voice=null
  const room=rooms.get(v.channel);room?.delete(v.peer);if(room&&!room.size)rooms.delete(v.channel)
  if(reason)tell(c,'voice:left',{reason})
  announce(v.channel)
 }
 function servers(){
  if(!turn?.urls?.length)return ice
  // Short-lived credentials in coturn's shared-secret format.
  const username=Math.floor(Date.now()/1000)+43200+':'+randomBytes(6).toString('hex')
  return [...ice,{urls:turn.urls,username,credential:createHmac('sha1',turn.secret).update(username).digest('base64')}]
 }
 const flags=(v,d,bits)=>{for(const k of ['muted','deaf'])if(typeof d[k]==='boolean')v[k]=d[k];for(const k of ['screen','camera'])if(typeof d[k]==='boolean')v[k]=d[k]&&!!(bits&P.STREAM)}
 const actions={
  'voice:join'(c,d){
   const channel=d.channel,bits=Number.isSafeInteger(channel)?perms.channel(c.user,channel):0
   const kind=bits&&db.get('select kind from channels where id=?',channel).kind
   if(!(bits&P.CONNECT)||!['voice','dm','group'].includes(kind))return tell(c,'voice:left',{reason:'You cannot join this voice channel'})
   leave(c)
   for(const other of ctx.gateway.connections(c.user))leave(other,'You joined voice somewhere else')
   if(!rooms.has(channel))rooms.set(channel,new Map())
   const room=rooms.get(channel)
   if(room.size>=limit){return tell(c,'voice:left',{reason:`This voice channel is full (${limit} people)`})}
   const v={peer:randomBytes(9).toString('base64url'),user:c.user,channel,conn:c,muted:false,deaf:false,screen:false,camera:false}
   flags(v,d,bits)
   const others=view(channel)
   room.set(v.peer,v);c.voice=v
   tell(c,'voice:ready',{channel,peer:v.peer,peers:others,ice:servers()})
   announce(channel)
  },
  'voice:leave'(c){leave(c)},
  'voice:state'(c,d){if(!c.voice)return;flags(c.voice,d,perms.channel(c.user,c.voice.channel));announce(c.voice.channel)},
  'voice:signal'(c,d){
   const to=c.voice&&rooms.get(c.voice.channel)?.get(d.to)
   if(to&&to!==c.voice&&d.data&&typeof d.data==='object')tell(to.conn,'voice:signal',{from:c.voice.peer,data:d.data})
  }
 }
 // Runs after every structural change, so lost access ends a call at once.
 function sweep(){
  for(const [channel,room] of [...rooms])for(const v of [...room.values()]){
   const bits=perms.channel(v.user,channel)
   if(!(bits&P.CONNECT))leave(v.conn,'You no longer have access to this voice channel')
   else if(!(bits&P.STREAM)&&(v.screen||v.camera)){v.screen=v.camera=false;announce(channel)}
  }
 }
 ctx.extend.push((_,out)=>({voice:Object.fromEntries(out.channels.filter(c=>rooms.has(c.id)).map(c=>[c.id,view(c.id)]))}))
 return {onMessage:(c,m)=>{if(m&&Object.hasOwn(actions,m.type)&&m.data&&typeof m.data==='object')actions[m.type](c,m.data)},onOffline:c=>leave(c),sweep,rooms}
}
