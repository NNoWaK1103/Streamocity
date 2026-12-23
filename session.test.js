import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const server=spawn(process.execPath,['host.cjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'4791',ICE_SERVERS:'[]'}});
const url='http://127.0.0.1:4791/';
let browser;
try{
 await once(server.stdout,'data');
 browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns']});
 async function page(blocked){
  let p=await browser.newPage();
  p.setDefaultTimeout(13000);
  await p.context().grantPermissions(['camera']);
  await p.addInitScript(block=>{
   const rtc=RTCPeerConnection;
   window.RTCPeerConnection=class extends rtc{constructor(){super({iceServers:[],iceTransportPolicy:block?'relay':'all'});window.pc=this}};
   navigator.mediaDevices.getDisplayMedia=async()=>{
    if(window.cancelPicker)throw new DOMException("sensitive","NotAllowedError");
    const media=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
    window.fakeVideo=media.getVideoTracks()[0];
    return media;
   }
  },blocked);
  await p.goto(url);
  return p;
 }
 async function share(p){
  await p.selectOption('#route',{index:2});await p.click('#share');
 }
 async function pass(a,b){
  await a.waitForSelector('#download');
  const data=await a.evaluate(async()=>await(await fetch(document.querySelector('#download').href)).text());
  await b.setInputFiles('#incoming',{name:'message.json',mimeType:'application/json',buffer:Buffer.from(data)});
 }
 const report=async p=>{
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#saveStats')])
  const raw=readFileSync(await d.path(),'utf8')
  assert(!/sensitive|candidate:|sdp|ice-pwd|https?:|127\.0\.0\.1|message\.json/i.test(raw))
  return JSON.parse(raw)
 }
 const restart=async p=>{
  await Promise.all([p.waitForEvent('load'),p.click('#again')])
  assert(await p.isDisabled('#saveStats'))
  assert.equal(await p.getAttribute('#download','href'),null)
 }
 const f=await page(true)
 await share(f);await f.waitForSelector('#end')
 const failed=await report(f)
 assert.equal(failed.session.end.reason,'route')
 assert.equal(failed.samples.length,0)
 assert.equal(await f.evaluate(()=>fakeVideo.readyState),'ended')
 await restart(f)
 await f.evaluate(()=>window.cancelPicker=true)
 await share(f);await f.waitForSelector('#end')
 assert.equal((await report(f)).session.end.reason,'cancelled')
 await restart(f)
 await f.setInputFiles('#incoming',{name:'message.json',mimeType:'application/json',buffer:Buffer.from('sensitive')})
 await f.waitForSelector('#end')
 assert.equal((await report(f)).session.end.reason,'file')
 await f.click('#discard');await f.waitForSelector('#share')
 await f.close()
 console.log('PASS blocked route, cancellation, invalid file, report privacy')
 const h=await page(false),v=await page(false)
 await share(h);await pass(h,v);await pass(v,h)
 await Promise.all([h,v].map(p=>p.waitForSelector('#saveStats:enabled')))
 assert.match(await h.innerText('#audioHint'),/No shared audio/)
 assert.match(await v.innerText('#audioHint'),/No audio track/)
 assert((await report(v)).session.firstFrameMs>=0)
 await v.evaluate(()=>{
  Object.defineProperty(pc,'connectionState',{value:'disconnected',configurable:true})
  pc.dispatchEvent(new Event('connectionstatechange'))
 })
 assert.match(await v.innerText('#note'),/interrupted/)
 await v.evaluate(()=>{delete pc.connectionState;pc.dispatchEvent(new Event('connectionstatechange'))})
 assert.match(await v.innerText('#status'),/connected/)
 await h.evaluate(()=>{fakeVideo.stop();fakeVideo.dispatchEvent(new Event('ended'))})
 await h.waitForSelector('#end')
 const log=await report(h)
 assert.equal(log.session.end.reason,'stopped')
 assert(log.samples.some(s=>s.path==='direct'))
 assert.equal(log.session.audio.captured,false)
 await v.evaluate(()=>{Object.defineProperty(pc,'connectionState',{value:'failed'});pc.dispatchEvent(new Event('connectionstatechange'))})
 await v.waitForSelector('#end')
 assert((await report(v)).samples.length>0)
 const viewer=await report(v)
 await h.click('summary')
 await h.setInputFiles('#compare',[log,viewer].map((data,i)=>({name:i+'.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))})))
 await h.waitForSelector('#results tr')
 assert.match(await h.innerText('#results'),/Sender.*Viewer/)
 await restart(h);await restart(v)
 assert.equal(await h.locator('#route').evaluate(el=>el.selectedIndex),2)
 await share(h);await pass(h,v);await pass(v,h)
 await v.waitForSelector('#saveStats:enabled')
 await h.click('#stop')
 const fresh=await report(h)
 assert.equal(fresh.session.end.reason,'left')
 assert.equal(fresh.session.events.filter(e=>e.stage==='invite-ready').length,1)
 assert.equal(await h.evaluate(()=>fakeVideo.readyState),'ended')
 console.log('PASS missing audio, interruption, peer failure, stop, save and fresh Pair')
}finally{await browser?.close();server.kill()}
