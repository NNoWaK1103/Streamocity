import {useState} from 'preact/hooks'
import {attempt,call,open,send} from './api.js'
import {hooks,pref,set,state,toast,useStore} from './store.js'
import {serverTabs,userTabs} from './dialogs.jsx'
import {slots} from './slots.js'
import {Form,IconButton,Modal,nameOf} from './ui.jsx'
import {channelTitle,levelOf,muted} from './model.js'
import {hours} from './format.jsx'
import {voice} from './voice.js'
// Sounds and desktop pop-ups belong to a device. What to be told about follows the account.
const settings=()=>({desktop:false,sound:true,...pref.get('notify',{})})
let audio
function chime(notes=[660,880]){
 try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume();notes.forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.09;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.08,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.25)})}catch{/* Sound is optional. */}
}
function show(title,body,channel){
 if(settings().push&&state.push)return // The server sends these to this device.
 const native=globalThis.OpenStreamApp
 if(native?.notify){if(settings().desktop)native.notify(title,body,String(channel));return}
 if(!settings().desktop||typeof Notification==='undefined'||Notification.permission!=='granted')return
 try{const n=new Notification(title,{body,tag:'c'+channel,silent:true});n.onclick=()=>{focus();open(channel);n.close()}}catch{/* Mobile browsers need a service worker for this. */}
}
// The Android app checks for messages by itself while it is closed. It needs to know what this page already handled.
const phone=globalThis.OpenStreamApp?.background?globalThis.OpenStreamApp:null
if(phone)hooks.sync.push(d=>{if(!d)return phone.background(false);phone.background(settings().desktop);phone.seen(String(Math.max(0,...d.channels.map(c=>c.last))))})
hooks.message.push((m,c,mentioned)=>{
 phone?.seen(String(m.id))
 if(m.author===state.me||state.relations?.get(m.author)==='block'||state.status==='dnd')return
 const level=levelOf(c),s=settings();if(level==='none'||level==='mentions'&&!mentioned||document.hasFocus()&&state.channel===c.id)return
 if(s.sound)chime()
 show(c.server?`${nameOf(m.author,c.server)} in #${c.name}`:nameOf(m.author),(m.content||(m.lock||m.bad?'New message':'Sent a file')).replace(/\|\|[^]*?\|\|/g,'[spoiler]').slice(0,180),c.id)
})
hooks.ring=[(c,user)=>{if(state.status==='dnd'||muted(c)||state.relations?.get(user)==='block')return;if(settings().sound)chime([523,659,784,659,784]);show(nameOf(user),'Incoming call',c.id)}]
// People coming and going in my call. Somebody who only reconnects makes no sound.
hooks.voice.push((d,before)=>{
 if(d.channel!==voice.channel||voice.phase!=='live'||voice.deaf||settings().joins===false)return
 const was=new Set(before.map(m=>m.user)),now=new Set(d.members.map(m=>m.user)),other=(a,b)=>[...a].some(u=>u!==state.me&&!b.has(u))
 if(other(now,was))chime([523,659]);else if(other(was,now))chime([523,392])
})
export const alertUser=(title,body,channel)=>{if(state.status==='dnd')return;if(settings().sound)chime([523,659,784]);show(title,body,channel)}
const until=t=>new Date(t).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit',...hours()})
function Choice({scope,channel,done}){
 const s=useStore(),n=s.notify[scope],on=n&&(!n.until||n.until>Date.now())?n:undefined,[level,setLevel]=useState(on?.level??'default')
 const options=[['default',channel?.server?'Same as the server':channel?'Every message':'Same as my account'],...(channel&&!channel.server?[]:[['all','Every message'],['mentions','Only mentions']]),['none','Nothing']]
 return <Form label="Save" submit={async f=>{await call('PUT','/notify/'+scope,{level,...(level==='none'&&+f.minutes?{minutes:+f.minutes}:{})});done?done():toast('Saved','good')}}>
  <fieldset class="statuses"><legend>Notify me about</legend>{options.map(([v,label])=><label key={v}><input type="radio" name="level" checked={level===v} onChange={()=>setLevel(v)}/>{label}</label>)}</fieldset>
  {level==='none'&&<label class="field"><span>For how long</span><select name="minutes"><option value="">Until I change it</option><option value="60">1 hour</option><option value="480">8 hours</option><option value="1440">1 day</option><option value="10080">1 week</option></select></label>}
  {on?.until&&<p class="dim">Muted until {until(on.until)}.</p>}
 </Form>
}
slots.header.push(({c})=>{useStore();const off=muted(c);return <IconButton icon="bell" off={off} aria-pressed={off} label="Notifications" onClick={()=>set({modal:()=><Modal title={`Notifications for ${c.server?'#':''}${channelTitle(c)}`}><Choice scope={c.id} channel={c} done={()=>set({modal:null})}/></Modal>})}/>})
serverTabs.push({name:'Notifications',Body:({sid})=><Choice scope={sid}/>})
// --- Notifications while the app is closed
const canPush=()=>!!state.push&&'serviceWorker' in navigator&&'PushManager' in globalThis&&!globalThis.OpenStreamApp
const focus=()=>send('focus',{on:document.hasFocus()&&!document.hidden})
hooks.sync.push(d=>{state.push=d?.push??null;if(d)focus()})
for(const [t,e] of [[globalThis,'focus'],[globalThis,'blur'],[document,'visibilitychange']])t.addEventListener(e,()=>state.phase==='app'&&focus())
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.open)open(e.data.open)})
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
async function subscribe(){
 const reg=await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready
 const make=()=>reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(state.push)})
 // A subscription made for another server key cannot be reused.
 const sub=await make().catch(async e=>{const old=await reg.pushManager.getSubscription();if(!old)throw e;await old.unsubscribe();return make()})
 await call('POST','/push',sub.toJSON())
}
async function unsubscribe(){
 const sub=await (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription()
 if(sub){await call('POST','/push/remove',{endpoint:sub.endpoint}).catch(()=>{});await sub.unsubscribe()}
}
// Signing in again, or as someone else, has to tie this device to the current session.
let tied=0
hooks.sync.push(d=>{if(!d)tied=0;else if(tied!==d.me){tied=d.me;if(settings().push&&d.push&&canPush())subscribe().catch(()=>{})}})
function Tab(){
 const every=useStore().notify[0]?.level==='all',[s,setS]=useState(settings()),save=p=>{const n={...s,...p};setS(n);pref.set('notify',n)}
 const desktop=async on=>{if(on&&globalThis.OpenStreamApp?.askNotify)globalThis.OpenStreamApp.askNotify();else if(on){if(typeof Notification==='undefined')return toast('Desktop notifications are not available here');if(await Notification.requestPermission()!=='granted')return toast('Notifications are blocked in your browser settings')}save({desktop:on});phone?.background(on)}
 const away=async on=>{
  try{if(on){if(await Notification.requestPermission()!=='granted')return toast('Notifications are blocked in your browser settings');await subscribe()}else await unsubscribe();save({push:on})}
  catch(e){toast(e.name==='AbortError'||e.name==='NotAllowedError'?'This browser could not reach its push service':e.message)}
 }
 return <div class="stack"><p class="dim">You are notified about mentions, direct messages and calls.</p><label class="check"><input type="checkbox" checked={s.desktop} onChange={e=>desktop(e.currentTarget.checked)}/> {phone?'Phone notifications':'Desktop notifications'}</label>{phone&&<small class="dim">While the app is closed, Android checks your server about every 15 minutes. It may wait longer to save battery.</small>}{canPush()&&<label class="check"><input type="checkbox" checked={!!s.push} onChange={e=>away(e.currentTarget.checked)}/> Notify this device when the app is closed</label>}<label class="check"><input type="checkbox" checked={s.sound} onChange={e=>{save({sound:e.currentTarget.checked});if(e.currentTarget.checked)chime()}}/> Sounds</label><label class="check"><input type="checkbox" checked={s.joins!==false} onChange={e=>save({joins:e.currentTarget.checked})}/> Sound when someone joins or leaves my call</label><label class="check"><input type="checkbox" checked={every} onChange={e=>attempt('PUT','/notify/0',{level:e.currentTarget.checked?'all':'default'})}/> Also notify me about every server message</label><p class="dim">Each server and channel can have its own choice. Those choices follow your account. Sounds and desktop notifications are set on each device.</p></div>
}
userTabs.push({name:'Notifications',Body:Tab})
