import {need} from './errors.js'
// Direct messages are encrypted on people's devices. The server keeps public keys, and each account's private key
// locked with a recovery key that it never receives. Nothing here can open a message.
const MAX=40000
export const isPrivate=kind=>kind==='dm'||kind==='group'
export function sealed(value){
 need(typeof value==='string',400,'Direct messages are end-to-end encrypted now. Reload the app to update it.')
 // The shape of an encrypted OpenPGP message: base64, starting with a packet that holds a session key.
 need(value.length>=64&&value.length<=MAX&&/^[\w-]+$/.test(value)&&[0xc1,0x84,0x85].includes(Buffer.from(value.slice(0,4),'base64url')[0]),400,'That message is not encrypted correctly')
 return value
}
export function keys(ctx){
 const {db,route,limits,auth}=ctx
 const current=user=>db.get('select fingerprint,public,vault from keys where user_id=? and current=1',user)
 ctx.extend.push((user,out)=>{
  const people=[...new Set(out.channels.filter(c=>!c.server).flatMap(c=>c.recipients))]
  return {key:current(user)?.fingerprint??null,keys:Object.fromEntries(db.all('select user_id,fingerprint from keys where current=1 and user_id in(select value from json_each(?))',JSON.stringify(people)).map(k=>[k.user_id,k.fingerprint]))}
 })
 route('GET','/me/key',({user})=>{const k=current(user);need(k,404,'No key yet');return {body:k}})
 route('PUT','/me/key',async({user,body})=>{
  limits.take('key:'+user,10,3600)
  const {fingerprint,vault}=body,open=body.public
  need(typeof fingerprint==='string'&&/^([0-9a-f]{40}|[0-9a-f]{64})$/.test(fingerprint)&&[open,vault].every(v=>typeof v==='string'&&v.length>=64&&v.length<=8192&&/^[\w-]+$/.test(v)),400,'That key is not valid')
  const free=()=>need(!current(user),409,'This account already has a key')
  // Replacing a key cuts off old messages and worries friends, so a borrowed session is not enough.
  if(body.replace===true){limits.take('password:'+user,5,300);await auth.confirm(user,body.password)}else free()
  db.tx(()=>{
   if(body.replace!==true)free()
   db.run('update keys set current=0,vault=\'\' where user_id=?',user)
   db.run('insert into keys values(?,?,?,?,1,?) on conflict do update set current=1,vault=excluded.vault',user,fingerprint,open,vault,Date.now())
  })
  ctx.gateway.resync([user,...db.all('select distinct b.user_id id from recipients a join recipients b on a.channel_id=b.channel_id where a.user_id=?',user).map(r=>r.id)]);return {body:{}}
 })
 // Older keys stay available, because they prove who wrote older messages.
 route('GET','/users/:user/keys',({user,p})=>{
  limits.take('keys:'+user,300,60)
  return {body:{keys:db.all('select fingerprint,public,current from keys where user_id=? order by created desc limit 20',p.user).map(k=>({...k,current:!!k.current}))}}
 })
}
