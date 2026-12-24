import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS
test('friends, direct messages, roles and channel permissions in the interface',{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 const shot=(p,n)=>shots&&p.screenshot({path:`${shots}/${n}.png`})
 try{
  const w=await s.world(),ann=await s.user('ann',w.code)
  const page=async user=>{
   const c=await browser.newContext({viewport:{width:1280,height:800},colorScheme:'dark'}),[name,value]=user.cookie().split('=')
   await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])
   const p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base);return p
  }
  const [a,b]=await Promise.all([page(w.owner),page(ann)])
  await a.getByRole('button',{name:'Direct messages'}).click();await a.getByLabel('Add a friend by username').fill('ann');await a.getByRole('button',{name:'Send request'}).click()
  await b.getByRole('button',{name:'Direct messages'}).click();await b.getByRole('button',{name:'Accept'}).click()
  await a.getByRole('button',{name:'Message ann'}).click()
  const box=a.getByRole('textbox',{name:'Message',exact:true});await box.fill('Movie tonight?');await box.press('Enter')
  await b.locator('.row.dm').click();await b.getByRole('log').getByText('Movie tonight?').waitFor();await shot(b,'dm')
  await a.getByRole('button',{name:'Direct messages'}).click();await a.getByRole('button',{name:/^Friends/}).click();await a.getByRole('heading',{name:'Friends · 1'}).waitFor();await shot(a,'friends')
  // Create a role, give it to Ann and check it reaches her.
  await a.getByRole('button',{name:'Home',exact:true}).click();await a.getByRole('button',{name:'Server settings'}).click();await a.getByRole('tab',{name:'Roles'}).click()
  await a.getByLabel('New role').fill('Moderator');await a.getByRole('button',{name:'Create role'}).click()
  await a.getByLabel('Delete and pin messages').check();await a.getByLabel('No name color').uncheck();await shot(a,'role');await a.getByRole('button',{name:'Save',exact:true}).click();await a.getByText('Saved',{exact:true}).waitFor()
  await a.getByRole('button',{name:'Close',exact:true}).click()
  await a.getByRole('complementary',{name:'Members'}).getByRole('button',{name:/ann/}).click();await a.getByLabel('Moderator').check();await shot(a,'profile');await a.getByRole('button',{name:'Close',exact:true}).click()
  await box.fill('Delete me');await box.press('Enter')
  await b.getByRole('button',{name:'Home',exact:true}).click()
  const line=b.locator('.message',{hasText:'Delete me'});await line.hover();await line.getByRole('button',{name:'More',exact:true}).click();await line.getByRole('button',{name:'Delete',exact:true}).click();await b.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click()
  await a.locator('.message',{hasText:'Delete me'}).waitFor({state:'detached'})
  // Make the channel read-only for everyone.
  await a.locator('.row',{hasText:'general'}).hover();await a.getByRole('button',{name:'Settings for general'}).click();await a.getByRole('tab',{name:'Permissions'}).click()
  await a.getByLabel('Send messages and react').selectOption('deny');await b.getByText('You can read this channel but not send messages.').waitFor();await shot(a,'permissions')
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
