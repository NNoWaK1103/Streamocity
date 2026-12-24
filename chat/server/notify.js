import {need} from './errors.js'
import {P} from './perms.js'
// A choice belongs to a channel, a whole server, or 0 for everything else.
export function notify(ctx){
 const {db,perms,route}=ctx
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
 ctx.onChannelDelete.push(id=>db.run('delete from notify where scope=?',id))
 ctx.onServerDelete.push(id=>db.run('delete from notify where scope=? or scope in(select id from channels where server_id=?)',id,id))
 ctx.onLeave.push((user,server)=>{if(server)db.run('delete from notify where user_id=? and (scope=? or scope in(select id from channels where server_id=?))',user,server,server)})
}
