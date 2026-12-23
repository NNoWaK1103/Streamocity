import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']})
try{
 const page=await b.newPage()
 for(const file of process.argv.slice(2).length?process.argv.slice(2):['renderer.js']){
 const result=await page.evaluate(async ([source,timing,filterName])=>{
 const renderer=Function(source.replace('export function renderer','function renderer')+';return renderer')()
 const src=document.createElement('canvas'),g=src.getContext('2d')
 src.width=854;src.height=480
 g.fillStyle='#404040';g.fillRect(0,0,427,480);g.fillStyle='#c0c0c0';g.fillRect(427,0,427,480)
 const v=document.createElement('video');v.muted=true;v.srcObject=src.captureStream(30);await v.play()
 const c=document.createElement('canvas'),parent=document.createElement('div')
 parent.style.cssText='width:960px;height:540px';parent.append(c);document.body.append(parent)
 const mode=document.createElement('select'),split=document.createElement('input'),label=document.createElement('p')
 for(const s of ['1080p','Auto','Native'])mode.add(new Option(s,s))
 let draw;v.requestVideoFrameCallback=cb=>{draw=cb;return 1}
 renderer(v,c,mode,split,label,{value:filterName})
 let i=0;function step(){i++;draw(i*100,{presentedFrames:i,mediaTime:i/10})}
 step()
 const gl=c.getContext('webgl2'),pixels=new Uint8Array(4*64)
 const read=()=>gl.readPixels(928,540,64,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
 read()
 const row=pixels.filter((_,i)=>!(i%4))
 const low=row[0],high=row.at(-1)
 mode.value='Auto';mode.dispatchEvent(new Event('change'))
 for(let j=0;j<14;j++)step()
 const auto=[c.width,c.height,!c.hidden]
 const ms={}
 if(timing==='gpu'){
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
  if(!ext)ms.gpu='unavailable'
  else for(const name of ['Auto','1080p']){
   mode.value=name;mode.onchange()
   const pending=[]
   for(let j=0;j<15;j++){
    const q=gl.createQuery()
    gl.beginQuery(ext.TIME_ELAPSED_EXT,q)
    i++;draw(i*33,{presentedFrames:i,mediaTime:i/30})
    gl.endQuery(ext.TIME_ELAPSED_EXT)
    pending.push(q)
    await new Promise(r=>requestAnimationFrame(r))
   }
   gl.flush()
   for(let i=0;i<120&&!gl.getQueryParameter(pending.at(-1),gl.QUERY_RESULT_AVAILABLE);i++)await new Promise(r=>requestAnimationFrame(r))
   const valid=!gl.getParameter(ext.GPU_DISJOINT_EXT)&&pending.every(q=>gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))
   const times=valid?pending.slice(4).map(q=>gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6).sort((a,b)=>a-b):[]
   ms[name]=times[5]>0?+times[5].toFixed(3):'unavailable'
   for(const q of pending)gl.deleteQuery(q)
  }
 }else if(timing){
  for(const name of ['Auto','1080p']){
   mode.value=name;mode.onchange()
   const times=[]
   for(let j=0;j<15;j++){
    const start=performance.now()
    i++;draw(i*33,{presentedFrames:i,mediaTime:i/30})
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
    if(j>=4)times.push(performance.now()-start)
   }
   times.sort((a,b)=>a-b)
   ms[name]=+times[5].toFixed(2)
  }
 }
 const error=gl.getError()
 v.srcObject.getTracks().forEach(t=>t.stop());parent.remove()
 return {ms,low,high,min:Math.min(...row),max:Math.max(...row),auto,error}
 },[readFileSync(file,'utf8'),process.env.TIMING,process.env.FILTER||'Fast'])
 console.log(file,result)
 if(file==='renderer.js'){
 assert(result.high-result.low>110)
 assert(result.min>=result.low-1&&result.max<=result.high+1)
 assert.deepEqual(result.auto,[960,540,true]);assert.equal(result.error,0)
 }
 }
}finally{await b.close()}
