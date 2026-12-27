// Measures real upload for voice and a shared screen. Run: npm run bench:chat
import {chromium} from 'playwright'
import {start} from './helpers.js'
const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']})
try{
 const w=await s.world(),users=[w.owner,await s.user('ann',w.code),await s.user('bob',w.code)]
 const pages=await Promise.all(users.map(async u=>{
  const c=await browser.newContext(),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])
  const p=await c.newPage();await p.addInitScript(()=>{const R=RTCPeerConnection;window.pcs=[];window.RTCPeerConnection=class extends R{constructor(...a){super(...a);pcs.push(this)}}
   window.sent=async()=>{const o={audio:0,video:0,wire:0};for(const pc of pcs)if(pc.connectionState==='connected')for(const r of (await pc.getStats()).values()){if(r.type==='outbound-rtp')o[r.kind]+=r.bytesSent;if(r.type==='transport')o.wire+=r.bytesSent}return o}})
  await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();return p}))
 const [a,b,c]=pages
 await a.waitForFunction(()=>pcs.filter(p=>p.connectionState==='connected').length===2)
 const rate=async(label,seconds=8)=>{await a.waitForTimeout(3000);const x=await a.evaluate(()=>sent()),t=Date.now();await a.waitForTimeout(seconds*1000);const y=await a.evaluate(()=>sent()),ms=Date.now()-t;console.log(label.padEnd(34),Object.keys(x).map(k=>`${k} ${Math.round((y[k]-x[k])*8/ms)} kbps`).join('  '))}
 await rate('Voice to 2 people, test tone')
 await a.getByRole('button',{name:'Mute',exact:true}).click();await rate('Voice to 2 people, muted')
 await a.getByRole('button',{name:'Share screen'}).click();await a.getByRole('button',{name:'Choose what to share'}).click();await b.getByRole('button',{name:'Watch',exact:true}).waitFor();await rate('Movie share, nobody watching')
 await b.getByRole('button',{name:'Watch',exact:true}).click();await rate('Movie share, 1 watching')
 await c.getByRole('button',{name:'Watch',exact:true}).click();await rate('Movie share, 2 watching')
}finally{await browser.close();await s.stop()}
