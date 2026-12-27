// Many people in one busy server. Run: npm run load:chat [people]
import {performance} from 'node:perf_hooks'
import WebSocket from 'ws'
import {start} from './helpers.js'
const N=+process.argv[2]||300,s=await start(),w=await s.world(),{db,ctx}=s.app
const now=Date.now(),clients=[];let got=0,last=0,bytes=0
db.tx(()=>{for(let i=0;i<N;i++){const id=db.id();db.run('insert into users(id,username,display,password,created) values(?,?,?,?,?)',id,'u'+i,'User '+i,'x',now);db.run('insert into members(server_id,user_id,joined) values(?,?,?)',w.server,id,now);clients.push({id,cookie:'openstream_session='+ctx.auth.issue(id)})}})
const pct=(a,p)=>a.sort((x,y)=>x-y)[Math.floor((a.length-1)*p)].toFixed(1)
let t=performance.now()
await Promise.all(clients.map(c=>new Promise((ok,no)=>{const ws=c.ws=new WebSocket(s.base.replace('http','ws')+'/gateway',{origin:s.base,headers:{cookie:c.cookie}});ws.on('error',no);ws.on('message',d=>{bytes+=d.length;const type=d.subarray(9,16).toString();if(type==='ready",')ok();if(type==='message'){got++;last=performance.now()}if(type==='sync","')c.synced?.()})})))
console.log(`${N} people connected in ${Math.round(performance.now()-t)} ms`)
const lag=[];let beat=performance.now();const timer=setInterval(()=>{const n=performance.now();lag.push(n-beat-10);beat=n},10)
const post=[];got=0
for(let i=0;i<200;i++){const a=performance.now();ctx.post(clients[i%N].id,w.general,{content:'Load message '+i});post.push(performance.now()-a);await new Promise(r=>setTimeout(r,10))}
while(got<200*N)await new Promise(r=>setTimeout(r,5))
console.log(`Message to everyone: median ${pct(post,.5)} ms, 95% ${pct(post,.95)} ms of server time. ${got} deliveries`)
lag.length=0;bytes=0;t=performance.now()
const all=Promise.all(clients.map(c=>new Promise(r=>c.synced=r)))
await w.owner.call('PATCH','/servers/'+w.server,{name:'Renamed'});await all
console.log(`Change everyone must see: ${Math.round(performance.now()-t)} ms, ${(bytes/1048576).toFixed(1)} MB sent, longest server stall ${Math.max(0,...lag).toFixed(0)} ms`)
t=performance.now();for(let i=0;i<20;i++)ctx.snapshot(clients[i].id);console.log(`One person's full view: ${((performance.now()-t)/20).toFixed(2)} ms, ${(JSON.stringify(ctx.snapshot(clients[0].id)).length/1024).toFixed(0)} KB`)
clearInterval(timer);for(const c of clients)c.ws.terminate();await s.stop()
