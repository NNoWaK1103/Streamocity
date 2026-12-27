import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS
test('attach, view, search, jump and notify in the interface',{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code)
  const page=async user=>{const c=await browser.newContext({viewport:{width:1280,height:800},colorScheme:'dark',permissions:['notifications']}),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));p.on('console',m=>{if(m.type()==='error')problems.push(m.text())})
   await p.addInitScript(()=>{window.notes=[];window.Notification=class{static permission='granted';static requestPermission=async()=>'granted';constructor(t,o){notes.push([t,o.body])}close(){}}});await p.goto(s.base);return p}
  const [a,b]=await Promise.all([page(w.owner),page(ann)])
  // A large photo is resized before it leaves the computer.
  const photo=await a.evaluate(async()=>{const c=document.createElement('canvas');c.width=4000;c.height=3000;const g=c.getContext('2d'),h=g.createLinearGradient(0,0,4000,3000);h.addColorStop(0,'#78e7c6');h.addColorStop(1,'#26344a');g.fillStyle=h;g.fillRect(0,0,4000,3000);const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.95));return [...new Uint8Array(await blob.arrayBuffer())]})
  const pick=a.locator('.bar input[type=file]')
  await pick.setInputFiles([{name:'holiday.jpg',mimeType:'image/jpeg',buffer:Buffer.from(photo)},{name:'notes.txt',mimeType:'text/plain',buffer:Buffer.from('hello')}])
  await a.locator('.tray small',{hasText:'5 B'}).waitFor();await a.waitForFunction(()=>!document.querySelector('.tray progress'))
  const box=a.getByRole('textbox',{name:'Message',exact:true});await box.fill('From the trip');await box.press('Enter')
  const img=b.getByRole('button',{name:'Open holiday.jpg'}).locator('img');await img.waitFor();await b.waitForFunction(()=>document.querySelector('.files img')?.naturalWidth===2048)
  assert.equal(await b.getByRole('link',{name:'notes.txt'}).count(),1)
  if(shots)await b.screenshot({path:shots+'/files.png'})
  await img.click();await b.locator('dialog.viewer img').waitFor();await b.keyboard.press('Escape')
  await b.getByRole('button',{name:'Search',exact:true}).click();await b.getByLabel('Search messages').fill('trip has:file');await b.getByLabel('Search messages').press('Enter');await b.locator('.results button').click();await b.locator('.message.flash').waitFor()
  await b.keyboard.press('Control+k');await b.getByLabel('Jump to channel').fill('lou');await b.keyboard.press('Enter');await b.getByRole('heading',{name:'Lounge',exact:true}).waitFor()
  await b.getByRole('button',{name:'Settings',exact:true}).click();await b.getByRole('tab',{name:'Notifications'}).click();await b.getByLabel('Desktop notifications').check();await b.keyboard.press('Escape')
  await box.fill('nothing special');await box.press('Enter');await box.fill('@ann ||the ending|| wow');await box.press('Enter');await b.waitForFunction(()=>notes.length)
  assert.deepEqual(await b.evaluate(()=>notes),[['owner in #general','@ann [spoiler] wow']])
  await a.getByRole('button',{name:'Settings',exact:true}).click();await a.locator('dialog input[type=file]').setInputFiles({name:'me.jpg',mimeType:'image/jpeg',buffer:Buffer.from(photo)});await b.locator('.members .avatar img').waitFor()
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
