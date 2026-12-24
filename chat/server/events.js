import {need,text,int} from './errors.js'
import {P} from './perms.js'
import {isPrivate} from './keys.js'
const YEAR=366*86400000,KEEP=6*3600000
// Planned events, such as a movie night. People who said they are going are told when one starts.
export function events(ctx){
 const {db,route,limits,perms}=ctx
 const list=server=>perms.memo('events'+server,()=>db.all('select id,name,details,place,starts,created_by "by",(select json_group_array(user_id) from going where event_id=events.id) going from events where server_id=? order by starts,id',server).map(e=>({...e,going:JSON.parse(e.going)})))
 const seen=(user,e)=>!e.place||!!(perms.channel(user,e.place)&P.VIEW)
 ctx.extend.push((user,out)=>{for(const s of out.servers)s.events=list(s.id).filter(e=>e.starts>Date.now()-KEEP&&seen(user,e));return {}})
 let timer
 const wake=()=>{
  clearTimeout(timer);if(ctx.closed)return
  const now=Date.now(),due=db.all('select id,server_id server,name,place,starts from events where told=0 and starts<=?',now)
  if(due.length)db.run('update events set told=1 where told=0 and starts<=?',now)
  db.run('delete from events where starts<?',now-86400000)
  // After a restart, a reminder that is far too late helps nobody.
  for(const e of due)if(now-e.starts<900000)for(const {id} of db.all('select user_id id from going where event_id=?',e.id)){
   if(!seen(id,e))continue
   const channel=e.place??db.all("select id from channels where server_id=? and kind='text' and thread_of is null order by position,id",e.server).find(c=>perms.channel(id,c.id)&P.VIEW)?.id
   ctx.gateway.toUsers([id],'event',{id:e.id,server:e.server,name:e.name,channel})
   ctx.pushTo?.(id,{title:e.name,body:'Starting now',channel},900)
  }
  const next=db.get('select min(starts) t from events where told=0').t
  if(next){timer=setTimeout(wake,Math.min(Math.max(20,next-Date.now()),3600000));timer.unref()}
 }
 setImmediate(wake)
 const changed=server=>{perms.clear();ctx.gateway.resync(ctx.gateway.membersOf(server));wake()}
 const find=(user,id)=>{const e=db.get('select * from events where id=?',int(Number(id),'Event'));need(e&&perms.server(user,e.server_id)&&seen(user,e),404,'Event not found');return e}
 const mayChange=(user,e)=>need(e.created_by===user||perms.server(user,e.server_id)&P.MANAGE_SERVER,403,'Only the person who planned this can change it')
 function read(user,server,b){
  const starts=int(b.starts,'Start time'),place=b.place?int(b.place,'Voice channel'):null
  need(starts>Date.now()&&starts<Date.now()+YEAR,400,'Pick a time within the next year')
  if(place)need(db.get("select 1 from channels where id=? and server_id=? and kind='voice'",place,server)&&perms.channel(user,place)&P.VIEW,400,'Pick a voice channel in this server')
  return [text(b.name,'Name',{max:80}),text(b.details??'','Details',{min:0,max:500}),place,starts]
 }
 route('POST','/servers/:server/events',({user,p,body})=>{
  const server=Number(p.server);perms.needServer(user,server,P.SEND);limits.take('event:'+user,10,600)
  const v=read(user,server,body),id=db.id();need(db.get('select count(*) n from events where server_id=? and told=0',server).n<50,400,'This server already has 50 planned events')
  db.tx(()=>{db.run('insert into events(id,server_id,created_by,name,details,place,starts) values(?,?,?,?,?,?,?)',id,server,user,...v);db.run('insert into going values(?,?)',id,user)})
  changed(server);return {status:201,body:{id}}
 })
 route('PATCH','/events/:event',({user,p,body})=>{
  const e=find(user,p.event);mayChange(user,e);perms.needServer(user,e.server_id,P.SEND)
  db.run('update events set name=?,details=?,place=?,starts=?,told=0 where id=?',...read(user,e.server_id,body),e.id);changed(e.server_id);return {body:{}}
 })
 route('DELETE','/events/:event',({user,p})=>{const e=find(user,p.event);mayChange(user,e);db.run('delete from events where id=?',e.id);changed(e.server_id);return {body:{}}})
 route('PUT','/events/:event/going',({user,p,body})=>{
  limits.take('going:'+user,20,60);const e=find(user,p.event)
  if(body.going===true)db.run('insert into going values(?,?) on conflict do nothing',e.id,user);else db.run('delete from going where event_id=? and user_id=?',e.id,user)
  changed(e.server_id);return {body:{}}
 })
 // Leaving a group chat calls this too, without a server.
 ctx.onLeave.push((user,server)=>server&&db.run('delete from going where user_id=? and event_id in(select id from events where server_id=?)',user,server))

 // --- Forwarding: the server copies the text, so nobody can put words in someone's mouth.
 ctx.beforePost.push((user,channel,body)=>{
  if(body.forward===undefined)return
  const m=ctx.visibleMessage(user,int(body.forward,'Message'))
  // The server can neither read nor write encrypted messages, so the app sends those copies itself.
  need(!m.sealed&&!isPrivate(db.get('select kind from channels where id=?',channel).kind),400,'Direct messages are encrypted and cannot be forwarded this way')
  need(m.content&&!db.get('select 1 from polls where message_id=?',m.id),400,'Only messages with text can be forwarded')
  need(!body.files?.length&&body.poll===undefined&&body.reply===undefined,400,'Send that separately')
  body.content=m.content;body.source=db.get('select author_id a from forwards where message_id=?',m.id)?.a??m.author_id
 })
 ctx.onPost.push((_,__,id,body)=>{if(body.forward!==undefined)db.run('insert into forwards values(?,?)',id,body.source)})
 ctx.decorate.push(rows=>{
  const by=new Map(rows.map(m=>[m.id,m]))
  for(const f of db.all('select f.message_id id,u.display name from forwards f join users u on u.id=f.author_id where message_id in(select value from json_each(?))',JSON.stringify([...by.keys()])))by.get(f.id).forward=f.name
 })
}
