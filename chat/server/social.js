import {need,text,int} from './errors.js'
import {P,ALL} from './perms.js'
import {publicUser} from './api.js'
const CHANNEL_BITS=P.VIEW|P.SEND|P.MANAGE_MESSAGES|P.CONNECT|P.STREAM|P.MENTION_ALL|P.ATTACH
export function social(ctx){
 const {db,perms,route,limits,getUser}=ctx
 // --- Friends and blocks. One row per side: friend, in (they asked), out (I asked) or block.
 const relation=(a,b)=>db.get('select kind from relations where user_id=? and other_id=?',a,b)?.kind
 const relate=(a,b,kind)=>kind?db.run('insert into relations values(?,?,?) on conflict do update set kind=excluded.kind',a,b,kind):db.run('delete from relations where user_id=? and other_id=?',a,b)
 const blocked=(a,b)=>relation(a,b)==='block'||relation(b,a)==='block'
 ctx.blocked=blocked
 ctx.extend.push((user,out)=>{
  const relations=db.all('select other_id id,kind from relations where user_id=?',user),known=new Set(out.users.map(u=>u.id))
  for(const r of relations)if(!known.has(r.id)){out.users.push(getUser(r.id));if(r.kind==='friend'&&ctx.gateway.visible(r.id))out.online.push(r.id)}
  const {dms,requests}=db.get('select dms,requests from users where id=?',user)
  return {relations,privacy:{dms:!!dms,requests:!!requests}}
 })
 const other=(user,id)=>{need(id!==user&&getUser(id),404,'User not found');return id}
 const refresh=(...ids)=>{perms.clear();ctx.gateway.resync(ids)}
 route('POST','/friends',({user,body})=>{
  limits.take('friend:'+user,20,600)
  const name=text(body.username,'Username',{max:33}).replace(/^@/,''),id=db.get('select id from users where username=?',name)?.id
  need(id,404,'Nobody here uses that username')
  other(user,id)
  need(relation(user,id)!=='block',400,'Unblock them first')
  need(relation(user,id)!=='friend',400,'You are already friends')
  // A blocked sender is not told about the block.
  if(relation(id,user)==='block')return {body:{state:'out'}}
  const match=relation(user,id)==='in';need(match||db.get('select requests from users where id=?',id).requests,403,'This person does not accept friend requests')
  db.tx(()=>{relate(user,id,match?'friend':'out');relate(id,user,match?'friend':'in')})
  refresh(user,id);return {body:{state:match?'friend':'out'}}
 })
 route('PUT','/me/privacy',({user,body})=>{
  for(const k of ['dms','requests'])if(body[k]!==undefined){need(typeof body[k]==='boolean',400,'That setting is not valid');db.run(`update users set ${k}=? where id=?`,+body[k],user)}
  ctx.gateway.resync([user]);return {body:{}}
 })
 route('PUT','/friends/:user',({user,p})=>{
  need(relation(user,p.user)==='in',404,'That request is no longer open')
  db.tx(()=>{relate(user,p.user,'friend');relate(p.user,user,'friend')})
  refresh(user,p.user);return {body:{}}
 })
 const drop=(user,id)=>{if(relation(user,id)!=='block')relate(user,id);if(relation(id,user)!=='block')relate(id,user)}
 route('DELETE','/friends/:user',({user,p})=>{db.tx(()=>drop(user,p.user));refresh(user,p.user);return {body:{}}})
 route('PUT','/blocks/:user',({user,p})=>{other(user,p.user);db.tx(()=>{drop(user,p.user);relate(user,p.user,'block')});refresh(user,p.user);return {body:{}}})
 route('DELETE','/blocks/:user',({user,p})=>{if(relation(user,p.user)==='block')relate(user,p.user);refresh(user,p.user);return {body:{}}})

 // --- Direct and group conversations
 const recipients=c=>db.all('select user_id id from recipients where channel_id=?',c).map(r=>r.id)
 const reachable=(user,id)=>{
  other(user,id)
  need(!blocked(user,id)&&(relation(user,id)==='friend'||db.get('select 1 from members a join members b on a.server_id=b.server_id where a.user_id=? and b.user_id=?',user,id)),403,'You can only message friends and people who share a server with you')
  need(relation(user,id)==='friend'||db.get('select dms from users where id=?',id).dms,403,`${getUser(id).display} only accepts messages from friends`)
 }
 route('POST','/dms',({user,body})=>{
  limits.take('dm:'+user,20,600)
  need(Array.isArray(body.users),400,'Choose who to message')
  const ids=[...new Set(body.users.map(u=>int(u,'User')))]
  need(ids.length>0&&ids.length<10,400,'Choose between 1 and 9 people')
  if(ids.length===1){
   const old=db.get("select c.id from channels c join recipients a on a.channel_id=c.id and a.user_id=? join recipients b on b.channel_id=c.id and b.user_id=? where c.kind='dm'",user,ids[0])
   if(old)return {body:{id:old.id}}
  }
  for(const id of ids)reachable(user,id)
  const id=db.id()
  db.tx(()=>{db.run('insert into channels(id,kind,name) values(?,?,?)',id,ids.length>1?'group':'dm',ids.length>1&&body.name?text(body.name,'Name',{max:60}):'');for(const u of [user,...ids])db.run('insert into recipients values(?,?)',id,u)})
  perms.clear();refresh(user,...ids);return {status:201,body:{id}}
 })
 const group=(user,id)=>{perms.needChannel(user,id);need(db.get('select kind from channels where id=?',id).kind==='group',400,'This is not a group')}
 route('PATCH','/groups/:channel',({user,p,body})=>{group(user,p.channel);db.run('update channels set name=? where id=?',text(body.name??'','Name',{min:0,max:60}),p.channel);refresh(...recipients(p.channel));return {body:{}}})
 route('PUT','/groups/:channel/:user',({user,p})=>{
  group(user,p.channel);reachable(user,p.user)
  need(recipients(p.channel).length<10,400,'A group can have at most 10 people')
  db.run('insert or ignore into recipients values(?,?)',p.channel,p.user)
  perms.clear();refresh(...recipients(p.channel));return {body:{}}
 })
 route('DELETE','/groups/:channel',({user,p})=>{
  group(user,p.channel)
  db.run('delete from recipients where channel_id=? and user_id=?',p.channel,user)
  const left=recipients(p.channel)
  if(!left.length){for(const f of ctx.onChannelDelete)f(p.channel);db.run('delete from channels where id=?',p.channel)}
  perms.clear();for(const f of ctx.onLeave)f(user);refresh(user,...left);return {body:{}}
 })

 // --- Roles. Nobody can touch a role at or above their own, or hand out a permission they lack.
 const audit=(server,user,action,detail='')=>db.run('insert into audit(server_id,user_id,action,detail,time) values(?,?,?,?,?)',server,user,action,String(detail).slice(0,300),Date.now())
 ctx.audit=audit
 const lower=(user,role)=>need(role.position<perms.rank(user,role.server_id),403,'That role is not below yours')
 function roleFor(user,id){
  const r=db.get('select * from roles where id=?',id)
  need(r&&perms.server(user,r.server_id),404,'Role not found')
  perms.needServer(user,r.server_id,P.MANAGE_ROLES);lower(user,r)
  return r
 }
 const grant=(user,server,old,next)=>need(!((old^next)&~perms.server(user,server)),403,'You cannot change permissions you do not have')
 const color=v=>{if(v==='')return v;need(typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v),400,'Color is not valid');return v.toLowerCase()}
 const done=server=>{perms.clear();ctx.joined(server);return {body:{}}}
 route('POST','/servers/:server/roles',({user,p,body})=>{
  perms.needServer(user,p.server,P.MANAGE_ROLES)
  need(db.get('select count(*) n from roles where server_id=?',p.server).n<50,400,'A server can have at most 50 roles')
  const id=db.id(),name=text(body.name,'Role name',{max:40})
  db.tx(()=>{
   db.run('update roles set position=position+1 where server_id=? and everyone=0',p.server)
   db.run('insert into roles(id,server_id,name,color,position,perms) values(?,?,?,?,1,0)',id,p.server,name,color(body.color??''))
   audit(p.server,user,'created the role',name)
  })
  done(p.server);return {status:201,body:{id}}
 })
 route('PATCH','/roles/:role',({user,p,body})=>{
  const r=roleFor(user,p.role),bits=body.perms===undefined?r.perms:int(body.perms,'Permissions',{max:ALL})
  grant(user,r.server_id,r.perms,bits)
  need(!r.everyone||body.name===undefined||body.name===r.name,400,'This role cannot be renamed')
  db.run('update roles set name=?,color=?,perms=? where id=?',body.name===undefined?r.name:text(body.name,'Role name',{max:40}),r.everyone||body.color===undefined?r.color:color(body.color),bits,r.id)
  audit(r.server_id,user,'changed the role',r.name)
  return done(r.server_id)
 })
 route('POST','/roles/:role/move',({user,p,body})=>{
  const r=roleFor(user,p.role);need(!r.everyone,400,'This role stays at the bottom')
  const n=db.get(body.up===true?'select * from roles where server_id=? and everyone=0 and position>? order by position limit 1':'select * from roles where server_id=? and everyone=0 and position<? order by position desc limit 1',r.server_id,r.position)
  if(!n)return {body:{}}
  lower(user,n)
  db.tx(()=>{db.run('update roles set position=? where id=?',n.position,r.id);db.run('update roles set position=? where id=?',r.position,n.id)})
  return done(r.server_id)
 })
 route('DELETE','/roles/:role',({user,p})=>{
  const r=roleFor(user,p.role);need(!r.everyone,400,'This role cannot be deleted')
  db.run('delete from roles where id=?',r.id);audit(r.server_id,user,'deleted the role',r.name)
  return done(r.server_id)
 })
 const assign=on=>({user,p})=>{
  const r=roleFor(user,p.role);need(!r.everyone,400,'Everyone already has this role')
  need(r.server_id===p.server&&perms.server(p.user,p.server),404,'Member not found')
  if(on)grant(user,p.server,0,r.perms)
  if(on)db.run('insert or ignore into member_roles values(?,?,?)',r.id,p.server,p.user)
  else db.run('delete from member_roles where role_id=? and user_id=?',r.id,p.user)
  audit(p.server,user,on?'gave a role':'removed a role',`${r.name} · ${getUser(p.user).display}`)
  return done(p.server)
 }
 route('PUT','/servers/:server/members/:user/roles/:role',assign(true))
 route('DELETE','/servers/:server/members/:user/roles/:role',assign(false))
 route('GET','/channels/:channel/overrides',({user,p})=>{const c=ctx.serverChannel(user,p.channel,P.MANAGE_CHANNELS);return {body:{overrides:db.all('select role_id role,allow,deny from channel_overrides where channel_id=?',c.id)}}})
 route('PUT','/channels/:channel/overrides/:role',({user,p,body})=>{
  const c=ctx.serverChannel(user,p.channel,P.MANAGE_CHANNELS),r=roleFor(user,p.role)
  need(!c.thread_of,400,'A thread uses the permissions of its channel')
  need(r.server_id===c.server_id,404,'Role not found')
  const allow=int(body.allow,'Permissions',{max:ALL}),deny=int(body.deny,'Permissions',{max:ALL}),old=db.get('select allow,deny from channel_overrides where channel_id=? and role_id=?',c.id,r.id)??{allow:0,deny:0}
  need(!((allow|deny)&~CHANNEL_BITS)&&!(allow&deny),400,'Permissions are not valid')
  grant(user,c.server_id,old.allow,allow);grant(user,c.server_id,old.deny,deny)
  if(allow|deny)db.run('insert into channel_overrides values(?,?,?,?) on conflict do update set allow=excluded.allow,deny=excluded.deny',c.id,r.id,allow,deny)
  else db.run('delete from channel_overrides where channel_id=? and role_id=?',c.id,r.id)
  audit(c.server_id,user,'changed permissions in',c.name)
  return done(c.server_id)
 })

 // --- Moderation
 const target=(user,server,id,bit)=>{
  perms.needServer(user,server,bit)
  need(id!==user,400,'You cannot do that to yourself')
  need(perms.rank(id,server)<perms.rank(user,server),403,'That person is not below you')
 }
 route('DELETE','/servers/:server/members/:user',({user,p})=>{
  target(user,p.server,p.user,P.KICK);need(perms.server(p.user,p.server),404,'Member not found')
  audit(p.server,user,'removed',getUser(p.user).display);ctx.remove(p.user,p.server);return {body:{}}
 })
 // Everyone may name themselves. Naming others needs the right to moderate them.
 route('PUT','/servers/:server/members/:user/nick',({user,p,body})=>{
  if(p.user===user)perms.needServer(user,p.server,0);else target(user,p.server,p.user,P.KICK)
  need(perms.server(p.user,p.server),404,'Member not found');limits.take('nick:'+user,20,600)
  const nick=text(body.nick??'','Nickname',{min:0,max:32})||null;db.run('update members set nick=? where server_id=? and user_id=?',nick,p.server,p.user)
  if(p.user!==user)audit(p.server,user,nick?'gave a nickname to':'cleared the nickname of',getUser(p.user).display)
  perms.clear();ctx.joined(p.server);return {body:{}}
 })
 route('PUT','/servers/:server/owner',async({user,p,body})=>{
  const owns=()=>db.get('select owner_id from servers where id=?',p.server)?.owner_id===user
  perms.needServer(user,p.server,0);need(owns(),403,'Only the owner can do that')
  limits.take('password:'+user,5,300);await ctx.auth.confirm(user,body.password)
  const to=int(body.user,'Person')
  // Checking the password takes a moment, so everything else is checked after it.
  need(owns(),403,'Only the owner can do that');need(to!==user,400,'You already own this server');need(perms.server(to,p.server),404,'Member not found')
  db.run('update servers set owner_id=? where id=?',to,p.server);db.run('delete from timeouts where server_id=? and user_id=?',p.server,to)
  audit(p.server,user,'handed the server to',getUser(to).display);perms.clear();ctx.joined(p.server);return {body:{}}
 })
 // --- Timeouts. One timer waits for whichever ends next, and gives those people their access back.
 let timer
 const wake=()=>{
  clearTimeout(timer);if(ctx.closed)return
  const over=db.all('select server_id,user_id from timeouts where until<=?',Date.now())
  if(over.length){db.run('delete from timeouts where until<=?',Date.now());perms.clear();for(const s of new Set(over.map(o=>o.server_id)))ctx.joined(s)}
  const next=db.get('select min(until) t from timeouts').t
  if(next){timer=setTimeout(wake,Math.min(Math.max(20,next-Date.now()),3600000));timer.unref()}
 }
 setImmediate(wake)
 ctx.extend.push((user,out)=>{for(const s of out.servers){s.timeout=perms.timeout(user,s.id)||undefined;if(s.perms&P.KICK)s.timeouts=perms.memo('timeouts'+s.id,()=>Object.fromEntries(db.all('select user_id,until from timeouts where server_id=?',s.id).map(t=>[t.user_id,t.until])))}return {}})
 route('PUT','/servers/:server/members/:user/timeout',({user,p,body})=>{
  target(user,p.server,p.user,P.KICK);need(perms.server(p.user,p.server),404,'Member not found')
  need(!(perms.server(p.user,p.server)&P.ADMIN),400,'Administrators cannot be timed out')
  const minutes=int(body.minutes,'Length',{min:1,max:40320})
  db.run('insert into timeouts values(?,?,?) on conflict do update set until=excluded.until',p.server,p.user,Date.now()+minutes*60000)
  audit(p.server,user,'timed out',`${getUser(p.user).display} · ${minutes<60?minutes+' min':minutes<1440?Math.round(minutes/60)+' h':Math.round(minutes/1440)+' d'}`)
  done(p.server);wake();return {body:{}}
 })
 route('DELETE','/servers/:server/members/:user/timeout',({user,p})=>{
  target(user,p.server,p.user,P.KICK)
  if(db.run('delete from timeouts where server_id=? and user_id=?',p.server,p.user).changes){audit(p.server,user,'ended the timeout of',getUser(p.user)?.display);done(p.server)}
  return {body:{}}
 })
 route('PUT','/servers/:server/bans/:user',({user,p,body})=>{
  target(user,p.server,p.user,P.BAN)
  // Leaving first must not be a way around a ban, so the person does not have to be a member.
  need(getUser(p.user)&&!getUser(p.user).bot,404,'User not found')
  const reason=text(body.reason??'','Reason',{min:0,max:200})
  db.tx(()=>{db.run('insert or replace into bans values(?,?,?)',p.server,p.user,reason);db.run('delete from invites where server_id=? and creator_id=?',p.server,p.user);audit(p.server,user,'banned',getUser(p.user).display+(reason?' · '+reason:''))})
  ctx.remove(p.user,p.server);return {body:{}}
 })
 route('DELETE','/servers/:server/bans/:user',({user,p})=>{
  perms.needServer(user,p.server,P.BAN)
  if(db.run('delete from bans where server_id=? and user_id=?',p.server,p.user).changes)audit(p.server,user,'unbanned',getUser(p.user).display)
  return {body:{}}
 })
 route('GET','/servers/:server/bans',({user,p})=>{perms.needServer(user,p.server,P.BAN);return {body:{bans:db.all(`select ${publicUser},reason from bans join users on id=user_id where server_id=?`,p.server)}}})
 // --- Invites. People manage their own, and server managers manage all of them.
 route('GET','/servers/:server/invites',({user,p})=>{
  const all=perms.needServer(user,p.server,0)&P.MANAGE_SERVER
  return {body:{invites:db.all('select code,creator_id creator,u.display who,expires,max_uses max,uses,channel_id channel from invites join users u on u.id=creator_id where server_id=? and (expires is null or expires>?) and (max_uses is null or uses<max_uses) and (?=1 or creator_id=?)',p.server,Date.now(),all?1:0,user)}}
 })
 route('DELETE','/servers/:server/invites/:code',({user,p})=>{
  const all=perms.needServer(user,p.server,0)&P.MANAGE_SERVER
  need(db.run('delete from invites where server_id=? and code=? and (?=1 or creator_id=?)',p.server,p.code,all?1:0,user).changes,404,'Invite not found');return {body:{}}
 })
 // --- Deleting an account keeps conversations readable but removes the person from them.
 route('DELETE','/me',async({user,body})=>{
  limits.take('password:'+user,5,300)
  await ctx.auth.confirm(user,body.password)
  need(!db.get('select 1 from servers where owner_id=?',user),400,'Delete the servers you own first, or hand them to someone else')
  const near=ctx.gateway.peersOf(user),old=db.all("select id from files where user_id=? and (kind='avatar' or kind='attachment' and message_id is null)",user)
  db.tx(()=>{
   for(const t of ['sessions','members','recipients','reads','mentions','reactions','notify','votes','going','totp','recovery','saved','keys'])db.run(`delete from ${t} where user_id=?`,user)
   db.run('delete from webhooks where created_by=?',user)
   db.run('delete from relations where user_id=?1 or other_id=?1',user);db.run('delete from invites where creator_id=?',user)
   for(const f of old)db.run('delete from files where id=?',f.id)
   db.run("update users set username=?,display='Deleted user',bio='',note='',status='online',avatar=null,password='deleted' where id=?",'deleted_'+user.toString(36),user)
  })
  ctx.eraseFiles(old)
  ctx.gateway.drop(user);refresh(...near);return {token:'',body:{}}
 })
 route('GET','/servers/:server/audit',({user,p})=>{perms.needServer(user,p.server,P.MANAGE_SERVER);return {body:{entries:db.all('select u.display who,action,detail,time from audit join users u on u.id=user_id where server_id=? order by audit.id desc limit 100',p.server)}}})
}
