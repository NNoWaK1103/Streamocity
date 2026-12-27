import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
test('a stream keeps playing in its own window while reading elsewhere',{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({channel:'chromium',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code);await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'films',kind:'text'})
  const page=async u=>{const c=await browser.newContext({viewport:{width:1100,height:760}}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(10000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base);await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor();return p}
  const a=await page(w.owner),b=await page(ann);await a.getByRole('button',{name:'Share screen'}).click();await a.getByRole('button',{name:'Choose what to share'}).click();await b.getByRole('button',{name:'Watch',exact:true}).click();await b.waitForFunction(()=>document.querySelector('.stream.screen video')?.videoWidth>0)
  const out=()=>b.waitForFunction(()=>document.pictureInPictureElement?.classList.contains('popped')&&document.pictureInPictureElement.videoWidth>0),gone=()=>b.waitForFunction(()=>!document.pictureInPictureElement&&!document.querySelector('.popped'))
  await b.getByRole('button',{name:'Pop out'}).click();await out();assert.equal(await b.evaluate(()=>document.querySelector('.stream.screen video').muted),true,'the sound plays once')
  await b.getByRole('button',{name:'films',exact:true}).click();await b.getByRole('heading',{name:'films'}).first().waitFor();const at=await b.evaluate(()=>document.pictureInPictureElement.currentTime);await b.waitForFunction(t=>document.pictureInPictureElement?.currentTime>t+.5,at);assert.equal(await b.evaluate(()=>document.pictureInPictureElement.muted),false)
  // Closing the window, and the stream ending, both tidy up.
  await b.evaluate(()=>document.exitPictureInPicture());await gone();await b.getByRole('button',{name:'Lounge',exact:true}).click();await b.getByRole('button',{name:'Pop out'}).click();await out();await a.getByRole('button',{name:'Stop sharing'}).first().click();await gone();assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
