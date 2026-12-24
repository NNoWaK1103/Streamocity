import {createCipheriv,createECDH,createPrivateKey,hkdfSync,randomBytes,sign} from 'node:crypto'
import {need,text} from './errors.js'
const b64=b=>Buffer.from(b).toString('base64url'),raw=s=>Buffer.from(s,'base64url')
// Only the browsers' own push services. Anything else could aim this server at private addresses.
const SERVICES=[/^fcm\.googleapis\.com$/,/^updates\.push\.services\.mozilla\.com$/,/^web\.push\.apple\.com$/,/^[\w-]+\.notify\.windows\.com$/]
// RFC 8291: only the subscribed browser can read the contents, not the push service.
export function encrypt(message,{p256dh,auth},{salt=randomBytes(16),key}={}){
 const mine=createECDH('prime256v1');key?mine.setPrivateKey(key):mine.generateKeys()
 const theirs=raw(p256dh),shared=mine.computeSecret(theirs),own=mine.getPublicKey()
 const ikm=hkdfSync('sha256',shared,raw(auth),Buffer.concat([Buffer.from('WebPush: info\0'),theirs,own]),32)
 const part=(info,n)=>Buffer.from(hkdfSync('sha256',ikm,salt,Buffer.from(`Content-Encoding: ${info}\0`),n))
 const c=createCipheriv('aes-128-gcm',part('aes128gcm',16),part('nonce',12)),head=Buffer.alloc(21);salt.copy(head);head.writeUInt32BE(4096,16);head[20]=own.length
 return Buffer.concat([head,own,c.update(message),c.update(Buffer.from([2])),c.final(),c.getAuthTag()])
}
export function push(ctx,{contact,allow,log=console.error}={}){
 const {db,route,limits}=ctx
 if(!contact){ctx.extend.push(()=>({push:null}));return {close(){}}}
 let pair=db.get("select value from settings where key='push'")?.value
 if(!pair){const k=createECDH('prime256v1');k.generateKeys();pair=JSON.stringify({open:b64(k.getPublicKey()),secret:b64(k.getPrivateKey())});db.run("insert into settings values('push',?)",pair)}
 const {open,secret}=JSON.parse(pair),point=raw(open),signer=createPrivateKey({format:'jwk',key:{kty:'EC',crv:'P-256',d:secret,x:b64(point.subarray(1,33)),y:b64(point.subarray(33))}})
 ctx.extend.push(()=>({push:open}))
 const trusted=v=>{try{const u=new URL(v);return allow?allow(u):u.protocol==='https:'&&!u.port&&!u.username&&SERVICES.some(s=>s.test(u.hostname))}catch{return false}}
 const tokens=new Map()
 function token(origin){
  const old=tokens.get(origin),now=Math.floor(Date.now()/1000);if(old&&old.until>now+600)return old.value
  const until=now+43200,body=b64(JSON.stringify({typ:'JWT',alg:'ES256'}))+'.'+b64(JSON.stringify({aud:origin,exp:until,sub:contact})),value=body+'.'+b64(sign('sha256',Buffer.from(body),{key:signer,dsaEncoding:'ieee-p1363'}))
  tokens.set(origin,{until,value});return value
 }
 const queue=[];let active=0,closed=false,warned=0
 async function deliver({sub,data,ttl}){
  const r=await fetch(sub.endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{TTL:String(ttl),Urgency:'high','Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',Authorization:`vapid t=${token(new URL(sub.endpoint).origin)}, k=${open}`},body:encrypt(data,sub)})
  await r.body?.cancel()
  if(closed)return
  if(r.status===404||r.status===410)db.run('delete from push where endpoint=?',sub.endpoint)
  else if(!r.ok)throw Error('status '+r.status)
 }
 function pump(){
  while(active<8&&queue.length&&!closed){active++;deliver(queue.shift()).catch(e=>{if(!closed&&Date.now()-warned>3600000){warned=Date.now();log('Push delivery problem: '+e.message)}}).finally(()=>{active--;pump()})}
 }
 // Nobody needs a push for something they are looking at.
 const looking=user=>ctx.gateway.connections(user).some(c=>c.focused)
 function send(user,message,ttl=86400){
  if(looking(user)||db.get('select status from users where id=?',user).status==='dnd')return
  const data=Buffer.from(JSON.stringify(message));for(const sub of db.all('select endpoint,p256dh,auth from push where user_id=?',user))if(queue.length<5000)queue.push({sub,data,ttl})
  pump()
 }
 ctx.pushTo=send
 const names=(id,server)=>server&&db.get('select nick from members where server_id=? and user_id=?',server,id)?.nick||ctx.getUser(id).display,clip=s=>[...s.replace(/\|\|[^]*?\|\|/g,'[spoiler]')].slice(0,180).join('')
 const wanting=channel=>{const c=db.get('select id,server_id,parent_id,thread_of,name from channels where id=?',channel);return {c,people:db.all(`select distinct user_id id from push where user_id in(select user_id from ${c.server_id?'members where server_id':'recipients where channel_id'}=?)`,c.server_id??c.id).map(r=>r.id).filter(u=>ctx.perms.channel(u,channel)&1)}}
 const ignores=(user,other)=>db.get("select 1 from relations where user_id=? and other_id=? and kind='block'",user,other)
 ctx.afterPost.push((m,targets)=>{
  const {c,people}=wanting(m.channel)
  for(const u of people){
   if(u===m.author||ignores(u,m.author))continue
   const level=ctx.levelOf(u,c);if(level==='none'||level==='mentions'&&!targets.includes(u))continue
   send(u,{title:c.server_id?`${names(m.author,c.server_id)} in #${c.name}`:names(m.author),body:clip(m.content)||'Sent a file',channel:c.id})
  }
 })
 ctx.onRing=(channel,from)=>{
  const {c,people}=wanting(channel)
  for(const u of people)if(u!==from&&!ignores(u,from)&&ctx.levelOf(u,c)!=='none')send(u,{title:names(from),body:'Incoming call',channel},30)
 }
 route('POST','/push',({user,session,body})=>{
  limits.take('push:'+user,20,600)
  const endpoint=text(body.endpoint,'Address',{max:1000}),{p256dh,auth}=body.keys??{}
  need(trusted(endpoint),400,'This browser uses a push service that is not supported')
  need(typeof p256dh==='string'&&raw(p256dh).length===65&&raw(p256dh)[0]===4&&typeof auth==='string'&&raw(auth).length===16,400,'The browser sent an invalid key')
  try{encrypt('',{p256dh,auth})}catch{need(false,400,'The browser sent an invalid key')}
  db.run('insert into push values(?,?,?,?,?,?) on conflict do update set user_id=excluded.user_id,session=excluded.session,p256dh=excluded.p256dh,auth=excluded.auth,created=excluded.created',endpoint,user,session,p256dh,auth,Date.now())
  db.run('delete from push where user_id=?1 and endpoint not in(select endpoint from push where user_id=?1 order by created desc limit 10)',user)
  return {status:201,body:{}}
 })
 route('POST','/push/remove',({user,body})=>{db.run('delete from push where endpoint=? and user_id=?',text(body.endpoint,'Address',{max:1000}),user);return {body:{}}})
 return {close(){closed=true;queue.length=0}}
}
