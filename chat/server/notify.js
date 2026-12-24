import {int,need} from './errors.js'
import {P} from './perms.js'
// A choice belongs to a channel, a whole server, or 0 for everything else.
export function notify(ctx){
 const {db,perms,route,limits}=ctx
 const read=user=>Object.fromEntries(db.all('select scope,level,until from notify where user_id=? and (until is null or until>?)',user,Date.now()).map(r=>[r.scope,{level:r.level,until:r.until}]))
 // Same order as the client: channel, a thread's channel, server, then everything.
 ctx.levelOf=(user,c)=>{const n=read(user),at=id=>id&&n[id]?.level;return at(c.id)||c.thread_of&&at(c.parent_id)||at(c.server_id)||(c.server_id?n[0]?.level??'mentions':'all')}
 ctx.extend.push(user=>({notify:read(user)}))
 route('PUT','/notify/:scope',({user,p,body})=>{
  const scope=Number(p.scope);need(Number.isSafeInteger(scope)&&scope>=0,404,'Not found')
  if(scope){if(db.get('select 1 from servers where id=?',scope))perms.needServer(user,scope,0);else perms.needChannel(user,scope,P.VIEW)}
  need(['default','all','mentions','none'].includes(body.level),400,'Choose what to be notified about')
  const minutes=body.minutes??null;need(minutes===null||body.level==='none'&&Number.isInteger(minutes)&&minutes>0&&minutes<=43200,400,'Choose how long to mute')
  if(body.level==='default')db.run('delete from notify where user_id=? and scope=?',user,scope)
  else db.run('insert into notify values(?,?,?,?) on conflict do update set level=excluded.level,until=excluded.until',user,scope,body.level,minutes&&Date.now()+minutes*60000)
  const all=read(user);ctx.gateway.toUsers([user],'notify',all);return {body:{}}
 })
 // How a message reads in a notification, also for push.js.
 const names=(id,server)=>server&&db.get('select nick from members where server_id=? and user_id=?',server,id)?.nick||ctx.getUser(id).display,clip=m=>m.sealed?'New message':[...m.content.replace(/\|\|[^]*?\|\|/g,'[spoiler]')].slice(0,180).join('')||'Sent a file'
 ctx.words={names,clip}
 // For the Android app, which asks now and then instead of using an outside push service.
 route('GET','/waiting',({user,query})=>{
  limits.take('waiting:'+user,20,60)
  const at=db.id(),items=[];if(!query.has('after')||db.get('select status from users where id=?',user).status==='dnd')return {body:{at,items}}
  const after=int(Number(query.get('after')),'After'),open=db.all(`select c.id,c.server_id,c.parent_id,c.thread_of,c.name,r.message_id seen from channels c left join reads r on r.channel_id=c.id and r.user_id=?1
   where c.last_message>max(coalesce(r.message_id,0),?2) and (c.server_id in(select server_id from members where user_id=?1) or c.id in(select channel_id from recipients where user_id=?1)) order by c.last_message desc limit 200`,user,after)
  for(const c of open){
   if(items.length===10)break
   const level=ctx.levelOf(user,c);if(level==='none'||!(perms.channel(user,c.id)&1))continue
   // The same rules as everywhere else: a thread nobody opened counts only when it mentions them.
   const pinged=level==='mentions'||c.thread_of&&!c.seen,list=db.all(`select m.author_id author,m.content,m.sealed from messages m where m.channel_id=?1 and m.id>?2 and m.author_id<>?3 and m.author_id not in(select other_id from relations where user_id=?3 and kind='block')
    ${pinged?'and exists(select 1 from mentions x where x.message_id=m.id and x.user_id=?3)':''} order by m.id desc limit 21`,c.id,Math.max(after,c.seen??0),user)
   if(!list.length)continue
   const [m]=list,more=list.length-1;items.push({channel:c.id,title:c.server_id?`${names(m.author,c.server_id)} in #${c.name}`:names(m.author),body:clip(m)+(more?` (and ${more>19?'more than 19':more} more)`:'')})
  }
  return {body:{at,items}}
 })
 ctx.onChannelDelete.push(id=>db.run('delete from notify where scope=?',id))
 ctx.onServerDelete.push(id=>db.run('delete from notify where scope=? or scope in(select id from channels where server_id=?)',id,id))
 ctx.onLeave.push((user,server)=>{if(server)db.run('delete from notify where user_id=? and (scope=? or scope in(select id from channels where server_id=?))',user,server,server)})
}
