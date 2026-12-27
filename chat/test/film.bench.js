// What a film transfer does to a voice call that shares the same upload. Linux only. Run: npm run film:chat [kbps]
// Runs inside a private network namespace, so the computer's own connection is never touched.
import {spawnSync} from 'node:child_process'
import {writeFileSync,rmSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const kbps=Math.trunc(+process.argv[2])||3000
if(!process.env.THROTTLED){
 const setup=`set -e;ip link set lo up;ip link add dummy0 type dummy;ip addr add 10.9.0.1/24 dev dummy0;ip link set dummy0 up;ip route add default dev dummy0;tc qdisc add dev lo root handle 1: prio;tc qdisc add dev lo parent 1:3 handle 30: netem rate ${kbps}kbit delay 15ms limit 200;tc filter add dev lo parent 1: protocol ip u32 match ip protocol 17 0xff flowid 1:3;exec "$0" "$@"`
 process.exit(spawnSync('unshare',['-rn','sh','-c',setup,process.execPath,...process.argv.slice(1)],{stdio:'inherit',env:{...process.env,THROTTLED:'1'}}).status??1)
}
const path='/tmp/openstream-film-bench-'+process.pid+'.webm',clip=readFileSync('fixtures/clock.webm'),size=60<<20,head=Buffer.alloc(9);head[0]=0xec;head.writeUInt32BE(0x01000000,1);head.writeUInt32BE(size,5);writeFileSync(path,Buffer.concat([clip,head,Buffer.alloc(size,7)]))
async function trial(polite){
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']})
 try{
  const w=await s.world(),pages=[]
  for(const u of [w.owner,await s.user('ann',w.code)]){const c=await browser.newContext(),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage()
   await p.addInitScript(polite=>{const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends R{constructor(...a){super(...a);pcs.push(this)}}
    // Without the speed control: every speed it works out becomes the highest one.
    if(!polite){const {max,min}=Math;Math.max=(...a)=>a[0]===30000?2e8:max(...a);Math.min=(...a)=>a[0]===2e8?2e8:min(...a)}
    window.stat=async()=>{const o={};for(const pc of pcs)if(pc.connectionState==='connected')for(const r of (await pc.getStats()).values()){if(r.type==='inbound-rtp'&&r.kind==='audio')Object.assign(o,{lost:r.packetsLost,got:r.packetsReceived,delay:r.jitterBufferDelay,out:r.jitterBufferEmittedCount,hidden:r.concealedSamples,all:r.totalSamplesReceived});if(r.type==='remote-inbound-rtp'&&r.kind==='audio')o.rtt=r.roundTripTime}return o}},polite)
   await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();pages.push(p)}
  const [a,b]=pages;await b.evaluate(()=>{window.ann=true});await a.waitForTimeout(4000)
  const measure=async sec=>{const x=await b.evaluate(()=>stat()),done0=await b.evaluate(()=>document.querySelector('.getting progress')?.value??0),rtts=[];for(let i=0;i<sec;i++){await a.waitForTimeout(1000);rtts.push((await a.evaluate(()=>stat())).rtt*1000)}const y=await b.evaluate(()=>stat()),done1=await b.evaluate(()=>document.querySelector('.getting progress')?.value??0);rtts.sort((p,q)=>p-q);return {'voice round trip (ms)':Math.round(rtts[rtts.length>>1]),'voice lost (%)':+(100*(y.lost-x.lost)/Math.max(1,y.got-x.got+y.lost-x.lost)).toFixed(1),'voice filled in (%)':+(100*(y.hidden-x.hidden)/(y.all-x.all)).toFixed(1),'film (kbps)':Math.round((done1-done0)*8/sec/1000)}}
  const before=await measure(6);await a.getByLabel('Watch a file together',{exact:true}).first().setInputFiles(path);await b.getByRole('button',{name:/Get it from owner/}).click();await a.locator('.party').getByRole('button',{name:'Send',exact:true}).click();await a.waitForTimeout(8000)
  return {before,during:await measure(12)}
 }finally{await browser.close();await s.stop()}
}
const rows={};try{const with_=await trial(true),without=await trial(false);rows['call alone']=with_.before;rows['film, with speed control']=with_.during;rows['film, without']=without.during}finally{rmSync(path,{force:true})}
console.log(kbps+' kbps upload');console.table(rows)
