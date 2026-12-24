// Upload of the person sharing with three viewers, sent directly or passed on. Run: npm run pass:chat
import {chromium} from 'playwright'
import {start} from './helpers.js'
const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']})
try{
 const w=await s.world(),people=[w.owner,...await Promise.all(['ann','bob','cat'].map(n=>s.user(n,w.code)))]
 const [a,...rest]=await Promise.all(people.map(async(u,n)=>{
  const c=await browser.newContext(),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage()
  await p.addInitScript(help=>{localStorage.setItem('chat.pass',help);const Real=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends Real{constructor(...a){super(...a);pcs.push(this)}}
   window.video=async()=>{let sent=0,frames=0,size='';for(const pc of pcs)if(pc.connectionState==='connected')for(const r of (await pc.getStats()).values()){if(r.type==='outbound-rtp'&&r.kind==='video')sent+=r.bytesSent;if(r.type==='inbound-rtp'&&r.kind==='video'){frames+=r.framesDecoded;size=r.frameWidth+'x'+r.frameHeight}}return {sent,frames,size,at:performance.now()}}},n===1)
  await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p
 }))
 for(const once of [false,true]){
  await a.getByRole('button',{name:'Share screen'}).click();await a.getByLabel('Save my upload').setChecked(once);await a.getByRole('button',{name:'Choose what to share'}).click()
  for(const p of rest){const b=p.getByRole('button',{name:'Watch',exact:true});await Promise.race([b.click(),p.locator('.stream.screen video').waitFor()]);await p.waitForFunction(()=>document.querySelector('.stream.screen video')?.currentTime>.3)}
  await a.waitForTimeout(5000);const all=[a,...rest],from=await Promise.all(all.map(p=>p.evaluate(()=>video())));await a.waitForTimeout(8000);const to=await Promise.all(all.map(p=>p.evaluate(()=>video())))
  const sec=i=>(to[i].at-from[i].at)/1000
  console.log(JSON.stringify({once,uploadKbps:all.map((_,i)=>Math.round((to[i].sent-from[i].sent)*8/1000/sec(i))),receivedFps:rest.map((_,i)=>+((to[i+1].frames-from[i+1].frames)/sec(i+1)).toFixed(1)),size:rest.map((_,i)=>to[i+1].size)}))
  await a.getByRole('button',{name:'Stop sharing'}).click();for(const p of rest)await p.locator('.stream.screen').waitFor({state:'detached'})
 }
}finally{await browser.close();await s.stop()}
