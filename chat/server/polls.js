import {need,text,int} from './errors.js'
import {P} from './perms.js'
import {isPrivate} from './keys.js'
// A poll belongs to one message, whose text is the question.
export function polls(ctx){
 const {db,route,limits}=ctx
 const counts=(id,n)=>{const c=Array(n).fill(0);for(const r of db.all('select option,count(*) n from votes where message_id=? group by option',id))c[r.option]=r.n;return c}
 ctx.beforePost.push((_,channel,body)=>{
  if(body.poll===undefined)return
  const {options,multi,hours}=body.poll??{}
  need(Array.isArray(options)&&options.length>=2&&options.length<=10,400,'A poll needs 2 to 10 options')
  const clean=options.map(o=>text(o,'Option',{max:100}));need(new Set(clean.map(o=>o.toLowerCase())).size===clean.length,400,'Every option must be different')
  // In a direct message the question and options are inside the encrypted text, so only numbers may come here.
  if(isPrivate(db.get('select kind from channels where id=?',channel).kind))need(clean.every((o,i)=>o===String(i+1)),400,'Poll options in a direct message must be encrypted')
  else text(body.content??'','Question',{max:300})
  body.poll={options:clean,multi:multi===true,hours:int(hours??24,'Length',{min:1,max:720})}
 })
 ctx.onPost.push((_,__,id,body)=>{if(body.poll)db.run('insert into polls values(?,?,?,?)',id,JSON.stringify(body.poll.options),+body.poll.multi,Date.now()+body.poll.hours*3600000)})
 ctx.decorate.push((list,viewer)=>{
  const by=new Map(list.map(m=>[m.id,m]))
  for(const p of db.all('select * from polls where message_id in(select value from json_each(?))',JSON.stringify([...by.keys()]))){
   const options=JSON.parse(p.options)
   by.get(p.message_id).poll={options,multi:!!p.multi,closes:p.closes,counts:counts(p.message_id,options.length),mine:viewer?db.all('select option from votes where message_id=? and user_id=?',p.message_id,viewer).map(v=>v.option):[]}
  }
 })
 route('PUT','/messages/:message/vote',({user,p,body})=>{
  limits.take('vote:'+user,20,20)
  const m=ctx.visibleMessage(user,p.message,P.SEND),poll=db.get('select * from polls where message_id=?',m.id);need(poll,404,'Poll not found')
  need(poll.closes>Date.now(),400,'This poll has ended')
  const n=JSON.parse(poll.options).length,picks=body.options
  need(Array.isArray(picks)&&picks.every(i=>Number.isInteger(i)&&i>=0&&i<n)&&new Set(picks).size===picks.length&&(poll.multi||picks.length<2),400,'That choice is not valid')
  db.tx(()=>{db.run('delete from votes where message_id=? and user_id=?',m.id,user);for(const i of picks)db.run('insert into votes values(?,?,?)',m.id,user,i)})
  // Everyone gets the totals. Only the voter's own devices learn what they chose.
  ctx.gateway.toChannel(m.channel_id,'poll',{id:m.id,channel:m.channel_id,counts:counts(m.id,n)})
  ctx.gateway.toUsers([user],'vote',{id:m.id,channel:m.channel_id,mine:picks});return {body:{}}
 })
}
