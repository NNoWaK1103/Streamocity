import {createHash,randomBytes,timingSafeEqual} from 'node:crypto'
import {need,text,int,Fail} from './errors.js'
import {isPrivate,sealed} from './keys.js'
import {P,ALL,DEFAULT} from './perms.js'
import {username,passwordRule,hashPassword} from './auth.js'
export const publicUser="id,username,display,bio,color,avatar,note,case when status='invisible' then 'online' else status end status,case when username like 'hook:%' then 1 end bot"
export function build({db,perms,auth,limits,config}){
 const routes=[]
 const route=(method,path,fn,open=false)=>routes.push({method,open,fn,match:new RegExp('^/api'+path.replace(/:(\w+)/g,(_,n)=>`(?<${n}>[^/]+)`)+'$')})
 const ctx={db,perms,route}
 const getUser=id=>db.get(`select ${publicUser} from users where id=?`,id)
 const marks=n=>Array(n).fill('?').join(',')

 // --- What one person may see
 function snapshot(user){
  const servers=db.all('select s.id,s.name,s.icon,s.owner_id owner from servers s join members m on m.server_id=s.id where m.user_id=? order by m.joined,s.id',user).map(s=>({...s,
   perms:perms.server(user,s.id),
   roles:perms.memo('roles'+s.id,()=>db.all('select id,name,color,position,perms,everyone from roles where server_id=? order by position desc,id',s.id)),
   members:perms.memo('members'+s.id,()=>db.all('select m.user_id id,m.joined,m.nick,(select json_group_array(role_id) from member_roles r where r.server_id=m.server_id and r.user_id=m.user_id) roles from members m where server_id=?',s.id).map(m=>({...m,roles:JSON.parse(m.roles)})))
  }))
  const rows=db.all('select id,server_id server,kind,name,topic,parent_id parent,position,last_message last,thread_of thread,slow from channels where server_id in(select server_id from members where user_id=?1) or id in(select channel_id from recipients where user_id=?1) order by position,id',user)
  const reads=new Map(db.all('select channel_id,message_id from reads where user_id=?',user).map(r=>[r.channel_id,r.message_id]))
  const pings=new Map(db.all('select m.channel_id,count(*) n from mentions m left join reads r on r.user_id=m.user_id and r.channel_id=m.channel_id where m.user_id=? and m.message_id>coalesce(r.message_id,0) group by m.channel_id',user).map(r=>[r.channel_id,r.n]))
  const channels=rows.map(c=>({...c,perms:perms.channel(user,c.id),read:reads.get(c.id)??0,mentions:pings.get(c.id)??0,
   ...(c.server?{}:{recipients:db.all('select user_id from recipients where channel_id=?',c.id).map(r=>r.user_id)})})).filter(c=>c.perms&P.VIEW)
  const people=new Set([user,...servers.flatMap(s=>s.members.map(m=>m.id)),...channels.flatMap(c=>c.recipients??[])])
  const out={me:user,servers,channels,users:db.all(`select ${publicUser} from users where id in(select value from json_each(?))`,JSON.stringify([...people])),online:[...people].filter(id=>ctx.gateway.visible(id)||id===user),status:db.get('select status from users where id=?',user).status}
  for(const extend of ctx.extend)Object.assign(out,extend(user,out))
  return out
 }
 ctx.extend=[]

 // --- Messages
 const shown=r=>r.sealed?{content:'',sealed:r.content}:{content:r.content}
 function hydrate(rows,viewer){
  if(!rows.length)return []
  const ids=rows.map(r=>r.id),reactions=new Map()
  for(const r of db.all(`select message_id,emoji,count(*) count,max(user_id=?) mine from reactions where message_id in(${marks(ids.length)}) group by message_id,emoji order by min(created)`,viewer,...ids)){
   if(!reactions.has(r.message_id))reactions.set(r.message_id,[])
   reactions.get(r.message_id).push({emoji:r.emoji,count:r.count,mine:!!r.mine})
  }
  const replies=[...new Set(rows.map(r=>r.reply_to).filter(Boolean))]
  const quoted=new Map(replies.length?db.all(`select id,channel_id,author_id author,case when sealed then content else substr(content,1,200) end content,sealed from messages where id in(${marks(replies.length)})`,...replies).map(r=>[r.id,r]):[])
  const out=rows.map(r=>{
   const q=quoted.get(r.reply_to)
   return {id:r.id,channel:r.channel_id,author:r.author_id,...shown(r),time:db.time(r.id),edited:r.edited??undefined,pinned:!!r.pinned||undefined,
    reactions:reactions.get(r.id)??[],reply:r.reply_to?{id:r.reply_to,author:q?.author,...(q?shown(q):{})}:undefined}
  })
  for(const f of ctx.decorate)f(out,viewer)
  return out
 }
 ctx.decorate=[]
 const message=id=>db.get('select * from messages where id=?',id)
 function visibleMessage(user,id,bit=P.VIEW){
  const m=message(id)
  need(m,404,'Message not found')
  const bits=perms.channel(user,m.channel_id)
  need(bits&P.VIEW,404,'Message not found')
  need((bits&bit)===bit,403,'You do not have permission to do that')
  return m
 }
 // Anyone who shares the channel may need the author's profile, even after they left.
 const authors=rows=>{const ids=[...new Set(rows.flatMap(m=>[m.author,m.reply?.author]).filter(Boolean))];return ids.length?db.all(`select ${publicUser} from users where id in(${marks(ids.length)})`,...ids):[]}
 function mentioned(content,channel,author){
  const everyone=/(^|\s)@(everyone|here)\b/.test(content)&&(perms.channel(author,channel)&P.MENTION_ALL)
  const names=[...new Set([...content.matchAll(/(?<![\w.@])@([a-z0-9_.]{2,32})/gi)].map(m=>m[1].toLowerCase().replace(/[.]+$/,'')))].slice(0,50)
  const c=db.get('select server_id from channels where id=?',channel)
  const pool=c.server_id?db.all('select u.id,u.username from users u join members m on m.user_id=u.id where m.server_id=?',c.server_id):db.all('select u.id,u.username from users u join recipients r on r.user_id=u.id where r.channel_id=?',channel)
  return pool.filter(u=>u.id!==author&&(!c.server_id||everyone||names.includes(u.username))&&(perms.channel(u.id,channel)&P.VIEW)).map(u=>u.id)
 }
 // Webhooks are not members, so they bring their own fixed permissions.
 function post(user,channel,body,fixed){
  const bits=fixed??perms.needChannel(user,channel,P.VIEW|P.SEND),c=db.get('select kind from channels where id=?',channel)
  need(c.kind!=='category',400,'Pick a channel to send messages in')
  const nonce=body.nonce===undefined?null:text(body.nonce,'Nonce',{max:64})
  // A retry after a dropped connection must not post twice.
  const dup=nonce&&db.get('select * from messages where channel_id=? and author_id=? and nonce=? and id>?',channel,user,nonce,db.id()-600000*4096)
  if(dup)return hydrate([dup],user)[0]
  for(const f of ctx.beforePost)f(user,channel,body,bits)
  const secret=isPrivate(c.kind);need(secret||body.sealed===undefined,400,'Only direct messages are encrypted')
  const content=secret?sealed(body.sealed):text(body.content??'','Message',{min:body.files?.length?0:1,max:4000})
  if(body.reply!==undefined)need(message(int(body.reply,'Reply'))?.channel_id===channel,400,'That message is no longer here')
  // A thread shares the pace of its channel. Moderators are not slowed down.
  const slow=db.get('select coalesce(p.slow,c.slow) n from channels c left join channels p on c.thread_of is not null and p.id=c.parent_id where c.id=?',channel).n
  if(slow&&!(bits&(P.MANAGE_MESSAGES|P.MANAGE_CHANNELS)))limits.take(`slow:${user}:${channel}`,1,slow,n=>`Slow mode is on. Wait ${n<60?n+(n===1?' second':' seconds'):Math.ceil(n/60)+(n<=60?' minute':' minutes')}.`)
  const id=db.id(),targets=body.forward===undefined?mentioned(content,channel,user):[]
  db.tx(()=>{
   db.run('insert into messages(id,channel_id,author_id,content,sealed,reply_to,nonce) values(?,?,?,?,?,?,?)',id,channel,user,content,+secret,body.reply??null,nonce)
   for(const t of targets)db.run('insert into mentions(message_id,user_id,channel_id) values(?,?,?)',id,t,channel)
   db.run('update channels set last_message=? where id=?',id,channel)
   db.run('insert into reads values(?,?,?) on conflict do update set message_id=excluded.message_id',user,channel,id)
   for(const f of ctx.onPost)f(user,channel,id,body)
  })
  const m=hydrate([message(id)],0)[0]
  ctx.gateway.toChannel(channel,'message',{message:m,user:getUser(user),mentions:targets,nonce:nonce??undefined})
  for(const f of ctx.afterPost)f(m,targets)
  return m
 }
 ctx.beforePost=[];ctx.onPost=[];ctx.afterPost=[]

 // --- Accounts
 function invite(code){
  const i=typeof code==='string'?db.get('select * from invites where code=?',code):undefined
  need(i&&(!i.expires||i.expires>Date.now())&&(!i.max_uses||i.uses<i.max_uses),404,'This invite is invalid or has expired')
  return i
 }
 function join(user,i){
  need(!db.get('select 1 from bans where server_id=? and user_id=?',i.server_id,user),403,'You are banned from this server')
  if(db.get('select 1 from members where server_id=? and user_id=?',i.server_id,user))return false
  need(db.get('select count(*) n from members where user_id=?',user).n<100,400,'You have reached the 100 server limit')
  db.run('insert into members(server_id,user_id,joined) values(?,?,?)',i.server_id,user,Date.now())
  db.run('update invites set uses=uses+1 where code=?',i.code)
  // Start caught up: only messages sent after joining count as unread.
  db.run('insert into reads select ?,id,last_message from channels where server_id=? and thread_of is null on conflict do update set message_id=excluded.message_id',user,i.server_id)
  perms.clear()
  return true
 }
 const joined=server=>ctx.gateway.resync(ctx.gateway.membersOf(server))
 const empty=()=>!db.get('select 1 from users')
 route('GET','/setup',()=>({first:empty(),open:config.open,code:!!config.setupCode&&empty()}),true)
 route('POST','/register',async({body,ip,agent})=>{
  limits.take('register:'+ip,10,3600)
  const name=username(body.username),password=passwordRule(body.password),display=text(body.display||name,'Display name',{max:32})
  const setup=typeof body.setup==='string'?body.setup:'',hashed=t=>createHash('sha256').update(t).digest()
  const allowed=()=>{
   if(empty()&&config.setupCode)need(timingSafeEqual(hashed(setup),hashed(config.setupCode)),403,'Enter the setup code that the server printed when it started')
   if(!empty()&&(body.invite||!config.open)){need(body.invite,403,'You need an invite to create an account here');return invite(body.invite)}
  }
  allowed()
  const hash=await hashPassword(password),id=db.id()
  const server=db.tx(()=>{
   const i=allowed() // Checked again: hashing gave other requests time to run.
   need(!db.get('select 1 from users where username=?',name),409,'That username is taken')
   db.run('insert into users(id,username,display,password,color,created) values(?,?,?,?,?,?)',id,name,display,hash,Math.floor(Math.random()*8),Date.now())
   if(i)join(id,i)
   return i&&{server:i.server_id,channel:i.channel_id??undefined}
  })
  if(server)joined(server.server)
  return {status:201,token:auth.issue(id,agent),body:{user:getUser(id),...server}}
 },true)
 route('POST','/login',async({body,ip,agent})=>{
  limits.take('login:'+ip,20,300)
  if(typeof body.username==='string')limits.take('login-name:'+body.username.trim().toLowerCase().slice(0,40),10,300)
  const id=await auth.check(body.username,body.password)
  // The password was right. Ask for the second step without signing in yet.
  if(!ctx.secondStep(id,body.code))return {body:{code:true}}
  return {token:auth.issue(id,agent),body:{user:getUser(id)}}
 },true)
 route('POST','/logout',({user,session})=>{db.run('delete from sessions where hash=?',session);ctx.gateway.drop(user,session);return {token:'',body:{}}})
 route('GET','/me',({user})=>({body:{user:getUser(user)}}))
 route('PATCH','/me',({user,body})=>{
  const old=getUser(user)
  db.run('update users set display=?,bio=?,color=? where id=?',body.display===undefined?old.display:text(body.display,'Display name',{max:32}),body.bio===undefined?old.bio:text(body.bio,'Bio',{min:0,max:300}),body.color===undefined?old.color:int(body.color,'Color',{max:7}),user)
  if(body.note!==undefined)db.run('update users set note=? where id=?',text(body.note,'Status text',{min:0,max:80}),user)
  if(body.status!==undefined){
   need(['online','idle','dnd','invisible'].includes(body.status),400,'Status is not valid')
   const before=ctx.gateway.visible(user);db.run('update users set status=? where id=?',body.status,user);ctx.gateway.hidden(user,body.status==='invisible')
   const after=ctx.gateway.visible(user);if(before!==after)ctx.gateway.toUsers(ctx.gateway.peersOf(user).filter(u=>u!==user),'presence',{user,online:after})
   ctx.gateway.toUsers([user],'status',{status:body.status})
  }
  const now=getUser(user)
  ctx.gateway.toUsers([user,...ctx.gateway.peersOf(user)],'user',now)
  return {body:{user:now}}
 })
 route('POST','/me/password',async({user,body,session})=>{
  limits.take('password:'+user,5,300)
  await auth.confirm(user,body.current)
  const hash=await hashPassword(passwordRule(body.password))
  db.run('update users set password=? where id=?',hash,user)
  // Changing a password signs out every other device.
  const others=db.all('select hash from sessions where user_id=? and hash<>?',user,session)
  for(const s of others){db.run('delete from sessions where hash=?',s.hash);ctx.gateway.drop(user,s.hash)}
  return {body:{signedOut:others.length}}
 })

 // --- Servers and channels
 route('POST','/servers',({user,body})=>{
  limits.take('server:'+user,10,3600)
  const name=text(body.name,'Server name',{max:60}),id=db.id()
  db.tx(()=>{
   db.run('insert into servers(id,name,owner_id) values(?,?,?)',id,name,user)
   db.run('insert into members(server_id,user_id,joined) values(?,?,?)',id,user,Date.now())
   db.run('insert into roles(id,server_id,name,position,perms,everyone) values(?,?,?,0,?,1)',db.id(),id,'everyone',DEFAULT)
   const text=db.id(),voice=db.id()
   const add=(cid,kind,n,parent,pos)=>db.run('insert into channels(id,server_id,kind,name,parent_id,position) values(?,?,?,?,?,?)',cid,id,kind,n,parent,pos)
   add(text,'category','Text channels',null,0);add(voice,'category','Voice channels',null,1)
   add(db.id(),'text','general',text,0);add(db.id(),'voice','Lounge',voice,0)
  })
  perms.clear();ctx.gateway.resync([user])
  return {status:201,body:{id}}
 })
 route('PATCH','/servers/:server',({user,p,body})=>{
  perms.needServer(user,p.server,P.MANAGE_SERVER)
  db.run('update servers set name=? where id=?',text(body.name,'Server name',{max:60}),p.server)
  joined(p.server);return {body:{}}
 })
 route('DELETE','/servers/:server',({user,p})=>{
  perms.needServer(user,p.server,0)
  need(db.get('select owner_id from servers where id=?',p.server).owner_id===user,403,'Only the owner can delete a server')
  const people=ctx.gateway.membersOf(p.server)
  for(const f of ctx.onServerDelete)f(p.server)
  db.run('delete from servers where id=?',p.server)
  perms.clear();ctx.gateway.resync(people);return {body:{}}
 })
 ctx.onServerDelete=[];ctx.onLeave=[]
 ctx.remove=(user,server)=>{
  const people=ctx.gateway.membersOf(server)
  db.run('delete from members where server_id=? and user_id=?',server,user)
  perms.clear()
  for(const f of ctx.onLeave)f(user,server)
  ctx.gateway.resync(people)
 }
 route('DELETE','/servers/:server/members/me',({user,p})=>{
  perms.needServer(user,p.server,0)
  need(db.get('select owner_id from servers where id=?',p.server).owner_id!==user,400,'Owners cannot leave. Hand the server to someone else first, or delete it.')
  ctx.remove(user,p.server);return {body:{}}
 })
 const parentIn=(value,server,kind)=>{
  if(value===null||value===undefined)return null
  need(kind!=='category',400,'Categories cannot be nested')
  need(db.get("select 1 from channels where id=? and server_id=? and kind='category'",int(value,'Category'),server),400,'Category not found')
  return value
 }
 const channelName=(value,kind)=>{const n=text(value,'Channel name',{max:60});return kind==='text'?n.toLowerCase().replace(/\s+/g,'-'):n}
 route('POST','/servers/:server/channels',({user,p,body})=>{
  perms.needServer(user,p.server,P.MANAGE_CHANNELS)
  need(['text','voice','category'].includes(body.kind),400,'Pick a channel type')
  need(db.get('select count(*) n from channels where server_id=? and thread_of is null',p.server).n<200,400,'This server has reached the 200 channel limit')
  const id=db.id(),name=channelName(body.name,body.kind),parent=parentIn(body.parent,p.server,body.kind)
  db.run('insert into channels(id,server_id,kind,name,parent_id,position) values(?,?,?,?,?,(select coalesce(max(position),-1)+1 from channels where server_id=? and parent_id is ?))',id,p.server,body.kind,name,parent,p.server,parent)
  if(body.private===true){
   const everyone=db.get('select id from roles where server_id=? and everyone=1',p.server).id
   db.run('insert into channel_overrides values(?,?,0,?)',id,everyone,P.VIEW)
   // Someone without full access must still see the channel they just made.
   const own=perms.server(user,p.server)!==ALL&&db.get('select r.id from roles r join member_roles m on m.role_id=r.id where r.server_id=? and m.user_id=? order by position desc limit 1',p.server,user)
   if(own)db.run('insert into channel_overrides values(?,?,?,0)',id,own.id,P.VIEW)
  }
  perms.clear();joined(p.server);return {status:201,body:{id}}
 })
 const serverChannel=(user,id,bit)=>{
  perms.needChannel(user,id,bit)
  const c=db.get('select * from channels where id=?',id)
  need(c.server_id,400,'This is not a server channel')
  return c
 }
 route('PATCH','/channels/:channel',({user,p,body})=>{
  const c=serverChannel(user,p.channel,P.MANAGE_CHANNELS)
  need(!c.thread_of||body.parent===undefined&&body.position===undefined,400,'A thread stays with its channel')
  db.run('update channels set name=?,topic=?,parent_id=?,position=? where id=?',body.name===undefined?c.name:channelName(body.name,c.kind),body.topic===undefined?c.topic:text(body.topic,'Topic',{min:0,max:300}),
   body.parent===undefined?c.parent_id:parentIn(body.parent,c.server_id,c.kind),body.position===undefined?c.position:int(body.position,'Position',{max:10000}),c.id)
  if(body.slow!==undefined){need(c.kind==='text'&&!c.thread_of,400,'Slow mode is for text channels');db.run('update channels set slow=? where id=?',int(Number(body.slow),'Slow mode',{max:21600}),c.id)}
  joined(c.server_id);return {body:{}}
 })
 route('POST','/servers/:server/read',({user,p})=>{
  perms.needServer(user,p.server,0)
  // Threads someone never opened stay that way.
  db.run('insert into reads select ?1,id,last_message from channels c where server_id=?2 and (thread_of is null or exists(select 1 from reads r where r.user_id=?1 and r.channel_id=c.id)) on conflict do update set message_id=max(message_id,excluded.message_id)',user,p.server)
  ctx.gateway.resync([user]);return {body:{}}
 })
 route('DELETE','/channels/:channel',({user,p})=>{
  const c=serverChannel(user,p.channel,P.MANAGE_CHANNELS)
  // Threads go with their channel, so they can never outlive its permissions.
  const threads=db.all('select id from channels where parent_id=? and thread_of is not null',c.id).map(t=>t.id)
  for(const id of [...threads,c.id])for(const f of ctx.onChannelDelete)f(id)
  db.tx(()=>{for(const id of [...threads,c.id])db.run('delete from channels where id=?',id)})
  perms.clear();joined(c.server_id);return {body:{}}
 })
 ctx.onChannelDelete=[]

 // --- Conversation
 route('GET','/channels/:channel/messages',({user,p,query})=>{
  perms.needChannel(user,p.channel)
  const limit=int(Number(query.get('limit')??50),'Limit',{min:1,max:100})
  const at=n=>query.has(n)?int(Number(query.get(n)),n):undefined
  const before=at('before'),after=at('after'),around=at('around')
  const older=(b,n)=>db.all('select * from messages where channel_id=? and id<? order by id desc limit ?',p.channel,b,n).reverse()
  const newer=(a,n)=>db.all('select * from messages where channel_id=? and id>? order by id limit ?',p.channel,a,n)
  const rows=around!==undefined?[...older(around+1,Math.ceil(limit/2)),...newer(around,Math.floor(limit/2))]:after!==undefined?newer(after,limit):older(before??Number.MAX_SAFE_INTEGER,limit)
  const messages=hydrate(rows,user)
  return {body:{messages,users:authors(messages)}}
 })
 route('POST','/channels/:channel/messages',({user,p,body})=>{
  limits.take('message:'+user,10,8)
  return {status:201,body:{message:post(user,p.channel,body)}}
 })
 route('PATCH','/messages/:message',({user,p,body})=>{
  limits.take('edit:'+user,20,20)
  const m=visibleMessage(user,p.message,P.SEND)
  need(m.author_id===user,403,'You can only edit your own messages')
  need(!db.get('select 1 from polls where message_id=?',m.id),400,'A poll cannot be edited, because people may have voted')
  need(!db.get('select 1 from forwards where message_id=?',m.id),400,'A forwarded message cannot be edited')
  const secret=isPrivate(db.get('select kind from channels where id=?',m.channel_id).kind)
  db.run('update messages set content=?,sealed=?,edited=? where id=?',secret?sealed(body.sealed):text(body.content,'Message',{max:4000}),+secret,Date.now(),m.id)
  const now=message(m.id)
  ctx.gateway.toChannel(m.channel_id,'edit',{id:m.id,channel:m.channel_id,...shown(now),edited:now.edited})
  return {body:{}}
 })
 route('DELETE','/messages/:message',({user,p})=>{
  const m=visibleMessage(user,p.message)
  need(m.author_id===user||(perms.channel(user,m.channel_id)&P.MANAGE_MESSAGES),403,'You do not have permission to do that')
  for(const f of ctx.onMessageDelete)f(m.id,m.channel_id)
  db.run('delete from messages where id=?',m.id)
  ctx.gateway.toChannel(m.channel_id,'delete',{id:m.id,channel:m.channel_id})
  return {body:{}}
 })
 ctx.onMessageDelete=[]
 route('PUT','/messages/:message/pin',({user,p,body})=>{
  const m=visibleMessage(user,p.message),dm=!db.get('select server_id from channels where id=?',m.channel_id).server_id
  // Either person in a direct message may pin, but not across a block, which leaves only reading.
  need(perms.channel(user,m.channel_id)&(dm?P.SEND:P.MANAGE_MESSAGES),403,'You do not have permission to do that')
  const pinned=body.pinned!==false
  if(pinned)need(db.get('select count(*) n from messages where channel_id=? and pinned=1',m.channel_id).n<50,400,'A channel can have at most 50 pins')
  db.run('update messages set pinned=? where id=?',+pinned,m.id)
  ctx.gateway.toChannel(m.channel_id,'pin',{id:m.id,channel:m.channel_id,pinned})
  return {body:{}}
 })
 route('GET','/channels/:channel/pins',({user,p})=>{
  perms.needChannel(user,p.channel)
  const messages=hydrate(db.all('select * from messages where channel_id=? and pinned=1 order by id desc',p.channel),user)
  return {body:{messages,users:authors(messages)}}
 })
 const react=on=>({user,p})=>{
  limits.take('react:'+user,20,10)
  const m=visibleMessage(user,p.message,P.SEND),emoji=p.emoji
  need(emoji.length<=32&&/^\p{RGI_Emoji}$/v.test(emoji),400,'That is not an emoji')
  if(on){
   const known=db.all('select distinct emoji from reactions where message_id=?',m.id).map(r=>r.emoji)
   need(known.includes(emoji)||known.length<20,400,'A message can have at most 20 different reactions')
   db.run('insert or ignore into reactions values(?,?,?,?)',m.id,emoji,user,Date.now())
  }else db.run('delete from reactions where message_id=? and emoji=? and user_id=?',m.id,emoji,user)
  const count=db.get('select count(*) n from reactions where message_id=? and emoji=?',m.id,emoji).n
  ctx.gateway.toChannel(m.channel_id,'reaction',{id:m.id,channel:m.channel_id,emoji,user,on,count})
  return {body:{}}
 }
 route('PUT','/messages/:message/reactions/:emoji',react(true))
 route('DELETE','/messages/:message/reactions/:emoji',react(false))
 route('POST','/channels/:channel/typing',({user,p})=>{
  limits.take('typing:'+user,5,10)
  perms.needChannel(user,p.channel,P.VIEW|P.SEND)
  ctx.gateway.toUsers(ctx.gateway.audience(p.channel).filter(u=>u!==user),'typing',{channel:p.channel,user})
  return {body:{}}
 })
 route('PUT','/channels/:channel/read',({user,p,body})=>{
  perms.needChannel(user,p.channel)
  const id=Math.min(int(body.message,'Message'),db.get('select last_message from channels where id=?',p.channel).last_message)
  db.run('insert into reads values(?,?,?) on conflict do update set message_id=max(message_id,excluded.message_id)',user,p.channel,id)
  ctx.gateway.toUsers([user],'read',{channel:p.channel,message:id})
  return {body:{}}
 })

 // --- Invites
 route('POST','/servers/:server/invites',({user,p,body})=>{
  perms.needServer(user,p.server,P.INVITE)
  limits.take('invite:'+user,20,3600)
  const code=randomBytes(9).toString('base64url'),hours=int(body.hours??168,'Expiry',{max:8760}),uses=int(body.uses??0,'Uses',{max:1000})
  let channel=null
  if(body.channel!==undefined){
   channel=int(body.channel,'Channel');perms.needChannel(user,channel);need(db.get('select 1 from channels where id=? and server_id=?',channel,p.server),404,'Channel not found')
   // The link shows the channel's name to anyone who opens it, and a newcomer could not enter.
   need(perms.newcomer(channel),400,'New people cannot see this channel. Invite them to the server and give them a role that can')
  }
  db.run('delete from invites where expires<?',Date.now())
  db.run('insert into invites(code,server_id,creator_id,expires,max_uses,channel_id) values(?,?,?,?,?,?)',code,p.server,user,hours?Date.now()+hours*3600000:null,uses||null,channel)
  return {status:201,body:{code}}
 })
 route('GET','/invites/:code',({p,ip})=>{
  limits.take('peek:'+ip,30,60)
  const i=invite(p.code)
  const s=db.get('select s.id,s.name,(select count(*) from members where server_id=s.id) members,u.display inviter from servers s,users u where s.id=? and u.id=?',i.server_id,i.creator_id)
  // The channel may have become private since the link was made.
  return {body:i.channel_id&&perms.newcomer(i.channel_id)?{...s,channel:db.get('select name,kind from channels where id=?',i.channel_id)}:s}
 },true)
 route('POST','/invites/:code',({user,p})=>{
  limits.take('join:'+user,20,600)
  const i=invite(p.code)
  if(db.tx(()=>join(user,i)))joined(i.server_id)
  return {body:{server:i.server_id,channel:i.channel_id&&perms.channel(user,i.channel_id)&P.VIEW?i.channel_id:undefined}}
 })

 Object.assign(ctx,{snapshot,hydrate,authors,getUser,visibleMessage,message,post,limits,auth,config,serverChannel,joined})
 ctx.handle=async(method,path,req)=>{
  let known=false
  for(const r of routes){
   const m=r.match.exec(path)
   if(!m)continue
   known=true
   if(r.method!==method)continue
   need(r.open||req.user,401,'Sign in to continue')
   const p={}
   for(const [k,v] of Object.entries(m.groups??{})){
    let s;try{s=decodeURIComponent(v)}catch{throw new Fail(400,'Bad address')}
    p[k]=['server','channel','message','role','user','file'].includes(k)?int(/^\d+$/.test(s)?Number(s):NaN,'Address'):s
   }
   return r.fn({...req,p})
  }
  throw new Fail(known?405:404,known?'Method not allowed':'Not found')
 }
 return ctx
}
export {ALL}
