import test from 'node:test'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS
test('two people chat in real browsers',{timeout:90000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),problems=[]
 const person=async(options={})=>{const p=await(await browser.newContext({viewport:{width:1280,height:800},colorScheme:'dark',...options})).newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>problems.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/status of 40[134]/.test(m.text()))problems.push(m.text())});return p}
 const shot=(p,n)=>shots&&p.screenshot({path:`${shots}/${n}.png`})
 try{
  const a=await person();await a.goto(s.base)
  await a.getByRole('heading',{name:'Set up your server'}).waitFor();await shot(a,'setup')
  await a.getByLabel('Username').fill('nova');await a.getByLabel('Display name').fill('Nova');await a.getByLabel('Password').fill('a long password');await a.getByRole('button',{name:'Create account'}).click()
  await a.getByRole('main').getByRole('button',{name:'Add a server'}).click()
  await a.getByLabel('Server name').fill('Movie night');await a.getByRole('button',{name:'Create server'}).click()
  const box=a.getByRole('textbox',{name:'Message',exact:true});await box.waitFor()
  await a.getByRole('button',{name:'Invite people'}).click();await a.getByRole('button',{name:'Create link'}).click()
  const link=await a.getByLabel('Send this link').inputValue();await a.getByRole('button',{name:'Close',exact:true}).click()
  const b=await person();await b.goto(link)
  await b.getByRole('heading',{name:'Join Movie night'}).waitFor()
  await b.getByLabel('Username').fill('kit');await b.getByLabel('Password').fill('another password');await b.getByRole('button',{name:'Create account'}).click()
  const other=b.getByRole('textbox',{name:'Message',exact:true});await other.waitFor()
  await box.fill('Hey **@kit**, <img src=x onerror=alert(1)> ready? `code` https://example.com/a_b');await box.press('Enter')
  const got=b.getByRole('log');await got.getByText('ready?').waitFor()
  assert.equal(await got.locator('img').count(),0)
  assert.equal(await got.locator('a').getAttribute('href'),'https://example.com/a_b')
  await other.fill('Yes!');await a.getByText('kit is typing').waitFor();await other.press('Enter')
  const line=a.locator('.message',{hasText:'Yes!'});await line.hover();await line.getByRole('button',{name:'React 👍'}).click()
  await b.getByRole('button',{name:'👍 1'}).waitFor()
  await line.hover();await line.getByRole('button',{name:'Reply'}).click();await box.fill('Starting at 8 🎬');await box.press('Enter')
  await b.locator('.quote',{hasText:'Yes!'}).waitFor()
  await box.press('ArrowUp');const edit=a.getByLabel('Edit message');await edit.fill('Starting at **9** 🎬');await edit.press('Enter');await b.getByText('edited').waitFor()
  await a.waitForTimeout(200);await shot(a,'chat')
  // Long history, scrolling and jumping back.
  const channel=s.app.db.get("select id from channels where kind='text'").id,ids=s.app.db.all('select id from users order by id').map(u=>u.id)
  for(let i=0;i<130;i++)s.app.ctx.post(ids[i%7<4?0:1],channel,{content:'Line '+i})
  // The page redraws for each message. This burst takes about 2 s on an idle computer and up to 14 s on a busy one.
  await b.getByText('Line 129').waitFor({timeout:30000})
  await b.reload();await b.getByText('Line 129').waitFor()
  assert.equal(await b.getByText('Line 20',{exact:true}).count(),0)
  for(let i=0;i<12&&!await b.getByText('Line 20',{exact:true}).count();i++){await b.getByRole('log').evaluate(e=>e.scrollTop=0);await b.waitForTimeout(150)}
  assert.equal(await b.getByText('Line 20',{exact:true}).count(),1)
  await b.getByRole('button',{name:'Jump to latest'}).click();await b.waitForTimeout(200)
  assert.ok(await b.getByRole('log').evaluate(e=>e.scrollHeight-e.scrollTop-e.clientHeight<5))
  // The app recovers by itself after its connection drops.
  for(const c of s.app.ctx.gateway.wss.clients)c.terminate()
  await box.fill('Still here');await a.waitForTimeout(1500);await box.press('Enter');await b.getByText('Still here').waitFor()
  await a.getByRole('button',{name:'Server settings'}).click();await a.getByLabel('Server name').fill('Half typed')
  await other.fill('interrupting');await other.press('Enter');await a.getByText('interrupting').waitFor({state:'attached'})
  assert.equal(await a.getByLabel('Server name').inputValue(),'Half typed');await a.keyboard.press('Escape')
  const phone=await person({viewport:{width:390,height:780},hasTouch:true,isMobile:true});await phone.goto(s.base)
  await phone.getByLabel('Username').fill('kit');await phone.getByLabel('Password').fill('another password');await phone.getByRole('button',{name:'Sign in'}).click()
  await phone.getByText('Still here').waitFor();await shot(phone,'phone')
  await phone.getByRole('button',{name:'Channels'}).click();await phone.getByRole('button',{name:'Lounge',exact:true}).waitFor();await phone.waitForTimeout(250);await shot(phone,'phone-menu')
  assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await a.getByRole('button',{name:'Settings',exact:true}).click();await a.getByRole('tab',{name:'Appearance'}).click();await a.getByLabel('Light').check();await shot(a,'settings');await a.keyboard.press('Escape');await shot(a,'light')
  assert.deepEqual(problems,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
