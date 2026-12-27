import {int,need} from './errors.js'
import {P} from './perms.js'
const LIMIT=500
// Coming back to things later: marking as unread and saving messages. Both are private to one person.
export function keep(ctx){
 const {db,perms,route,limits}=ctx
 ctx.extend.push(user=>({saved:db.all('select message_id id from saved where user_id=?',user).map(r=>r.id)}))
 route('PUT','/messages/:message/unread',({user,p})=>{
  limits.take('unread:'+user,30,60)
  const m=ctx.visibleMessage(user,p.message),before=m.id-1
  db.run('insert into reads values(?,?,?) on conflict do update set message_id=excluded.message_id',user,m.channel_id,before)
  const {n}=db.get('select count(*) n from mentions where user_id=? and channel_id=? and message_id>?',user,m.channel_id,before)
  ctx.gateway.toUsers([user],'unread',{channel:m.channel_id,message:before,mentions:n});return {body:{}}
 })
 route('PUT','/messages/:message/saved',({user,p})=>{
  limits.take('save:'+user,60,60)
  const m=ctx.visibleMessage(user,p.message)
  need(db.get('select count(*) n from saved where user_id=?',user).n<LIMIT,400,`You can save at most ${LIMIT} messages`)
  db.run('insert or ignore into saved values(?,?,?)',user,m.id,Date.now());ctx.gateway.toUsers([user],'saved',{message:m.id,on:true});return {body:{}}
 })
 // Works for messages in places the person can no longer see, so a list never gets stuck.
 route('DELETE','/messages/:message/saved',({user,p})=>{db.run('delete from saved where user_id=? and message_id=?',user,p.message);ctx.gateway.toUsers([user],'saved',{message:p.message,on:false});return {body:{}}})
 route('GET','/saved',({user,query})=>{
  limits.take('search:'+user,20,20)
  const skip=query.has('skip')?int(Number(query.get('skip')),'Skip',{max:LIMIT}):0,seen=new Map(),visible=c=>{if(!seen.has(c))seen.set(c,!!(perms.channel(user,c)&P.VIEW));return seen.get(c)}
  const all=db.all('select m.* from saved s join messages m on m.id=s.message_id where s.user_id=? order by s.created desc,m.id desc',user).filter(m=>visible(m.channel_id)),messages=ctx.hydrate(all.slice(skip,skip+25),user)
  return {body:{messages,users:ctx.authors(messages),more:all.length>skip+25}}
 })
}
