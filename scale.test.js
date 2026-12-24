import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 const source=readFileSync(process.env.SHADER||'renderer.js','utf8')
 const results=await page.evaluate(source=>{
  // A canvas stands in for a decoded frame so each filter sees identical pixels.
  const renderer=Function(source.replace('export function renderer','function renderer')+';return renderer')()
  const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
  const W=720,H=405,ref=canvas(W,H),g=ref.getContext('2d',{willReadFrequently:true})
  const input=canvas(320,180),d=input.getContext('2d')
  const box=document.createElement('div'),out=canvas(1,1)
  box.style.cssText='width:720px;height:405px';box.append(out);document.body.append(box)
  let draw
  Object.assign(input,{readyState:4,videoWidth:320,videoHeight:180,requestVideoFrameCallback:f=>{draw=f;return 1},cancelVideoFrameCallback:()=>{}})
  const mode={value:'Auto'},split={checked:false},label={},filter={value:'Fast'}
  renderer(input,out,mode,split,label,filter)
  const results={}
  for(const name of ['Linear','Fast','Edge','Clean','Crisp','Detail']){
   filter.value=name
   if(filter.onchange)filter.onchange()
   const run={}
   for(const scene of ['letters','diagonal','motion','gradient']){
    let error=0,count=0,peak=0
    for(let i=0;i<6;i++){
     g.fillStyle='#303030';g.fillRect(0,0,W,H)
     g.save();g.translate(.75*i,0)
     g.fillStyle=g.strokeStyle='#d0d0d0'
     if(scene==='letters'){
      for(let j=0;j<9;j++){
       g.font=(14+3*j)+'px sans-serif'
       g.fillText('Subtitles  •  Room 42  /  abcdefg  0123456789',10,34+j*43)
      }
     }else if(scene==='diagonal'){
      for(let j=0;j<17;j++){g.lineWidth=1+j%6;g.beginPath();g.moveTo(10,20+j*21);g.lineTo(695,10+j*j);g.stroke()}
     }else if(scene==='motion'){
      for(let j=0;j<9;j++){
       g.beginPath();g.arc(290+20*i,210,16*j+8,0,Math.PI*2);g.lineWidth=4;g.stroke()
      }
     }else{
      const grad=g.createLinearGradient(0,40,450,345);grad.addColorStop(0,'#303030');grad.addColorStop(1,'#d0d0d0')
      g.fillStyle=grad;g.fillRect(-10,0,W+20,H)
     }
     g.restore()
     d.imageSmoothingQuality='high';d.drawImage(ref,0,0,320,180)
     draw(i*42,{presentedFrames:i+1})
     const gl=out.getContext('webgl2')
     const data=new Uint8Array(W*H*4)
     gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,data)
     if(gl.getError()||out.width!==W||out.height!==H)throw Error('invalid draw')
     const target=g.getImageData(0,0,W,H).data
     for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const v=data[((H-y-1)*W+x)*4]
      peak=Math.max(peak,v-208,48-v)
      error+=(target[(y*W+x)*4]-v)**2;count++
     }
    }
    run[scene]=[+(10*Math.log10(255*255*count/error)).toFixed(3),peak]
   }
   results[name]=run
  }
  // Resize the source mid-session and simulate missed presentations.
  if(filter.onchange){
   Object.assign(input,{width:160,height:90,videoWidth:160,videoHeight:90})
   filter.onchange()
   const gl=out.getContext('webgl2')
   let frame=0
   const tick=jump=>draw(0,{presentedFrames:frame+=jump})
   tick(1)
   if(!label.textContent.includes('Detail')||gl.getError())throw Error('Detail resize failed')
   for(let j=0;j<5;j++)tick(2)
   if(!label.textContent.includes('Fast'))throw Error('Did not reduce filter cost')
   for(let j=0;j<300;j++)tick(1)
   if(!label.textContent.includes('Detail')||gl.getError())throw Error('Did not restore detail')
  }
  return results
 },source)
 console.log(JSON.stringify(results))
 if(!process.env.SHADER){
  for(const scene of ['letters','diagonal','motion'])assert(results.Crisp[scene][0]>results.Detail[scene][0],'Crisp on '+scene)
  assert(results.Crisp.diagonal[1]<=6)
  assert(results.Edge.letters[0]>results.Fast.letters[0])
  assert(results.Edge.motion[0]>results.Fast.motion[0])
  assert(results.Edge.diagonal[1]<=1)
  assert(results.Detail.letters[0]>results.Fast.letters[0])
  assert(results.Detail.motion[0]>results.Fast.motion[0])
  assert(results.Detail.diagonal[1]<=1)
 }
}finally{await browser.close()}
