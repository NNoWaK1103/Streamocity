import {useState} from 'preact/hooks'
import {attempt,call,open} from './api.js'
import {hooks,pref,set,state,toast,useStore} from './store.js'
import {serverTabs,userTabs} from './dialogs.jsx'
import {slots} from './slots.js'
import {Form,IconButton,Modal,nameOf} from './ui.jsx'
import {channelTitle,levelOf,muted} from './model.js'
// Sounds and desktop pop-ups belong to a device. What to be told about follows the account.
const settings=()=>({desktop:false,sound:true,...pref.get('notify',{})})
let audio
function chime(notes=[660,880]){
 try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume();notes.forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.09;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.08,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.22);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+.25)})}catch{/* Sound is optional. */}
}
function show(title,body,channel){
 const native=globalThis.OpenStreamApp
 if(native?.notify){if(settings().desktop)native.notify(title,body,String(channel));return}
 if(!settings().desktop||typeof Notification==='undefined'||Notification.permission!=='granted')return
 try{const n=new Notification(title,{body,tag:'c'+channel,silent:true});n.onclick=()=>{focus();open(channel);n.close()}}catch{/* Mobile browsers need a service worker for this. */}
}
hooks.message.push((m,c,mentioned)=>{
 if(m.author===state.me||state.relations?.get(m.author)==='block'||state.status==='dnd')return
 const level=levelOf(c),s=settings();if(level==='none'||level==='mentions'&&!mentioned||document.hasFocus()&&state.channel===c.id)return
 if(s.sound)chime()
 show(c.server?`${nameOf(m.author)} in #${c.name}`:nameOf(m.author),(m.content||'Sent a file').replace(/\|\|[^]*?\|\|/g,'[spoiler]').slice(0,180),c.id)
})
hooks.ring=[(c,user)=>{if(state.status==='dnd'||muted(c)||state.relations?.get(user)==='block')return;if(settings().sound)chime([523,659,784,659,784]);show(nameOf(user),'Incoming call',c.id)}]
const until=t=>new Date(t).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'})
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
function Tab(){
 const every=useStore().notify[0]?.level==='all',[s,setS]=useState(settings()),save=p=>{const n={...s,...p};setS(n);pref.set('notify',n)}
 const desktop=async on=>{if(on&&globalThis.OpenStreamApp?.askNotify)globalThis.OpenStreamApp.askNotify();else if(on){if(typeof Notification==='undefined')return toast('Desktop notifications are not available here');if(await Notification.requestPermission()!=='granted')return toast('Notifications are blocked in your browser settings')}save({desktop:on})}
 return <div class="stack"><p class="dim">You are notified about mentions, direct messages and calls.</p><label class="check"><input type="checkbox" checked={s.desktop} onChange={e=>desktop(e.currentTarget.checked)}/> Desktop notifications</label><label class="check"><input type="checkbox" checked={s.sound} onChange={e=>{save({sound:e.currentTarget.checked});if(e.currentTarget.checked)chime()}}/> Sounds</label><label class="check"><input type="checkbox" checked={every} onChange={e=>attempt('PUT','/notify/0',{level:e.currentTarget.checked?'all':'default'})}/> Also notify me about every server message</label><p class="dim">Each server and channel can have its own choice. Those choices follow your account. Sounds and desktop notifications are set on each device.</p></div>
}
userTabs.push({name:'Notifications',Body:Tab})
