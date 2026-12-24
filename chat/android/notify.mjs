// Runs after smoke.sh on an emulator: closes the app, sends a message, and expects Android to show it.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {_android} from 'playwright'
const base='http://127.0.0.1:4790',app='app.openstream.chat',sleep=ms=>new Promise(r=>setTimeout(r,ms))
const adb=(...a)=>{try{return execFileSync('adb',['shell',...a],{encoding:'utf8'})}catch(e){return String(e.stdout??'')}}
async function until(what,test,seconds=60){for(let i=0;i<seconds;i++){if(await test())return console.log('OK: '+what);await sleep(1000)}throw Error('Never happened: '+what+'\n'+adb('dumpsys','jobscheduler',app).slice(0,3000))}
function person(){let cookie='';return async(method,path,body)=>{const r=await fetch(base+'/api'+path,{method,headers:{origin:base,cookie,...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)}),set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0];const d=await r.json();assert.ok(r.ok,`${method} ${path}: ${JSON.stringify(d)}`);return d}}
const shown=text=>adb('dumpsys','notification','--noredact').includes(text),running=()=>adb('pidof',app).trim()
adb('pm','grant',app,'android.permission.POST_NOTIFICATIONS')
const [device]=await _android.devices();assert.ok(device,'no device')
const page=await (await device.webView({pkg:app},{timeout:60000})).page()
// The phone belongs to nick, who has phone notifications on.
await page.evaluate(async()=>{const r=await fetch('/api/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'nick',password:'correct horse nick'})});if(!r.ok)throw Error(await r.text());localStorage.setItem('chat.notify',JSON.stringify({desktop:true,sound:false}))})
const nick=person(),ann=person();await nick('POST','/login',{username:'nick',password:'correct horse nick'})
const {id:server}=await nick('POST','/servers',{name:'Home'})
const invite=await nick('POST',`/servers/${server}/invites`,{});await ann('POST','/register',{username:'ann',password:'correct horse ann',invite:invite.code??invite.invite?.code})
await page.reload();await page.getByRole('textbox',{name:'Message'}).waitFor({timeout:60000});const channel=+(await page.evaluate(()=>location.hash)).match(/\d+/)[0]
await until('the check is planned',()=>adb('dumpsys','jobscheduler',app).includes('CheckJob'))
await ann('POST',`/channels/${channel}/messages`,{content:'@nick while open'});await page.getByText('while open').first().waitFor()
const second=(await nick('POST',`/servers/${server}/channels`,{name:'films',kind:'text'})).id
adb('input','keyevent','KEYCODE_HOME');await sleep(2000)
await until('the app is closed',()=>{adb('am','kill',app);return !running()},90)
await ann('POST',`/channels/${second}/messages`,{content:'@nick while closed'})
const check=()=>console.log('Run: '+adb('cmd','jobscheduler','run','-f',app,'1').trim())
check();await until('the message appears although the app is closed',()=>shown('while closed'))
assert.ok(shown('ann in #films'));assert.ok(!shown('while open'),'a message already seen is not repeated')
// A second check right away must not fail or repeat anything.
await nick('PUT',`/channels/${second}/read`,{message:Number.MAX_SAFE_INTEGER}).catch(()=>{});check();await sleep(5000)
adb('am','start','-W','-n',app+'/.MainActivity','--es','channel',String(second))
const again=await (await device.webView({pkg:app},{timeout:60000})).page(),where=()=>again.evaluate(()=>location.hash+' '+document.querySelector('h1')?.textContent).catch(e=>e.message)
await until('a tapped notification opens its channel',async()=>(await where()).endsWith(' films'),30).catch(async e=>{throw Error(e.message.split('\n')[0]+'. The page is at '+await where())})
// The same while the app is already open.
adb('am','start','-W','-n',app+'/.MainActivity','--es','channel',String(channel));await until('and again while the app is open',async()=>(await where()).endsWith(' general'),20)
await device.close();console.log('Android app: notifies about messages while it is closed')
