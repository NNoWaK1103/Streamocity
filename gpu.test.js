import {chromium} from 'playwright'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import assert from 'node:assert/strict'
const server=spawn(process.execPath,['host.cjs'],{env:{...process.env,PORT:'4792'}})
let b
try{
 await once(server.stdout,'data')
 b=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--enable-unsafe-webgpu','--disable-dev-shm-usage','--enable-features=Vulkan','--use-vulkan=swiftshader','--use-angle=vulkan','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']})
 const p=await b.newPage()
 p.on('console',m=>console.log(m.text().slice(0,600)))
 p.on('pageerror',console.error)
 await p.goto('http://127.0.0.1:4792/')
 const has=await p.evaluate(async()=>!!await navigator.gpu?.requestAdapter())
 console.log('adapter',has)
 const h=await b.newPage()
 for(const page of [p,h])await page.context().grantPermissions(['camera'])
 await h.goto('http://127.0.0.1:4792/')
 await h.click('#demo')
 await h.waitForSelector('#copy')
 await p.goto('about:blank')
 await p.goto(await h.getAttribute('#copy','data-link'))
 await p.waitForFunction(()=>document.querySelector('video').videoHeight>0)
 await p.selectOption('#mode','720p')
 await p.selectOption('#filter','GPU')
 if(has&&process.env.REQUIRE_GPU)await p.waitForFunction(()=>document.querySelector('#render').textContent.includes('WebGPU'),null,{timeout:8000})
 else await p.waitForFunction(()=>/WebGPU|fallback/.test(document.querySelector('#render').textContent))
 await p.waitForTimeout(600)
 console.log(await p.innerText('#render'))
 if((await p.innerText('#render')).includes('fallback')){
  await p.waitForFunction(()=>document.getElementById('gpuInfo').textContent.includes('WebGPU unavailable'))
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#saveStats')])
  const data=JSON.parse((await import('node:fs')).readFileSync(await dl.path()))
  const reason=data.samples.at(-1).webgpuFailure
  console.log('Recorded diagnostic',reason)
  assert(reason&&(await p.innerText('#gpuInfo')).includes(reason))
 }
 assert(/WebGPU|fallback/.test(await p.innerText('#render')))
 if(process.env.REQUIRE_GPU)assert((await p.innerText('#render')).includes('WebGPU'))
 await p.selectOption('#filter','Edge')
 await p.waitForFunction(()=>document.querySelector('#render').textContent.includes('Edge'))
 assert.equal(await p.locator('canvas:visible').count(),1)
 await p.selectOption('#mode','Native')
 assert.equal(await p.locator('canvas:visible').count(),0)
 console.log('PASS')
}finally{await b?.close();server.kill()}
