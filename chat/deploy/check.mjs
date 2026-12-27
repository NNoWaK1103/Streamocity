// Checks a freshly started, empty deployment on this computer. Used by CI. It creates an account.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import WebSocket from 'ws'
import {chromium} from 'playwright'
const base='https://localhost',compose=(...a)=>execFileSync('docker',['compose','-f','chat/deploy/compose.yml','--profile','relay',...a],{encoding:'utf8'})
let cookie=''
const call=async(method,path,body)=>{const r=await fetch(base+'/api'+path,{method,headers:{origin:base,cookie,...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)}),c=r.headers.get('set-cookie');if(c){assert.match(c,/Secure/);cookie=c.split(';')[0]}assert.ok(r.ok,path+' '+r.status);return r.json()}
assert.equal((await call('GET','/setup')).first,true)
assert.equal((await fetch(base+'/api/register',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({username:'stranger',password:'correct horse stranger'})})).status,403)
const setup=/Setup code for the first one: (\S+)/.exec(compose('logs','--no-log-prefix','chat'))[1]
await call('POST','/register',{username:'owner',password:'correct horse owner',setup});await call('POST','/servers',{name:'Home'})
const ws=new WebSocket('wss://localhost/gateway',{origin:base,headers:{cookie}}),got=type=>new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('No '+type)),5000);ws.on('message',d=>{const m=JSON.parse(d);if(m.type===type){clearTimeout(t);ok(m.data)}})})
const ready=await got('ready'),lounge=ready.channels.find(c=>c.kind==='voice'),joined=got('voice:ready');ws.send(JSON.stringify({type:'voice:join',data:{channel:lounge.id}}))
const {ice}=await joined,turn=ice.filter(s=>s.credential);assert.equal(turn.length,1);ws.close()
const browser=await chromium.launch()
try{
 const p=await browser.newPage(),kinds=await p.evaluate(async iceServers=>{const pc=new RTCPeerConnection({iceServers,iceTransportPolicy:'relay'}),out=[];pc.createDataChannel('x');pc.onicecandidate=e=>e.candidate&&out.push(e.candidate.type);await pc.setLocalDescription();for(let i=0;i<80&&!out.length;i++)await new Promise(r=>setTimeout(r,100));pc.close();return out},turn)
 assert.ok(kinds.includes('relay'),'the relay gave no address')
}finally{await browser.close()}
assert.notEqual(compose('exec','-T','chat','id','-u').trim(),'0');assert.match(compose('exec','-T','chat','node','host.cjs','backup','/backups'),/Backed up/)
compose('restart','chat');for(let i=0;;i++){try{assert.equal((await call('GET','/setup')).first,false);break}catch(e){if(i>30)throw e;await new Promise(r=>setTimeout(r,500))}}
console.log('Hosting: HTTPS, secure sign in, live events, relay, backup and restart passed')
