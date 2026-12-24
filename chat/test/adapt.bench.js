// One viewer on a throttled connection, with and without adapting. Linux only. Run: npm run adapt:chat [kbps] [fixed|browser|adapt]
// Runs inside a private network namespace, so the computer's own connection is never touched.
import {spawnSync} from 'node:child_process'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const kbps=Math.trunc(+process.argv[2])||300,only=process.argv[3]
if(!process.env.THROTTLED){
 const setup=`set -e;ip link set lo up;ip link add dummy0 type dummy;ip addr add 10.9.0.1/24 dev dummy0;ip link set dummy0 up;ip route add default dev dummy0;tc qdisc add dev lo root handle 1: prio;tc qdisc add dev lo parent 1:3 handle 30: netem rate ${kbps}kbit delay 40ms limit 60;tc filter add dev lo parent 1: protocol ip u32 match ip protocol 17 0xff flowid 1:3;exec "$0" "$@"`
 process.exit(spawnSync('unshare',['-rn','sh','-c',setup,process.execPath,...process.argv.slice(1)],{stdio:'inherit',env:{...process.env,THROTTLED:'1'}}).status??1)
}
async function trial(mode){
 const adapt=mode==='adapt'
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']})
 try{
  const w=await s.world(),pages=[]
  for(const u of [w.owner,await s.user('ann',w.code)]){
   const c=await browser.newContext(),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage()
   // The browser's own alternative: let it lower the resolution to protect motion.
   if(mode==='browser')await p.addInitScript(()=>{const set=RTCRtpSender.prototype.setParameters;RTCRtpSender.prototype.setParameters=function(q){if(this.track?.kind==='video')q.degradationPreference='maintain-framerate';return set.call(this,q)}})
   await p.addInitScript(()=>{const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends R{constructor(...a){super(...a);pcs.push(this)}}
    // A detailed moving picture, because the browser's own test pattern is too easy to compress.
    navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=854;c.height=480;const g=c.getContext('2d'),n=document.createElement('canvas');n.width=1200;n.height=700;const h=n.getContext('2d');for(let i=0;i<9000;i++){h.fillStyle=`hsl(${i*37%360} 60% ${20+i%60}%)`;h.fillRect(i*71%1200,i*131%700,14,9)}let t=0;setInterval(()=>{t++;g.drawImage(n,-170+170*Math.sin(t/25),-110+110*Math.cos(t/31))},41);return c.captureStream(24)}
    window.video=async type=>{for(const pc of pcs)for(const r of (await pc.getStats()).values())if(r.type===type&&r.kind==='video')return {frames:r.framesDecoded??r.framesEncoded,at:r.timestamp,width:r.frameWidth,height:r.frameHeight,freeze:r.totalFreezesDuration,bytes:r.bytesReceived,why:r.qualityLimitationReason}}})
   await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();pages.push(p)}
  const [a,b]=pages
  await a.getByRole('button',{name:'Share screen'}).click();if(!adapt)await a.getByLabel('Shrink the picture').uncheck();await a.getByRole('button',{name:'Choose what to share'}).click()
  await b.getByRole('button',{name:'Watch',exact:true}).click();await b.waitForFunction(()=>document.querySelector('.stream video')?.videoWidth>0);
  await b.waitForTimeout(16000);const x=await b.evaluate(()=>video('inbound-rtp'));await b.waitForTimeout(12000);const y=await b.evaluate(()=>video('inbound-rtp')),why=(await a.evaluate(()=>video('outbound-rtp'))).why,sec=(y.at-x.at)/1000
  const rate=(y.bytes-x.bytes)*8/sec/1000;if(rate>kbps)throw Error(`The throttle is not working: received ${Math.round(rate)} kbps`)
  return `${mode.padEnd(8)}  ${y.width}x${y.height}  ${((y.frames-x.frames)/sec).toFixed(1)} fps  ${Math.round((y.bytes-x.bytes)*8/sec/1000)} kbps  frozen ${(y.freeze-x.freeze).toFixed(1)} s of ${sec.toFixed(0)}  limit: ${why}`
 }finally{await browser.close();await s.stop()}
}
console.log(`Movie preset over a ${kbps} kbps upload`)
for(const mode of only?[only]:['fixed','browser','adapt'])console.log(await trial(mode))
