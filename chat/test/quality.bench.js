// Compares codecs and sizes through a real browser connection. Every received frame is scored against the exact frame that was sent.
// LOOKS=Clean,Detail also scores the display filters. The ssim column is the browser's own enlargement.
// npm run quality:chat            all combinations
// npm run quality:chat -- AV1 480 350000   just one
// FPS=60 npm run quality:chat -- VP9 720 1500000   at another frame rate
import {build} from 'esbuild'
import {createServer} from 'node:http'
import {chromium} from 'playwright'
const page=`
import {configureVideo} from './pipeline.js'
import {ordered} from './codecs.js'
import {renderer} from './renderer.js'
const W=1280,H=720,FPS=${+(process.env.FPS??24)},canvas=()=>Object.assign(document.createElement('canvas'),{width:W,height:H})
const random=seed=>()=>(seed=Math.imul(seed^seed>>>15,seed|1),seed^=seed+Math.imul(seed^seed>>>7,seed|61),((seed^seed>>>14)>>>0)/4294967296)
// Natural pictures have detail at every size, strongest at the largest.
function texture(w,h,seed,tint){
 const out=Object.assign(document.createElement('canvas'),{width:w,height:h}),g=out.getContext('2d'),r=random(seed);g.fillStyle='#777';g.fillRect(0,0,w,h)
 for(let cell=512;cell>=2;cell/=2){
  const n=Object.assign(document.createElement('canvas'),{width:Math.ceil(w/cell)+1,height:Math.ceil(h/cell)+1}),q=n.getContext('2d'),d=q.createImageData(n.width,n.height)
  for(let i=0;i<d.data.length;i+=4){const v=r()*255;d.data[i]=v*tint[0];d.data[i+1]=v*tint[1];d.data[i+2]=v*tint[2];d.data[i+3]=255}
  q.putImageData(d,0,0);g.globalAlpha=.42;g.drawImage(n,0,0,n.width*cell,n.height*cell)
 }
 g.globalAlpha=1;return out
}
const back=texture(2048,1152,3,[.8,.9,1]),front=texture(512,512,9,[1,.8,.6]),grain=[1,2,3,4,5,6].map(i=>{const c=canvas(),g=c.getContext('2d'),d=g.createImageData(W,H),r=random(i*77);for(let k=0;k<d.data.length;k+=4){d.data[k]=d.data[k+1]=d.data[k+2]=r()*255;d.data[k+3]=14}g.putImageData(d,0,0);return c})
const scenes={
 film(g,n){const t=n/FPS;g.drawImage(back,-300-200*Math.sin(t/3),-150-90*Math.cos(t/4));for(let i=0;i<3;i++){g.save();g.beginPath();g.ellipse(260+i*380+60*Math.sin(t*1.3+i),430+25*Math.sin(t*2+i),110,190,0,0,7);g.clip();g.drawImage(front,150+i*380+60*Math.sin(t*1.3+i),200+25*Math.sin(t*2+i));g.restore()}g.drawImage(grain[n%6],0,0);if(n%120>40){g.font='600 34px sans-serif';g.textAlign='center';g.lineWidth=5;g.strokeStyle='#000';g.fillStyle='#fff';const s='Subtitle line number '+Math.floor(n/120);g.strokeText(s,W/2,650);g.fillText(s,W/2,650)}},
 game(g,n){const t=n/FPS,x=(t*420)%768;g.drawImage(back,-x,-200);for(let i=0;i<14;i++){const k=(i*137+t*(160+i*22))%1400-60;g.fillStyle='hsl('+i*47+' 80% 55%)';g.fillRect(k,80+(i*83)%520,46,46);g.strokeStyle='#111';g.lineWidth=3;g.strokeRect(k,80+(i*83)%520,46,46)}g.fillStyle='#0009';g.fillRect(20,20,300,80);g.fillStyle='#fff';g.font='700 26px monospace';g.textAlign='left';g.fillText('SCORE '+n*7,36,54);g.fillText('AMMO '+(30-n%30)+'/90',36,86)},
 text(g,n){g.fillStyle='#fdfdfd';g.fillRect(0,0,W,H);g.fillStyle='#1b1f27';g.font='17px sans-serif';g.textAlign='left';const off=Math.floor(n/48)*3;for(let i=0;i<29;i++)g.fillText('Line '+(i+off)+': the quick brown fox jumps over the lazy dog, then reads page '+((i+off)*37%211)+' of the manual.',40,30+i*24)}
}
// The frame number is drawn as black and white blocks, so the receiver knows which original to compare with.
const draw=(g,scene,n)=>{scenes[scene](g,n);for(let i=0;i<14;i++){g.fillStyle=n>>i&1?'#fff':'#000';g.fillRect(i*48,H-32,48,32)}}
const luma=d=>{const o=new Float32Array(W*H);for(let i=0;i<o.length;i++)o[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];return o}
function ssim(a,b){let sum=0,n=0;for(let y=0;y+8<=H-32;y+=8)for(let x=0;x+8<=W;x+=8){let ma=0,mb=0,aa=0,bb=0,ab=0;for(let j=0;j<8;j++)for(let i=0;i<8;i++){const p=a[(y+j)*W+x+i],q=b[(y+j)*W+x+i];ma+=p;mb+=q;aa+=p*p;bb+=q*q;ab+=p*q}ma/=64;mb/=64;const va=aa/64-ma*ma,vb=bb/64-mb*mb,c=ab/64-ma*mb;sum+=(2*ma*mb+6.5)*(2*c+58.5)/((ma*ma+mb*mb+6.5)*(va+vb+58.5));n++}return sum/n}
// The display filters, given the received frame at its own size and asked for the full one.
function looker(){
 const input=canvas(),out=canvas(),box=document.createElement('div'),filter={value:'Clean'};let paint;box.style.cssText='width:1280px;height:720px';box.append(out);document.body.append(box)
 Object.assign(input,{readyState:4,videoWidth:W,videoHeight:H,requestVideoFrameCallback:f=>{paint=f;return 1},cancelVideoFrameCallback(){}});renderer(input,out,{value:'Auto'},{checked:false},{},filter);let i=0
 const flat=canvas(),fg=flat.getContext('2d',{willReadFrequently:true})
 return (v,name)=>{if(input.width!==v.videoWidth||input.height!==v.videoHeight){input.width=v.videoWidth;input.height=v.videoHeight;input.videoWidth=v.videoWidth;input.videoHeight=v.videoHeight}input.getContext('2d').drawImage(v,0,0);filter.value=name;filter.onchange();paint(i*42,{presentedFrames:++i});fg.drawImage(out,0,0,W,H);return fg.getImageData(0,0,W,H).data}
}
window.run=async({scene,codec,height,bitrate,settle=5000,shots=14,looks})=>{
 const c=canvas(),g=c.getContext('2d'),stream=c.captureStream(0),track=stream.getVideoTracks()[0];let n=0;draw(g,scene,0)
 const timer=setInterval(()=>{draw(g,scene,++n);track.requestFrame()},1000/FPS)
 track.contentHint=scene==='text'?'text':'motion'
 const a=new RTCPeerConnection(),b=new RTCPeerConnection();a.onicecandidate=e=>b.addIceCandidate(e.candidate);b.onicecandidate=e=>a.addIceCandidate(e.candidate)
 const sender=a.addTrack(track,stream),v=document.createElement('video');v.muted=true;document.body.append(v);b.ontrack=e=>{v.srcObject=e.streams[0];v.play()}
 await configureVideo(sender,W,H,{width:Math.round(height*16/18)*2,height,fps:FPS,bitrate,adaptive:false})
 a.getTransceivers()[0].setCodecPreferences(ordered(RTCRtpReceiver.getCapabilities('video').codecs,codec))
 await a.setLocalDescription();await b.setRemoteDescription(a.localDescription);await b.setLocalDescription();await a.setRemoteDescription(b.localDescription)
 const stat=async()=>{const r=[...(await a.getStats()).values()],o=r.find(x=>x.type==='outbound-rtp');return {t:o.timestamp,bytes:o.bytesSent,time:o.totalEncodeTime,frames:o.framesEncoded,w:o.frameWidth,h:o.frameHeight,codec:r.find(x=>x.id===o.codecId)?.mimeType.slice(6),by:o.encoderImplementation}}
 await new Promise(r=>setTimeout(r,settle));const s0=await stat(),grab=canvas(),gg=grab.getContext('2d',{willReadFrequently:true}),ref=canvas(),rg=ref.getContext('2d',{willReadFrequently:true}),scores=[],look=looks&&looker(),seen={}
 for(let i=0;i<shots;i++){
  await new Promise(r=>v.requestVideoFrameCallback(r));const still=await createImageBitmap(v);still.videoWidth=still.width;still.videoHeight=still.height;gg.drawImage(still,0,0,W,H);const d=gg.getImageData(0,0,W,H).data;let k=0;for(let j=0;j<14;j++)if(d[((H-16)*W+j*48+24)*4]>127)k|=1<<j
  if(k<=n&&n-k<120){draw(rg,scene,k);const want=luma(rg.getImageData(0,0,W,H).data);scores.push(ssim(want,luma(d)));for(const l of looks??[])(seen[l]??=[]).push(ssim(want,luma(look(still,l))))}
  await new Promise(r=>setTimeout(r,290))
 }
 const s1=await stat();clearInterval(timer);a.close();b.close();v.remove()
 return {scene,want:codec,codec:s1.codec,by:s1.by,size:s1.w+'x'+s1.h,target:bitrate/1000,kbps:Math.round((s1.bytes-s0.bytes)*8/(s1.t-s0.t)),fps:+((s1.frames-s0.frames)/(s1.t-s0.t)*1000).toFixed(1),ms:+((s1.time-s0.time)/(s1.frames-s0.frames)*1000).toFixed(1),n:scores.length,ssim:+(scores.reduce((x,y)=>x+y,0)/scores.length).toFixed(4),worst:+Math.min(...scores).toFixed(4),...Object.fromEntries(Object.entries(seen).map(([l,a])=>[l,+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(4)]))}
}`
const code=(await build({stdin:{contents:page,resolveDir:process.cwd()},bundle:true,format:'esm',write:false})).outputFiles[0].text
const web=createServer((q,r)=>{r.setHeader('content-type',q.url==='/x.js'?'text/javascript':'text/html');r.end(q.url==='/x.js'?code:'<body><script type=module src=/x.js></script>')});await new Promise(r=>web.listen(0,'127.0.0.1',r))
const looks=process.env.LOOKS?.split(','),[only,h,rate]=process.argv.slice(2),jobs=[]
for(const [height,bitrate] of only?[[+h,+rate]]:[[480,350000],[480,600000],[576,350000],[576,600000],[720,600000],[720,1000000]])for(const codec of only?[only]:['VP8','VP9','AV1'])for(const scene of ['film','game','text'])jobs.push({scene,codec,height,bitrate,looks})
const browser=await chromium.launch(),rows=[],lanes=+(process.env.LANES??4),total=jobs.length
await Promise.all(Array.from({length:lanes},async()=>{while(jobs.length){const job=jobs.shift(),p=await browser.newPage({viewport:{width:1280,height:720}});await p.goto('http://127.0.0.1:'+web.address().port);await p.waitForFunction(()=>window.run);rows.push(await p.evaluate(j=>run(j),job).catch(e=>({...job,error:e.message.slice(0,120)})));await p.close()}}))
await browser.close();web.close()
rows.sort((a,b)=>a.scene.localeCompare(b.scene)||a.target-b.target||(a.size??'').localeCompare(b.size??'')||(a.want??'').localeCompare(b.want??''));console.table(rows);console.log(rows.length+' of '+total)
