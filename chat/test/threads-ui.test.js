import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS,PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64')
test('threads, custom emoji and status in the interface',{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code)
  const page=async user=>{const c=await browser.newContext({viewport:{width:1280,height:800},colorScheme:'dark'}),[name,value]=user.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));p.on('console',m=>{if(m.type()==='error')problems.push(m.text())});await p.goto(s.base);return p}
  const [a,b]=await Promise.all([page(w.owner),page(ann)]),box=p=>p.getByRole('textbox',{name:'Message',exact:true})
  await a.getByRole('button',{name:'Server settings'}).click();await a.getByRole('tab',{name:'Emoji'}).click();await a.getByLabel('Name').fill('popcorn');await a.getByLabel('Picture').setInputFiles({name:'p.png',mimeType:'image/png',buffer:PNG});await a.getByRole('button',{name:'Add emoji'}).click();await a.getByText('Emoji added').waitFor();await a.getByRole('button',{name:'Close',exact:true}).click()
  await box(a).fill('Which movie next? :popcorn:');await box(a).press('Enter');await b.locator('.message img.emoji').waitFor()
  const line=b.locator('.message',{hasText:'Which movie'});await line.hover();await line.getByRole('button',{name:'More',exact:true}).click();await line.getByRole('button',{name:'Start thread'}).click();await b.getByLabel('Thread name').fill('Movie vote');await b.getByRole('button',{name:'Start thread',exact:true}).last().click()
  await b.getByRole('heading',{name:'Movie vote',exact:true}).first().waitFor();await box(b).fill('I vote space');await box(b).press('Enter')
  await a.getByRole('button',{name:/Movie vote 1 message/}).click();await a.getByRole('log').getByText('I vote space').waitFor();if(shots)await a.screenshot({path:shots+'/thread.png'})
  await a.getByRole('button',{name:'Back to #general'}).click();await a.getByRole('heading',{name:'general',exact:true}).first().waitFor()
  await b.getByRole('button',{name:'Set status'}).click();await b.getByLabel('Do not disturb').check();await b.getByLabel('Message (optional)').fill('In a movie');await b.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click()
  await a.locator('.members').getByText('In a movie').waitFor();await a.locator('.members .dot.dnd').waitFor();if(shots)await a.screenshot({path:shots+'/status.png'})
  await b.getByRole('button',{name:'Set status'}).click();await b.getByLabel('Invisible').check();await b.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();await a.getByRole('heading',{name:'Offline · 1'}).waitFor()
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
