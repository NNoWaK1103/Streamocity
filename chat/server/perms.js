import {need} from './errors.js'
export const P={VIEW:1,SEND:2,MANAGE_MESSAGES:4,MANAGE_CHANNELS:8,MANAGE_SERVER:16,MANAGE_ROLES:32,KICK:64,BAN:128,INVITE:256,CONNECT:512,STREAM:1024,MENTION_ALL:2048,ADMIN:4096,ATTACH:8192}
export const ALL=Object.values(P).reduce((a,b)=>a|b,0)
export const DEFAULT=P.VIEW|P.SEND|P.INVITE|P.CONNECT|P.STREAM|P.ATTACH
const DIRECT=P.VIEW|P.SEND|P.CONNECT|P.STREAM|P.ATTACH
export function permissions(db){
 const cache=new Map()
 const memo=(key,fn)=>{let v=cache.get(key);if(v===undefined){if(cache.size>50000)cache.clear();cache.set(key,v=fn())}return v}
 const roleIds=(user,server)=>memo(`r${user}:${server}`,()=>db.all('select id,perms,position from roles where server_id=? and (everyone=1 or id in(select role_id from member_roles where server_id=? and user_id=?))',server,server,user))
 const inServer=(user,server)=>memo(`s${user}:${server}`,()=>{
  const s=db.get('select owner_id from servers s join members m on m.server_id=s.id where s.id=? and m.user_id=?',server,user)
  if(!s)return 0
  if(s.owner_id===user)return ALL
  const bits=roleIds(user,server).reduce((a,r)=>a|r.perms,0)
  return bits&P.ADMIN?ALL:bits
 })
 const inChannel=(user,channel)=>memo(`c${user}:${channel}`,()=>{
  const c=db.get('select id,server_id,kind,parent_id,thread_of from channels where id=?',channel)
  if(!c)return 0
  if(!c.server_id){
   if(!db.get('select 1 from recipients where channel_id=? and user_id=?',channel,user))return 0
   // A block in either direction leaves the history readable and stops everything else.
   const blocked=c.kind==='dm'&&db.get("select 1 from recipients r join relations x on x.kind='block' and ((x.user_id=?1 and x.other_id=r.user_id) or (x.user_id=r.user_id and x.other_id=?1)) where r.channel_id=?2 and r.user_id<>?1",user,channel)
   return blocked?P.VIEW:DIRECT
  }
  // A thread has exactly the access of its channel, and none without one.
  if(c.thread_of)return c.parent_id?inChannel(user,c.parent_id):0
  const base=inServer(user,c.server_id)
  if(!base||base===ALL)return base
  const mine=new Map(roleIds(user,c.server_id).map(r=>[r.id,r]))
  const everyone=db.get('select id from roles where server_id=? and everyone=1',c.server_id).id
  let bits=base,allow=0,deny=0
  for(const o of db.all('select role_id,allow,deny from channel_overrides where channel_id=?',channel)){
   if(o.role_id===everyone)bits=bits&~o.deny|o.allow
   else if(mine.has(o.role_id)){allow|=o.allow;deny|=o.deny}
  }
  bits=bits&~deny|allow
  // Without view access nothing else in the channel applies.
  return bits&P.VIEW?bits:0
 })
 // Whether somebody who just joined, without any role, would see this channel.
 const newcomer=id=>{
  const c=db.get("select server_id from channels where id=? and kind in('text','voice') and thread_of is null",id);if(!c?.server_id)return false
  const r=db.get('select r.perms,o.allow,o.deny from roles r left join channel_overrides o on o.role_id=r.id and o.channel_id=? where r.server_id=? and r.everyone=1',id,c.server_id)
  return !!(r.perms&P.ADMIN||(r.perms&~(r.deny??0)|(r.allow??0))&P.VIEW)
 }
 // A timeout leaves reading only. It is checked on every call, so it ends on time whatever is cached.
 const until=(user,server)=>memo(`t${user}:${server}`,()=>db.get('select until from timeouts where server_id=? and user_id=?',server,user)?.until??0)
 const calm=(user,server,bits)=>bits&&bits!==ALL&&until(user,server)>Date.now()?bits&P.VIEW:bits
 const home=channel=>memo('h'+channel,()=>db.get('select server_id from channels where id=?',channel)?.server_id??0)
 const server=(user,id)=>calm(user,id,inServer(user,id)),channel=(user,id)=>{const b=inChannel(user,id),s=b&&home(id);return s?calm(user,s,b):b}
 return {
  clear:()=>cache.clear(),memo,server,channel,newcomer,timeout:(user,server)=>{const t=until(user,server);return t>Date.now()?t:0},
  // Highest role position. Owners outrank everyone.
  rank:(user,server)=>db.get('select 1 from servers where id=? and owner_id=?',server,user)?Infinity:Math.max(0,...roleIds(user,server).map(r=>r.position)),
  needServer(user,server,bit){const b=calm(user,server,inServer(user,server));need(inServer(user,server),404,'Server not found');need((b&bit)===bit,403,'You do not have permission to do that');return b},
  // Hidden channels answer exactly like missing ones.
  needChannel(user,id,bit=P.VIEW){const b=channel(user,id);need(b&P.VIEW,404,'Channel not found');need((b&bit)===bit,403,'You do not have permission to do that');return b}
 }
}
