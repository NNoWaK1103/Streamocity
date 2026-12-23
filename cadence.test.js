import {firefox,chromium} from 'playwright'
import assert from 'node:assert/strict'
const ff=process.env.BROWSER==='firefox'
const browser=await (ff?firefox.launch():chromium.launch({executablePath:process.env.CHROME}))
try{
 const p=await browser.newPage()
 for(const fps of [24,30,12]){
  const result=await p.evaluate(async fps=>{
   const trials=['capped','on-change','manual'].map(method=>{
    const c=document.createElement('canvas'),v=document.createElement('video')
    c.width=854;c.height=480
    const g=c.getContext('2d')
    const s=method==='on-change'?c.captureStream():c.captureStream(method==='manual'?0:fps)
    v.muted=true;v.srcObject=s;document.body.append(v);v.play()
    const t=s.getVideoTracks()[0]
    let n=0,presented=0;v.requestVideoFrameCallback(function tick(_,m){presented=m.presentedFrames;v.requestVideoFrameCallback(tick)})
    const timer=setInterval(()=>{
     g.fillStyle='black';g.fillRect(0,0,854,480);g.fillStyle='white';g.fillRect(n++%800,100,50,50)
     if(method==='manual')t.requestFrame?.()
    },1000/fps)
    return ()=>{clearInterval(timer);const count=presented;t.stop();v.remove();return {method,drawn:n,frames:count}}
   })
   await new Promise(r=>setTimeout(r,5000))
   return trials.map(end=>end())
  },fps)
  console.log(browser.version(),fps,JSON.stringify(result))
  assert(result[1].frames>0)
 }
}finally{await browser.close()}
