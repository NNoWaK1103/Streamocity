import {firefox,chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const ff=process.env.BROWSER==='firefox'
const server=spawn(process.execPath,['host.cjs'],{env:{...process.env,PORT:'4796',ICE_SERVERS:'[{"urls":"stun:127.0.0.1:3478"}]'}})
let b
try{
 await once(server.stdout,'data')
 b=await (ff?firefox.launch({firefoxUserPrefs:{'media.peerconnection.ice.loopback':true,'media.peerconnection.ice.proxy_only_if_behind_proxy':false,'media.peerconnection.ice.proxy_only_if_pbmode':false,'media.peerconnection.ice.no_host':false,'media.peerconnection.ice.default_address_only':false,'media.navigator.permission.disabled':true,'media.autoplay.default':0,'media.peerconnection.ice.obfuscate_host_addresses':false}}):chromium.launch({executablePath:process.env.CHROME,args:['--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns','--enable-unsafe-swiftshader']}))
 const h=await b.newPage(),v=await b.newPage()
 const errors=[]
 for(const p of [h,v]){
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  if(!ff)await p.context().grantPermissions(['camera'])
 }
 await h.goto('http://127.0.0.1:4796/')
 await h.selectOption('#codec','VP8')
 await h.click('#demo')
 await h.waitForSelector('#copy')
 await v.goto(await h.getAttribute('#copy','data-link'))
 await v.waitForFunction(()=>document.querySelector('video').videoHeight>0)
 await v.waitForTimeout(+(process.env.DURATION||9000))
 for(const p of [h,v]){
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#saveStats')])
  const log=JSON.parse(readFileSync(await dl.path()))
  const rows=log.samples
  console.log(b.version(),log.role,rows.length,JSON.stringify(rows.at(-1)),rows.map(x=>x.video[0]?.fps?.toFixed(1)).join(','))
  assert(rows.length>4)
  if(!process.env.BASELINE){
   assert.equal(log.version,'0.9.1')
   assert(rows.some(x=>x.video[0]?.[p===h?'encodedFps':'decodedFps']>0))
   assert(rows.some(x=>x.presentedFps>0))
   if(p===h)assert(rows.some(x=>x.drawFps>0))
   assert(!/candidate:|sdp|ice-pwd|https?:|127\.0\.0\.1/i.test(JSON.stringify(log)))
   if(process.env.DURATION)assert(rows.length>61)
  }
 }
 assert.deepEqual(errors,[])
}finally{await b?.close();server.kill()}
