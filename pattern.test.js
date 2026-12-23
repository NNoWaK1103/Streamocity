import {firefox} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const server=spawn(process.execPath,['host.cjs'],{env:{...process.env,PORT:'4797'}})
let b
try{
 await once(server.stdout,'data')
 b=await firefox.launch()
 const h=await b.newPage()
 if(process.env.OLD_CLIENT)await h.route('**/client.js',route=>route.fulfill({path:process.env.OLD_CLIENT,contentType:'text/javascript'}))
 for(const [preset,target] of [['600000',24],['1200000',30],['650000',12]]){
  await h.goto('http://127.0.0.1:4797/')
  await h.selectOption('#rate',preset)
  await h.click('#demo')
  await h.waitForSelector('#copy')
  const fps=await h.evaluate(async()=>{
   const v=document.querySelector('video')
   const frame=()=>new Promise(r=>v.requestVideoFrameCallback((t,m)=>r([t,m.presentedFrames])))
   const [at,n]=await frame()
   await new Promise(r=>setTimeout(r,5000))
   const [end,m]=await frame()
   return (m-n)*1000/(end-at)
  })
  console.log(b.version(),target,fps.toFixed(2))
  if(!process.env.OLD_CLIENT)assert(fps>target*.8)
 }
}finally{await b?.close();server.kill()}
