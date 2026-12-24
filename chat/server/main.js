import {existsSync,mkdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {createApp} from './app.js'
import {open} from './db.js'
import {hashPassword} from './auth.js'
import {stunServer} from './stun.js'
import {backup,daily} from './backup.js'
const {PORT=4790,HOST='127.0.0.1',ORIGIN,DATA='chat-data',OPEN_REGISTRATION,TRUST_PROXY,ICE_SERVERS,TURN_URLS,TURN_SECRET,STUN_PORT=ORIGIN?'3478':'0',VOICE_LIMIT='10',MAX_UPLOAD_MB='25',USER_QUOTA_MB='2048',BACKUP_DIR,BACKUP_KEEP='7',PUSH}=process.env
// Run on the server computer: node chat/host.cjs reset-password NAME
async function resetPassword(name){
 const path=join(DATA,'chat.db')
 if(!name||!existsSync(path))throw Error(name?'No database found in '+DATA:'Give a username')
 const db=open(path),user=db.get('select id from users where username=?',name)
 try{
  if(!user)throw Error('Nobody uses that username')
  const password=randomBytes(12).toString('base64url'),hash=await hashPassword(password)
  db.tx(()=>{db.run('update users set password=? where id=?',hash,user.id);for(const t of ['sessions','totp','recovery'])db.run(`delete from ${t} where user_id=?`,user.id)})
  console.log(`Temporary password for ${name}: ${password}\nTwo-step sign-in is off for them. Ask them to sign in and change it. Restart the server to disconnect devices that are still online.`)
 }finally{db.close()}
}
// Run on the server computer, also while the server is running: node chat/host.cjs backup FOLDER
async function runBackup(arg){
 const auto=arg==='--auto',dir=auto?BACKUP_DIR:arg||BACKUP_DIR
 if(!dir)throw Error('Give a folder for the backup, or set BACKUP_DIR')
 const keep=Math.max(1,Math.trunc(+BACKUP_KEEP)||7),r=await backup(DATA,dir,auto?{kind:'auto',keep}:{})
 console.log(`Backed up to ${r.path} with ${r.files} files${r.missing?`. ${r.missing} files were missing or deleted meanwhile`:''}`)
}
async function main(){
 if(process.argv[2]==='backup')return runBackup(process.argv[3])
 if(process.argv[2]==='reset-password')return resetPassword(process.argv[3])
 if(!ORIGIN&&!['127.0.0.1','localhost','::1'].includes(HOST)){
  console.error('Set ORIGIN to the public address (for example https://chat.example.com) before listening on '+HOST)
  process.exit(1)
 }
 // Answer address lookups ourselves, so calls between networks need no outside service.
 const ice=ICE_SERVERS?JSON.parse(ICE_SERVERS):[]
 let stun
 if(+STUN_PORT&&ORIGIN)try{stun=await stunServer(+STUN_PORT,process.env.STUN_HOST||'0.0.0.0');ice.push({urls:`stun:${new URL(ORIGIN).hostname}:${STUN_PORT}`})}
 catch(e){console.error(`Address lookup is off: UDP port ${STUN_PORT} is unavailable (${e.code})`)}
 if(!!TURN_URLS!==!!TURN_SECRET){console.error('Set both TURN_URLS and TURN_SECRET');process.exit(1)}
 if(PUSH==='1'&&!ORIGIN?.startsWith('https:'))console.error('PUSH needs an https ORIGIN, so it is off')
 mkdirSync(DATA,{recursive:true,mode:0o700})
 const app=createApp({filesDir:join(DATA,'files'),maxFile:+MAX_UPLOAD_MB*1048576,quota:+USER_QUOTA_MB*1048576,database:join(DATA,'chat.db'),origin:ORIGIN,open:OPEN_REGISTRATION==='1',trustProxy:TRUST_PROXY==='1',voice:{ice,limit:+VOICE_LIMIT,turn:TURN_URLS?{urls:TURN_URLS.split(','),secret:TURN_SECRET}:undefined},push:PUSH==='1'&&ORIGIN?.startsWith('https:')?{contact:new URL(ORIGIN).origin}:undefined,publicDir:process.env.PUBLIC_DIR||'chat/public'})
 const port=await app.listen(+PORT,HOST)
 console.log('OpenStream Chat is ready at '+(ORIGIN||'http://127.0.0.1:'+port))
 if(app.setupCode())console.log('Nobody has an account yet. Setup code for the first one: '+app.setupCode())
 if(BACKUP_DIR)daily(BACKUP_DIR)
 for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>(stun?.close(),app).close().then(()=>process.exit(0)))
}
main().catch(e=>{console.error(e.code==='EADDRINUSE'?`Port ${PORT} is already in use. OpenStream Chat may already be running.`:e);process.exit(1)})
