import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {need} from './errors.js'
const ALPHABET='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567',STEP=30000
export function base32(bytes){let bits=0,value=0,out='';for(const b of bytes){value=value<<8|b;bits+=8;while(bits>=5){out+=ALPHABET[value>>>bits-5&31];bits-=5}value&=255}return bits?out+ALPHABET[value<<5-bits&31]:out}
// RFC 6238, the form every authenticator app supports.
export function totp(secret,step){
 const at=Buffer.alloc(8);at.writeBigUInt64BE(BigInt(step))
 const h=createHmac('sha1',secret).update(at).digest(),i=h[19]&15
 return String((h.readUInt32BE(i)&0x7fffffff)%1e6).padStart(6,'0')
}
const digest=c=>createHash('sha256').update(c).digest('base64url'),same=(a,b)=>timingSafeEqual(Buffer.from(a),Buffer.from(b))
export function account(ctx){
 const {db,route,limits,auth}=ctx
 const active=user=>db.get('select * from totp where user_id=? and active=1',user)
 // Phones may be up to one step off. A code works once, so watching someone type it is useless.
 function matches(row,code){
  const now=Math.floor(Date.now()/STEP);for(const step of [now-1,now,now+1])if(step>row.last&&same(totp(Buffer.from(row.secret,'base64url'),step),code)){db.run('update totp set last=? where user_id=?',step,row.user_id);return true}
  return false
 }
 function accept(user,value){
  const code=typeof value==='string'?value.replace(/[\s-]/g,'').toLowerCase():''
  if(/^\d{6}$/.test(code))return matches(active(user),code)
  return code.length===16&&!!db.run('delete from recovery where user_id=? and hash=?',user,digest(code)).changes
 }
 ctx.secondStep=(user,code)=>{
  if(!active(user))return true
  if(code===undefined||code==='')return false
  limits.take('code:'+user,10,300);need(accept(user,code),401,'That code is not right, or was already used');return true
 }
 const fresh=user=>{db.run('delete from recovery where user_id=?',user);const codes=Array.from({length:8},()=>randomBytes(8).toString('hex'));for(const c of codes)db.run('insert into recovery values(?,?)',user,digest(c));return codes.map(c=>c.match(/.{4}/g).join('-'))}
 ctx.extend.push(user=>({twoStep:!!active(user)}))
 route('POST','/me/totp',async({user,body})=>{
  limits.take('password:'+user,5,300);await auth.confirm(user,body.password);need(!active(user),400,'Two-step sign-in is already on')
  const secret=randomBytes(20);db.run('insert into totp values(?,?,0,0) on conflict do update set secret=excluded.secret,last=0 where active=0',user,secret.toString('base64url'))
  const key=base32(secret);return {body:{key,uri:`otpauth://totp/OpenStream%20Chat:${encodeURIComponent(ctx.getUser(user).username)}?secret=${key}&issuer=OpenStream%20Chat`}}
 })
 route('POST','/me/totp/confirm',({user,body})=>{
  limits.take('code:'+user,10,300);const row=db.get('select * from totp where user_id=? and active=0',user);need(row,400,'Start again')
  need(/^\d{6}$/.test(String(body.code??'').replace(/\s/g,''))&&matches(row,String(body.code).replace(/\s/g,'')),400,'That code is not right. Check that your phone sets its time automatically.')
  const codes=db.tx(()=>{db.run('update totp set active=1 where user_id=?',user);return fresh(user)})
  ctx.gateway.resync([user]);return {body:{codes}}
 })
 route('POST','/me/totp/off',async({user,body})=>{
  limits.take('password:'+user,5,300);await auth.confirm(user,body.password);need(ctx.secondStep(user,body.code),400,'Enter a code from your app, or a recovery code')
  db.tx(()=>{db.run('delete from totp where user_id=?',user);db.run('delete from recovery where user_id=?',user)});ctx.gateway.resync([user]);return {body:{}}
 })
 // --- Signed-in devices. Only a short name for each session leaves the server, never something that signs in.
 const name=hash=>digest('device:'+hash).slice(0,16)
 route('GET','/me/devices',({user,session})=>{const live=new Set(ctx.gateway.connections(user).map(c=>c.session));return {body:{devices:db.all('select hash,created,seen,agent from sessions where user_id=? order by seen desc',user).map(s=>({id:name(s.hash),created:s.created,seen:s.seen,agent:s.agent,current:s.hash===session,online:live.has(s.hash)}))}}})
 const end=(user,list)=>{for(const {hash} of list){db.run('delete from sessions where hash=?',hash);ctx.gateway.drop(user,hash)}return {body:{signedOut:list.length}}}
 route('DELETE','/me/devices/:device',({user,p})=>{const s=db.all('select hash from sessions where user_id=?',user).filter(s=>name(s.hash)===p.device);need(s.length,404,'That device is already signed out');return end(user,s)})
 route('DELETE','/me/devices',({user,session})=>end(user,db.all('select hash from sessions where user_id=? and hash<>?',user,session)))
}
