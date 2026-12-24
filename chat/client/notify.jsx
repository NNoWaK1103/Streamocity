import {useState} from 'preact/hooks'
import {open} from './api.js'
import {hooks,pref,state,toast,useStore,changed} from './store.js'
import {channelTabs,userTabs} from './dialogs.jsx'
import {slots} from './slots.js'
import {nameOf,IconButton} from './ui.jsx'
import {channelTitle} from './model.js'
const settings=()=>({desktop:false,sound:true,all:false,...pref.get('notify',{})})
export const quiet=id=>pref.get('quiet',[]).includes(id)
const toggle=id=>{pref.set('quiet',quiet(id)?pref.get('quiet',[]).filter(x=>x!==id):[...pref.get('quiet',[]),id]);changed()}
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
 if(m.author===state.me||state.relations?.get(m.author)==='block'||quiet(c.id))return
 if(state.status==='dnd')return
 const s=settings();if(!(mentioned||!c.server||s.all)||document.hasFocus()&&state.channel===c.id)return
 if(s.sound)chime()
 show(c.server?`${nameOf(m.author)} in #${c.name}`:nameOf(m.author),(m.content||'Sent a file').replace(/\|\|[^]*?\|\|/g,'[spoiler]').slice(0,180),c.id)
})
hooks.ring=[(c,user)=>{if(state.status==='dnd'||quiet(c.id)||state.relations?.get(user)==='block')return;if(settings().sound)chime([523,659,784,659,784]);show(nameOf(user),'Incoming call',c.id)}]
slots.header.push(({c})=>{useStore();const q=quiet(c.id);return <IconButton icon="bell" off={q} aria-pressed={q} label={q?'Turn notifications on':'Mute notifications'} onClick={()=>toggle(c.id)}/>})
function Tab(){
 const [s,setS]=useState(settings()),save=p=>{const n={...s,...p};setS(n);pref.set('notify',n)}
 const desktop=async on=>{if(on&&globalThis.OpenStreamApp?.askNotify)globalThis.OpenStreamApp.askNotify();else if(on){if(typeof Notification==='undefined')return toast('Desktop notifications are not available here');if(await Notification.requestPermission()!=='granted')return toast('Notifications are blocked in your browser settings')}save({desktop:on})}
 return <div class="stack"><p class="dim">You are notified about mentions, direct messages and calls.</p><label class="check"><input type="checkbox" checked={s.desktop} onChange={e=>desktop(e.currentTarget.checked)}/> Desktop notifications</label><label class="check"><input type="checkbox" checked={s.sound} onChange={e=>{save({sound:e.currentTarget.checked});if(e.currentTarget.checked)chime()}}/> Sounds</label><label class="check"><input type="checkbox" checked={s.all} onChange={e=>save({all:e.currentTarget.checked})}/> Also notify me about every server message</label></div>
}
userTabs.push({name:'Notifications',Body:Tab})
