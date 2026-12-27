import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {start} from './helpers.js'
const shots=process.env.SHOTS,axe=readFileSync('node_modules/axe-core/axe.min.js','utf8')
const sizes={desktop:{viewport:{width:1280,height:800}},phone:{viewport:{width:360,height:740},hasTouch:true,isMobile:true}}
for(const [size,view] of Object.entries(sizes))for(const colorScheme of ['dark','light'])test(`${size} ${colorScheme}: readable, labelled and nothing cut off`,{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch(),found=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code)
  for(const content of ['Hello there','A **longer** message with `code` and https://example.com/a/very/long/address/that/has/no/spaces/at/all/and/keeps/going/on'])await ann.call('POST',`/channels/${w.general}/messages`,{content})
  await ann.call('POST',`/channels/${w.general}/messages`,{content:'Which film?',poll:{options:['A film with a rather long name that has to wrap on a phone','Another'],multi:true}});await ann.call('POST',`/servers/${w.server}/events`,{name:'Movie night with a long name',details:'Bring snacks',starts:Date.now()+7200000,place:w.lounge})
  const first=(await ann.call('GET',`/channels/${w.general}/messages`)).body.messages.find(m=>m.content==='Hello there');await ann.call('POST',`/channels/${w.general}/messages`,{forward:first.id})
  const hook=(await w.owner.call('POST',`/channels/${w.general}/webhooks`,{name:'Builds'})).body.path;await fetch(s.base+hook,{method:'POST',headers:{'content-type':'application/json'},body:'{"content":"Build passed"}'})
  const c=await browser.newContext({...view,colorScheme}),[name,value]=w.owner.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}])
  const p=await c.newPage();p.setDefaultTimeout(6000);await p.goto(s.base);await p.getByRole('log').getByText('Hello there').first().waitFor()
  const check=async where=>{
   await p.waitForTimeout(250);await p.evaluate(axe)
   const bad=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']})).violations.map(v=>v.id+': '+v.nodes.slice(0,4).map(n=>n.target.join(' ')+' ('+(n.any[0]?.message??'').slice(0,110)+')').join(' | ')))
   const wide=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(wide>0)bad.push('page is '+wide+'px too wide')
   found.push(...bad.map(b=>where+' > '+b));if(shots)await p.screenshot({path:`${shots}/access-${size}-${colorScheme}-${where}.png`})
  }
  await check('chat')
  const small=size==='phone',menu=async()=>{if(small)await p.getByRole('button',{name:'Channels',exact:true}).click()}
  if(small){
   // There is no hover on a phone, so one tap has to reveal the message actions.
   const line=p.locator('.message',{hasText:'Hello there'}).first();await line.getByText('Hello there').tap();await line.getByRole('button',{name:'Reply'}).tap();await p.getByText('Replying to').waitFor()
   const cut=await line.locator('.actions').evaluate(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth});if(cut)found.push('message actions are cut off')
   await check('reply');await p.getByRole('button',{name:'Cancel reply'}).tap()
   await menu();await check('drawer')
  }
  await p.getByRole('button',{name:'Server settings'}).click();for(const t of ['Roles','Emoji','Sounds','Invites']){await p.getByRole('tab',{name:t}).click();await check('server-'+t)};await p.getByRole('button',{name:'Close',exact:true}).click()
  const shown=async name=>{if(small&&!await p.getByRole('button',{name}).first().isVisible())await menu()},shut=()=>p.getByRole('button',{name:'Close',exact:true}).click()
  await shown('Mentions');await p.getByRole('button',{name:'Mentions'}).click();await check('mentions');await shut();await shown(/^Events/);await p.getByRole('button',{name:/^Events/}).click();await check('events');await p.getByRole('button',{name:'Plan an event'}).click();await check('event-plan');await shut()
  await shown('Settings for general');await p.getByRole('button',{name:'Settings for general'}).click();await p.getByRole('tab',{name:'Webhooks'}).click();await check('webhooks');await shut()
  if(small&&!await p.getByRole('button',{name:'Settings',exact:true}).isVisible())await menu()
  await p.getByRole('button',{name:'Settings',exact:true}).click();await check('settings');await p.getByRole('tab',{name:'Security'}).click();await p.getByText('This device').waitFor();await check('security');await p.getByRole('button',{name:'Turn on…'}).click();await p.getByLabel('Your password').fill('correct horse owner');await p.getByRole('button',{name:'Continue'}).click();await p.locator('.qr').waitFor();await check('two-step');await p.getByRole('button',{name:'Close',exact:true}).click()
  if(small&&!await p.getByRole('button',{name:'Direct messages'}).isVisible())await menu()
  await p.getByRole('button',{name:'Direct messages'}).click();await check('home')
  assert.deepEqual(found,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
for(const colorScheme of ['dark','light'])test(`film night and message menu, ${colorScheme}: readable`,{timeout:60000},async()=>{
 const s=await start({publicDir:'chat/public'}),browser=await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}),found=[]
 try{
  const w=await s.world(),ann=await s.user('ann',w.code);await ann.call('POST',`/channels/${w.general}/messages`,{content:'See #general, @owner'})
  const page=async u=>{const c=await browser.newContext({viewport:{width:1000,height:700},colorScheme}),[name,value]=u.cookie().split('=');await c.addCookies([{name,value,url:s.base,httpOnly:true,sameSite:'Strict'}]);const p=await c.newPage();p.setDefaultTimeout(10000);await p.goto(s.base);await p.getByRole('log').getByText('See').waitFor();return p}
  const check=async(p,where)=>{await p.waitForTimeout(350);await p.evaluate(axe);found.push(...await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']})).violations.map(v=>v.id+': '+v.nodes.slice(0,4).map(n=>n.target.join(' ')).join(' | '))).then(b=>b.map(x=>where+' > '+x)))}
  const a=await page(w.owner),b=await page(ann),m=a.locator('.message',{hasText:'See'});await m.hover();await m.getByRole('button',{name:'More',exact:true}).click();await check(a,'menu');await a.keyboard.press('Escape')
  for(const p of [a,b]){await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor()}
  await a.getByLabel('Watch a file together',{exact:true}).first().setInputFiles('fixtures/clock.webm');await b.getByRole('button',{name:/Get it from owner/}).waitFor();await check(b,'choose');await b.getByRole('button',{name:/Get it from owner/}).click()
  const send=a.locator('.party').getByRole('button',{name:'Send',exact:true});await send.waitFor();await check(a,'asked');await check(b,'asking');await send.click();await b.getByText('This copy came from').waitFor();await check(b,'arrived')
  assert.deepEqual(found,[]);assert.deepEqual(s.errors,[])
 }finally{await browser.close();await s.stop()}
})
