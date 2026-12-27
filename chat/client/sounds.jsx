import {useState} from 'preact/hooks'
import {attempt,send as say} from './api.js'
import {changed,hooks,pref,set,toast,useStore} from './store.js'
import {send} from './files.jsx'
import {serverTabs} from './dialogs.jsx'
import {slots} from './slots.js'
import {P,can,server} from './model.js'
import {voice} from './voice.js'
import {isBlocked} from './social.jsx'
import {Field,Form,IconButton,Modal,nameOf} from './ui.jsx'
const LONGEST=10,loud=()=>pref.get('soundVolume',.5),playing=new Set()
// Everyone plays their own copy, so a sound costs the person who pressed it no streaming upload.
hooks.event.sound=d=>{
 if(voice.deaf||!voice.channel||isBlocked(d.user))return
 const seen=voice.heard={user:d.user,name:d.name};changed();setTimeout(()=>{if(voice.heard===seen){voice.heard=null;changed()}},3000)
 if(!loud()||playing.size>=4)return
 const a=new Audio('/api/files/'+d.file),out=pref.get('audio',{}).output;a.volume=loud();playing.add(a)
 const done=()=>playing.delete(a);a.onended=a.onerror=done;setTimeout(()=>{a.pause();done()},(LONGEST+2)*1000)
 if(out)a.setSinkId?.(out).catch(()=>{});a.play().catch(done)
}
function Board({sid}){
 useStore();const list=server(sid)?.sounds??[],[v,setV]=useState(loud())
 return <Modal title="Soundboard"><div class="stack">{list.length?<div class="board">{list.map(x=><button type="button" key={x.id} onClick={()=>say('sound:play',{sound:x.id})}>{x.name}</button>)}</div>:<p class="dim">No sounds yet. Add some in Server settings.</p>}
  <label class="field"><span>How loud sounds are for me</span><input type="range" min="0" max="1" step="0.05" value={v} onInput={e=>{const n=+e.currentTarget.value;setV(n);pref.set('soundVolume',n)}}/><small>{v?'Everyone in the call hears what you press.':'Sounds are off for you.'}</small></label></div></Modal>
}
slots.controls.push(({c})=>{const x=server(c.server);return x&&(x.sounds?.length||can(x,P.MANAGE_SERVER))?<><IconButton icon="sounds" label="Soundboard" onClick={()=>set({modal:()=><Board sid={x.id}/>})}/>{voice.heard&&<small class="heard" role="status">{nameOf(voice.heard.user)} played {voice.heard.name}</small>}</>:null})
const seconds=file=>new Promise((ok,no)=>{const url=URL.createObjectURL(file),a=new Audio(),end=(f,v)=>{URL.revokeObjectURL(url);f(v)};a.preload='metadata';a.onloadedmetadata=()=>{if(Number.isFinite(a.duration))return end(ok,a.duration);a.ondurationchange=()=>Number.isFinite(a.duration)&&end(ok,a.duration);a.currentTime=1e7};a.onerror=()=>end(no,Error('This browser cannot play that file'));a.src=url})
function Sounds({sid}){
 useStore();const list=server(sid)?.sounds??[],[round,setRound]=useState(0)
 return <><p class="dim">Up to 48 sounds of {LONGEST} seconds and 1 MB each. Anyone in a voice channel can play them.</p><Form key={round} label="Add sound" submit={async f=>{if(await seconds(f.file)>LONGEST+.5)throw Error(`Sounds can be at most ${LONGEST} seconds long`);await send('POST',`/servers/${sid}/sounds`,f.file,{'X-File-Name':encodeURIComponent(f.name)});setRound(n=>n+1);toast('Sound added','good')}}><Field label="Name" name="name" required maxlength="32"/><Field label="Sound file" name="file" type="file" accept="audio/*,.webm" required/></Form>
  <ul class="rows">{list.map(x=><li key={x.id}><span>{x.name}</span><button type="button" aria-label={`Remove ${x.name}`} onClick={()=>attempt('DELETE',`/servers/${sid}/sounds/${x.id}`)}>Remove</button></li>)}</ul></>
}
serverTabs.push({name:'Sounds',Body:Sounds,when:s=>can(s,P.MANAGE_SERVER)})
