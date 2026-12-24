// What passing a stream on saves and costs, with three viewers. Run: npm run pass:chat
// The shared picture is drawn from the clock and carries the time in a bar code, so each viewer can
// work out the delay and compare what arrived with the exact original.
import {chromium} from 'playwright'
import {start} from './helpers.js'
const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-renderer-backgrounding','--disable-background-timer-throttling']})
const setup=help=>{
 localStorage.setItem('chat.pass',help);const W=854,H=480,Real=RTCPeerConnection
 window.pcs=[];window.RTCPeerConnection=class extends Real{constructor(...a){super(...a);pcs.push(this)}}
 const draw=(g,t)=>{
  const p=t/1000;g.fillStyle='#26303c';g.fillRect(0,0,W,H)
  for(let i=0;i<40;i++){g.fillStyle=`hsl(${i*37%360} 55% ${35+i%5*8}%)`;g.fillRect((i*97+p*(30+i%7*25))%(W+60)-60,60+(i*53)%380,60,34)}
  g.fillStyle='#fff';g.font='16px sans-serif';for(let i=0;i<9;i++)g.fillText('Small text line '+i+' moves slowly so detail matters',20+i*8,100+i*42-(p*12)%42)
  for(let b=0;b<24;b++){g.fillStyle=t>>b&1?'#fff':'#000';g.fillRect(b*32,0,32,32)}
 }
 const now=()=>Date.now()%0xffffff
 navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),stream=c.captureStream(24);draw(g,now());const timer=setInterval(()=>draw(g,now()),1000/24);stream.getVideoTracks()[0].addEventListener('ended',()=>clearInterval(timer));window.stopDrawing=()=>clearInterval(timer);return stream}
 window.sample=ms=>new Promise(ok=>{
  const v=document.querySelector('.stream.screen video'),c=new OffscreenCanvas(W,H),g=c.getContext('2d',{willReadFrequently:true}),o=new OffscreenCanvas(W,H).getContext('2d',{willReadFrequently:true}),delay=[],psnr=[],end=performance.now()+ms;let n=0,skipped=0
  const step=()=>{
   const at=now();g.drawImage(v,0,0,W,H);const bar=g.getImageData(0,16,W,1).data;let t=0;for(let b=0;b<24;b++)if(bar[(b*32+16)*4]>128)t+=2**b
   const d=at-t;if(d>=0&&d<3000){delay.push(d);if(n++%6===0){draw(o,t);const a=g.getImageData(0,40,W,H-40).data,b=o.getImageData(0,40,W,H-40).data;let e=0;for(let i=0;i<a.length;i+=4){const y=.299*(a[i]-b[i])+.587*(a[i+1]-b[i+1])+.114*(a[i+2]-b[i+2]);e+=y*y}psnr.push(10*Math.log10(65025/(e/(a.length/4))))}}else skipped++
   performance.now()<end?v.requestVideoFrameCallback(step):ok({delay:delay.sort((a,b)=>a-b)[delay.length>>1],psnr:+(psnr.reduce((a,b)=>a+b,0)/psnr.length).toFixed(1),frames:delay.length,skipped,size:v.videoWidth+'x'+v.videoHeight})
  };v.requestVideoFrameCallback(step)
 })
 window.sent=async()=>{let n=0;for(const pc of pcs)if(pc.connectionState==='connected')for(const r of (await pc.getStats()).values())if(r.type==='outbound-rtp'&&r.kind==='video')n+=r.bytesSent;return {n,at:performance.now()}}
}
try{
 const w=await s.world(),people=[w.owner,...await Promise.all(['ann','bob','cat'].map(n=>s.user(n,w.code)))]
 const all=await Promise.all(people.map(async(u,n)=>{const c=await browser.newContext(),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();await p.addInitScript(setup,n===1);await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p})),[a,...rest]=all
 for(const once of [false,true]){
  await a.getByRole('button',{name:'Share screen'}).click();await a.getByLabel('Save my upload').setChecked(once);await a.getByRole('button',{name:'Choose what to share'}).click()
  for(const p of rest){const b=p.getByRole('button',{name:'Watch',exact:true});await Promise.race([b.click(),p.locator('.stream.screen video').waitFor()]);await p.waitForFunction(()=>document.querySelector('.stream.screen video')?.currentTime>.3)}
  await a.waitForTimeout(7000);const from=await Promise.all(all.map(p=>p.evaluate(()=>sent())))
  const seen=await Promise.all(rest.map(p=>p.evaluate(()=>sample(9000)))),to=await Promise.all(all.map(p=>p.evaluate(()=>sent())))
  console.log(once?'Passed on':'Direct','· upload kbps',all.map((_,i)=>Math.round((to[i].n-from[i].n)*8/(to[i].at-from[i].at))).join(' / '));console.table(seen)
  await a.getByRole('button',{name:'Stop sharing'}).click();await a.evaluate(()=>stopDrawing());for(const p of rest)await p.locator('.stream.screen').waitFor({state:'detached'})
 }
}finally{await browser.close();await s.stop()}
