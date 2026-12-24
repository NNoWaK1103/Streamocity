import {need,text} from './errors.js'
import {P} from './perms.js'
export function threads(ctx){
 const {db,perms,route,limits}=ctx
 const summary=id=>{const t=db.get('select id,name,last_message last,(select count(*) from messages where channel_id=channels.id) count from channels where thread_of=?',id);return t??undefined}
 ctx.decorate.push(list=>{
  const by=new Map(list.map(m=>[m.id,m]))
  for(const t of db.all('select thread_of,id,name,last_message last,(select count(*) from messages where channel_id=channels.id) count from channels where thread_of in(select value from json_each(?))',JSON.stringify([...by.keys()]))){const {thread_of,...rest}=t;by.get(thread_of).thread=rest}
 })
 route('POST','/messages/:message/thread',({user,p,body})=>{
  const m=ctx.visibleMessage(user,p.message,P.VIEW|P.SEND),c=db.get('select * from channels where id=?',m.channel_id)
  need(c.server_id&&!c.thread_of,400,'Threads start from a message in a server channel')
  const old=summary(m.id);if(old)return {body:{id:old.id}}
  limits.take('thread:'+user,10,600)
  need(db.get('select count(*) n from channels where server_id=? and thread_of is not null',c.server_id).n<500,400,'This server has reached the 500 thread limit. Delete some old threads first.')
  const id=db.id(),name=text(body.name,'Thread name',{max:60})
  db.run("insert into channels(id,server_id,kind,name,parent_id,thread_of) values(?,?,'text',?,?,?)",id,c.server_id,name,c.id,m.id)
  perms.clear();ctx.joined(c.server_id);update(id)
  return {status:201,body:{id}}
 })
 function update(id){
  const t=db.get('select parent_id,thread_of from channels where id=?',id)
  if(t?.thread_of&&t.parent_id)ctx.gateway.toChannel(t.parent_id,'thread',{id:t.thread_of,channel:t.parent_id,thread:summary(t.thread_of)})
 }
 // Runs just after the change is saved, so the count is the new one.
 const soon=channel=>{if(db.get('select thread_of from channels where id=?',channel)?.thread_of)setImmediate(()=>{if(!ctx.closed)update(channel)})}
 ctx.onPost.push((_,channel)=>soon(channel))
 ctx.onMessageDelete.push((_,channel)=>soon(channel))
}
