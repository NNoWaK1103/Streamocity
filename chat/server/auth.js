import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {need,text} from './errors.js'
const derive=promisify(scrypt),params={N:32768,r:8,p:1,maxmem:64*1024*1024},DAY=86400000,LIFE=30*DAY
const digest=t=>createHash('sha256').update(t).digest('base64url')
export async function hashPassword(password){
 const salt=randomBytes(16)
 return `scrypt$${params.N}$${salt.toString('base64url')}$${(await derive(password.normalize('NFKC'),salt,32,params)).toString('base64url')}`
}
async function verify(password,stored){
 if(!stored.startsWith('scrypt$'))return false
 const [,N,salt,key]=stored.split('$'),expected=Buffer.from(key,'base64url')
 return timingSafeEqual(await derive(password.normalize('NFKC'),Buffer.from(salt,'base64url'),32,{...params,N:+N}),expected)
}
export const passwordRule=p=>{
 need(typeof p==='string'&&p.length>=10,400,'Password needs at least 10 characters')
 need(p.length<=200,400,'Password can have at most 200 characters')
 return p
}
export function username(value){
 const name=text(value,'Username',{min:2,max:32})
 need(/^[a-z0-9_.]+$/i.test(name),400,'Usernames can use letters, numbers, dots and underscores')
 need(!['everyone','here'].includes(name.toLowerCase()),400,'That username is reserved')
 return name.toLowerCase()
}
export function auth(db){
 const decoy=hashPassword(randomBytes(12).toString('hex'))
 return {
  async check(name,password){
   const user=typeof name==='string'?db.get('select id,password from users where username=?',name.trim()):undefined
   // Always do the same work, so timing does not reveal which usernames exist.
   const ok=await verify(typeof password==='string'?password.slice(0,200):'',user?.password??await decoy)
   need(user&&ok,401,'Wrong username or password')
   return user.id
  },
  confirm:async(id,password)=>need(typeof password==='string'&&await verify(password.slice(0,200),db.get('select password from users where id=?',id).password),403,'Wrong password'),
  issue(user,agent=''){
   const token=randomBytes(32).toString('base64url'),now=Date.now()
   db.run('delete from sessions where seen<?',now-LIFE)
   db.run('insert into sessions(hash,user_id,created,seen,agent) values(?,?,?,?,?)',digest(token),user,now,now,String(agent).slice(0,200))
   return token
  },
  session(token){
   if(typeof token!=='string'||token.length!==43)return
   const hash=digest(token),s=db.get('select user_id,seen from sessions where hash=?',hash),now=Date.now()
   if(!s||s.seen<now-LIFE)return
   if(now-s.seen>DAY/24)db.run('update sessions set seen=? where hash=?',now,hash)
   return {user:s.user_id,hash}
  }
 }
}
