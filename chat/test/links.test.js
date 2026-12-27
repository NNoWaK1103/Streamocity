import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
test('the mentions list follows what you may see',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),say=(u,c,content)=>u.call('POST',`/channels/${c}/messages`,{content}),mine=async(u,q='')=>(await u.call('GET','/mentions'+q)).body
  const staff=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'staff',kind:'text'})).body.id;await say(w.owner,w.general,'hello @ann');await say(w.owner,staff,'secret for @ann');await say(w.owner,w.general,'nobody here');await say(bob,w.general,'@ann again')
  assert.deepEqual((await mine(ann)).messages.map(m=>m.content),['@ann again','secret for @ann','hello @ann']);assert.deepEqual((await mine(bob)).messages,[]);assert.ok((await mine(ann)).users.some(u=>u.id===bob.id))
  // Hide the channel from everyone, without deleting anything.
  const all=s.app.db.get("select id from roles where server_id=? order by position limit 1",w.server).id;s.app.db.run('insert into channel_overrides values(?,?,0,?)',staff,all,1);s.app.ctx.perms?.clear();s.app.db.get('select 1')
  const hidden=(await ann.call('GET',`/channels/${staff}/messages`)).status;assert.equal(hidden,404,'the test really hid the channel');assert.deepEqual((await mine(ann)).messages.map(m=>m.content),['@ann again','hello @ann'])
  assert.equal((await w.owner.call('DELETE',`/servers/${w.server}/members/${ann.id}`)).status,200);assert.deepEqual((await mine(ann)).messages,[]);assert.equal((await fetch(s.base+'/api/mentions')).status,401);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
test('channel links, message links and mentions lead to the right place',{timeout:40000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),films=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'films',kind:'text'})).body.id,c=await browser.newContext({viewport:{width:1100,height:700},colorScheme:'dark',permissions:['clipboard-read','clipboard-write']}),[name,value]=ann.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])
  const ids=[];for(let i=0;i<130;i++)ids.push(s.app.ctx.post(w.owner.id,films,{content:i===3?'the old one for @ann':'film '+i}).id)
  const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>problems.push(e.message));await p.goto(s.base);const box=p.getByRole('textbox',{name:'Message'}),at=t=>p.getByRole('heading',{level:1,name:t}).waitFor(),old=()=>p.waitForFunction(()=>{const e=[...document.querySelectorAll('.message')].find(e=>e.innerText.includes('the old one')),r=e?.getBoundingClientRect();return r&&r.top>=0&&r.bottom<=innerHeight})
  await p.getByRole('button',{name:'general',exact:true}).click();await at('general');await box.pressSequentially('see #fil');await p.getByRole('option',{name:'#films'}).waitFor();await p.keyboard.press('Enter');await box.pressSequentially('or #nothing');await p.keyboard.press('Enter')
  const link=p.locator('.message a.mention',{hasText:'#films'});await link.waitFor();assert.equal(await p.locator('.message a.mention').count(),1);await link.click();await at('films')
  await p.getByRole('button',{name:'Mentions'}).click();await p.locator('.results button').first().click();await old();await p.locator('.message',{hasText:'the old one'}).hover();await p.locator('.message',{hasText:'the old one'}).getByRole('button',{name:'More',exact:true}).click();await p.locator('.message',{hasText:'the old one'}).getByRole('button',{name:'Copy link'}).click();const url=await p.evaluate(()=>navigator.clipboard.readText());assert.equal(url,`${s.base}/#/c/${films}/${ids[3]}`)
  await p.getByRole('button',{name:'general',exact:true}).click();await at('general');await box.fill(`look ${url} and ${s.base}/#/c/99999`);await p.keyboard.press('Enter');await p.getByRole('link',{name:'#films › message'}).waitFor();if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/links.png'});await p.getByRole('link',{name:'#films › message'}).click();await at('films');await old()
  await p.getByRole('button',{name:'general',exact:true}).click();await at('general');await p.getByRole('link',{name:'A private channel'}).click();await p.getByText('cannot see').waitFor();await at('general')
  const q=await c.newPage();q.setDefaultTimeout(8000);await q.goto(url);await q.waitForFunction(()=>document.querySelector('h1')?.textContent==='films'&&[...document.querySelectorAll('.message')].some(e=>e.innerText.includes('the old one')));assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
