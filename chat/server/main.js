import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {createApp} from './app.js'
const {PORT=4790,HOST='127.0.0.1',ORIGIN,DATA='chat-data',OPEN_REGISTRATION,TRUST_PROXY}=process.env
if(!ORIGIN&&!['127.0.0.1','localhost','::1'].includes(HOST)){
 console.error('Set ORIGIN to the public address (for example https://chat.example.com) before listening on '+HOST)
 process.exit(1)
}
mkdirSync(DATA,{recursive:true,mode:0o700})
const app=createApp({database:join(DATA,'chat.db'),origin:ORIGIN,open:OPEN_REGISTRATION==='1',trustProxy:TRUST_PROXY==='1',publicDir:process.env.PUBLIC_DIR||'chat/public'})
const port=await app.listen(+PORT,HOST)
console.log('OpenStream Chat is ready at '+(ORIGIN||'http://127.0.0.1:'+port))
for(const s of ['SIGINT','SIGTERM'])process.once(s,()=>app.close().then(()=>process.exit(0)))
