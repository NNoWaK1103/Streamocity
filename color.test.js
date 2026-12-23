// Compare WebGL filters with a real VP9 encode of synthetic 4:2:0 content.
// Raw pixel data exists only inside this offline test.
import {chromium} from 'playwright'
import {execFileSync} from 'node:child_process'
import {readFileSync,mkdtempSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const bitrate=process.env.KBPS||'600'
const av1=process.env.CODEC==='AV1'
const noisy=process.env.SCENE==='noise'
const dir=mkdtempSync(join(tmpdir(),'openstream-'))
let browser
try{
 const ff=(...args)=>execFileSync('ffmpeg',['-hide_banner','-v','error','-threads','2','-filter_threads','1',...args],{cwd:dir,maxBuffer:48e6})
 ff('-f','lavfi','-i',noisy?"gradients=size=1280x720:rate=24:duration=3:seed=7,format=yuv420p,noise=alls=8:allf=t:all_seed=7,drawtext=text='OpenStream':fontsize=36:fontcolor=white:x=230+90*t:y=500":"testsrc2=size=1280x720:rate=24:duration=3,drawtext=text='A  quiet  night   012345':fontsize=30:fontcolor=white:box=1:boxcolor=black:x=400:y=600",'-pix_fmt','yuv420p','-c:v','rawvideo','-threads','1','ref.nut')
 ff('-i','ref.nut','-vf','scale=854:480','-c:v',...(av1?['libaom-av1','-usage','realtime','-cpu-used','8']:['libvpx-vp9','-deadline','realtime','-cpu-used','6']),'-lag-in-frames','0','-row-mt','1','-threads','2','-b:v',bitrate+'k','-minrate',bitrate+'k','-maxrate',bitrate+'k','-bufsize',bitrate+'k','test.webm')
 const frames=file=>ff('-i',file,'-vf','select=not(mod(n\\,12))','-fps_mode','passthrough','-pix_fmt','rgba','-f','rawvideo','pipe:1')
 const ref=frames('ref.nut'),low=frames('test.webm')
 const W=1280,H=720,w=854,h=480
 assert.equal(ref.length,6*W*H*4);assert.equal(low.length,6*w*h*4)
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']})
 const p=await browser.newPage()
 await p.evaluate(({src,W,H,w,h})=>{
  const renderer=Function(src.replace('export function renderer','function renderer')+';return renderer')()
  const box=document.createElement('div'),out=document.createElement('canvas'),input=document.createElement('canvas')
  box.style.cssText='width:1280px;height:720px';box.append(out);document.body.append(box)
  Object.assign(input,{width:w,height:h,videoWidth:w,videoHeight:h,readyState:4,requestVideoFrameCallback:f=>{window.draw=f;return 1},cancelVideoFrameCallback:()=>{}})
  const ctx=input.getContext('2d'),filter={value:'Fast'}
  renderer(input,out,{value:'720p'},{checked:false},{},filter)
  const unpack=str=>Uint8ClampedArray.from(atob(str),s=>s.charCodeAt(0))
  window.measure=([hi,lo])=>{
   ctx.putImageData(new ImageData(unpack(lo),w,h),0,0)
   const target=unpack(hi),row={}
   for(const name of ['Linear','Fast','Detail','Edge','Clean']){
    filter.value=name;draw(0,{presentedFrames:1})
    const gl=out.getContext('webgl2'),raw=new Uint8Array(W*H*4)
    gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,raw)
    if(gl.getError()||out.hidden)throw Error('Readback failed')
    let mse=0
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
     const a=(y*W+x)*4,b=((H-y-1)*W+x)*4
     for(let k=0;k<3;k++)mse+=(target[a+k]-raw[b+k])**2
    }
    row[name]=mse/(W*H*3)
   }
   return row
  }
 },{src:readFileSync('renderer.js','utf8'),W,H,w,h})
 const sums={}
 for(let i=0;i<6;i++){
  const row=await p.evaluate(data=>window.measure(data),[ref,low].map(a=>a.subarray(i*a.length/6,(i+1)*a.length/6).toString('base64')))
  for(const [k,n] of Object.entries(row))sums[k]=(sums[k]||0)+n/6
 }
 console.log(av1?'AV1':'VP9',bitrate,noisy?'noise':'motion','Container kbps',Math.round(statSync(join(dir,'test.webm')).size*8/3000))
 for(const [k,n] of Object.entries(sums))console.log(k,(10*Math.log10(255*255/n)).toFixed(3),'dB')
}finally{await browser?.close();rmSync(dir,{recursive:true,force:true})}
