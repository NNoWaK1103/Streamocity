import {createHmac,randomBytes} from 'node:crypto'
import {P} from './perms.js'
// Membership and connection setup only. Voice and video travel directly between people.
export function voice(ctx,{ice=[],turn,limit=10}={}){
 const {db,perms}=ctx,rooms=new Map(),parties=new Map()
 const toRoom=(channel,type,data)=>{for(const v of rooms.get(channel)?.values()??[])tell(v.conn,type,data)}
 const view=channel=>[...rooms.get(channel)?.values()??[]].map(({peer,user,muted,deaf,screen,camera})=>({peer,user,muted,deaf,screen,camera}))
 const tell=(c,type,data)=>{if(c.readyState===1)c.send(JSON.stringify({type,data}))}
 const announce=channel=>ctx.gateway.toChannel(channel,'voice',{channel,members:view(channel)})
 function leave(c,reason){
  const v=c.voice;if(!v)return
  c.voice=null
  const room=rooms.get(v.channel);room?.delete(v.peer);if(room&&!room.size){rooms.delete(v.channel);parties.delete(v.channel)}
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
   if(!others.length&&kind!=='voice')ctx.onRing?.(channel,c.user)
   tell(c,'voice:ready',{channel,peer:v.peer,peers:others,ice:servers(),party:parties.get(channel)??null,now:Date.now()})
   announce(channel)
  },
  'voice:leave'(c){leave(c)},
  // Watch together: the server keeps one shared position. Nobody's video passes through it.
  'party:ping'(c,d){if(Number.isFinite(d.t))tell(c,'party:pong',{t:d.t,now:Date.now()})},
  'party:start'(c,d){
   if(!c.voice||!(perms.channel(c.user,c.voice.channel)&P.STREAM))return
   if(typeof d.name!=='string'||!Number.isFinite(d.duration)||d.duration<=0||d.duration>172800||!Number.isSafeInteger(d.size)||d.size<0)return
   const p={id:randomBytes(6).toString('base64url'),name:d.name.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,160)||'Video',size:d.size,duration:d.duration,owner:c.user,by:c.user,position:0,playing:false,at:Date.now()}
   parties.set(c.voice.channel,p);toRoom(c.voice.channel,'party',{party:p,now:Date.now()})
  },
  // What the film is, by content. Only the person who brought it can say so, and only once.
  'party:print'(c,d){
   const p=c.voice&&parties.get(c.voice.channel)
   if(!p||d.id!==p.id||c.user!==p.owner||p.print||typeof d.print!=='string'||!/^[0-9a-f]{64}-\d{1,16}$/.test(d.print)||!d.print.endsWith('-'+p.size))return
   p.print=d.print;toRoom(c.voice.channel,'party',{party:p,now:Date.now()})
  },
  'party:move'(c,d){
   const p=c.voice&&parties.get(c.voice.channel)
   if(!p||d.id!==p.id||!Number.isFinite(d.position)||typeof d.playing!=='boolean')return
   Object.assign(p,{position:Math.min(p.duration,Math.max(0,d.position)),playing:d.playing,at:Date.now(),by:c.user})
   toRoom(c.voice.channel,'party',{party:p,now:Date.now()})
  },
  'party:stop'(c){if(c.voice&&parties.delete(c.voice.channel))toRoom(c.voice.channel,'party',{party:null,now:Date.now()})},
  // Only the name of a sound travels. Each person plays their own copy.
  'sound:play'(c,d){
   if(!c.voice||!Number.isSafeInteger(d.sound)||!(perms.channel(c.user,c.voice.channel)&P.CONNECT)||Date.now()-(c.sounded??0)<1000)return
   const x=db.get('select s.name,s.file_id file from sounds s join channels c on c.server_id=s.server_id where s.id=? and c.id=?',d.sound,c.voice.channel);if(!x)return
   c.sounded=Date.now();toRoom(c.voice.channel,'sound',{...x,user:c.user})
  },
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
