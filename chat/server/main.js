import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createApp} from './app.js'
import {stunServer} from './stun.js'
const {PORT=4790,HOST='127.0.0.1',ORIGIN,DATA='chat-data',OPEN_REGISTRATION,TRUST_PROXY,ICE_SERVERS,TURN_URLS,TURN_SECRET,STUN_PORT=ORIGIN?'3478':'0',VOICE_LIMIT='10',MAX_UPLOAD_MB='25',USER_QUOTA_MB='2048'}=process.env
async function main(){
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
 mkdirSync(DATA,{recursive:true,mode:0o700})
 const app=createApp({filesDir:join(DATA,'files'),maxFile:+MAX_UPLOAD_MB*1048576,quota:+USER_QUOTA_MB*1048576,database:join(DATA,'chat.db'),origin:ORIGIN,open:OPEN_REGISTRATION==='1',trustProxy:TRUST_PROXY==='1',voice:{ice,limit:+VOICE_LIMIT,turn:TURN_URLS?{urls:TURN_URLS.split(','),secret:TURN_SECRET}:undefined},publicDir:process.env.PUBLIC_DIR||'chat/public'})
 const port=await app.listen(+PORT,HOST)
 console.log('OpenStream Chat is ready at '+(ORIGIN||'http://127.0.0.1:'+port))
 for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>(stun?.close(),app).close().then(()=>process.exit(0)))
}
main().catch(e=>{console.error(e.code==='EADDRINUSE'?`Port ${PORT} is already in use. OpenStream Chat may already be running.`:e);process.exit(1)})
