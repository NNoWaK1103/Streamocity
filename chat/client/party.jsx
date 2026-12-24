import {useEffect,useRef,useState} from 'preact/hooks'
import {send} from './api.js'
import {hooks,changed,toast,useStore,pref} from './store.js'
import {voice} from './voice.js'
import {IconButton,nameOf} from './ui.jsx'
import {clock,correct,matches,stamp,target} from './sync.js'
const time=clock(),serverNow=()=>Date.now()+time.offset()
let file=null,pings
function ping(){send('party:ping',{t:Date.now()})}
hooks.event['party:pong']=d=>time.add(d.t,Date.now(),d.now)
hooks.event.party=d=>{
 const old=voice.party;voice.party=d.party
 if(!d.party){clearInterval(pings);pings=null;close();return}
 if(!pings){time.reset();for(let i=0;i<5;i++)setTimeout(ping,i*200);pings=setInterval(ping,15000)}
 if(old&&old.id!==d.party.id&&file?.party!==d.party.id&&file&&matches(d.party,file)==='different')close()
}
function close(){if(file){URL.revokeObjectURL(file.url);file=null}}
function read(f){
 return new Promise((ok,no)=>{
  const url=URL.createObjectURL(f),v=document.createElement('video');v.preload='metadata'
  const done=()=>{v.ondurationchange=null;const {duration,videoWidth}=v;v.removeAttribute('src');videoWidth&&duration>0?ok({url,name:f.name,size:f.size,duration}):(URL.revokeObjectURL(url),no(Error('That file has no video this browser can play')))}
  // Recorded files often leave out their length. Seeking past the end makes the browser find it.
  v.onloadedmetadata=()=>{if(Number.isFinite(v.duration))return done();v.ondurationchange=()=>{if(Number.isFinite(v.duration))done()};v.currentTime=1e7}
  v.onerror=()=>{URL.revokeObjectURL(url);no(Error('This browser cannot play that file. MP4 with H.264 or WebM usually works.'))}
  v.src=url
 })
}
async function choose(list,begin){
 const f=list[0];if(!f)return
 try{
  const next=await read(f);close();file=next
  if(begin)send('party:start',{name:f.name,size:f.size,duration:next.duration})
  changed()
 }catch(e){toast(e.message)}
}
function Pick({label,begin,icon}){
 const ref=useRef()
 return <><input ref={ref} type="file" accept="video/*,.mkv" hidden aria-label={label} onChange={e=>{const l=[...e.currentTarget.files];e.currentTarget.value='';choose(l,begin)}}/>{icon?<IconButton icon="film" label={label} onClick={()=>ref.current.click()}/>:<button type="button" class="primary" onClick={()=>ref.current.click()}>{label}</button>}</>
}
export function PartyButton(){useStore();return voice.party?<IconButton icon="film" aria-pressed label="Stop watching together" onClick={()=>send('party:stop',{})}/>:<Pick icon begin label="Watch a file together"/>}
export function Party(){
 useStore()
 const p=voice.party,box=useRef(),video=useRef(),latest=useRef(p),[at,setAt]=useState(0),[drag,setDrag]=useState(null),[volume,setVolume]=useState(pref.get('partyVolume',1)),[blocked,setBlocked]=useState(false)
 latest.current=p
 useEffect(()=>{
  if(!p||!file)return
  const follow=()=>{
   const v=video.current,now=latest.current;if(!v||!now||v.readyState<1)return
   const goal=target(now,serverNow()),done=goal>=now.duration-.05
   setAt(goal)
   if(now.playing&&!done){
    if(v.paused)v.play().then(()=>setBlocked(false),e=>{if(e.name==='NotAllowedError')setBlocked(true)})
    if(v.seeking||v.readyState<3)return
    const drift=v.currentTime-goal,c=correct(drift)
    v.dataset.drift=Math.round(drift*1000)
    // Aim slightly ahead, because a jump takes a moment to finish.
    if(c.seek)v.currentTime=Math.min(now.duration,goal+.12)
    if(v.playbackRate!==c.rate)v.playbackRate=c.rate
   }else{if(!v.paused)v.pause();if(!v.seeking&&Math.abs(v.currentTime-goal)>.04)v.currentTime=goal}
  }
  follow();const t=setInterval(follow,250);return ()=>clearInterval(t)
 },[p?.id,p?.at,file])
 useEffect(()=>{if(video.current)video.current.volume=volume},[volume,file])
 if(!p)return null
 const move=(position,playing)=>send('party:move',{id:p.id,position,playing}),match=file&&matches(p,file)
 return <section class="party" ref={box} aria-label="Watch together">
  {file?<video ref={video} src={file.url} playsinline preload="auto" onClick={()=>move(at,!p.playing)}/>:<div class="pick"><b>{p.name}</b><p>{nameOf(p.by)} is playing this from their own copy. Choose your copy to watch in sync at full quality.</p><Pick label="Choose my copy"/></div>}
  {match==='different'&&<p class="warn pad">Your file has a different length ({stamp(file.duration)} instead of {stamp(p.duration)}), so scenes may not line up. <Pick label="Choose another"/></p>}
  {blocked&&<p class="pad"><button type="button" class="primary" onClick={()=>video.current.play().then(()=>setBlocked(false))}>Click to start playback</button></p>}
  <div class="bar2"><IconButton icon={p.playing?'pause':'play'} label={p.playing?'Pause for everyone':'Play for everyone'} onClick={()=>{const t=target(p,serverNow());move(t>=p.duration-.05&&!p.playing?0:t,!p.playing)}}/><time>{stamp(drag??at)} / {stamp(p.duration)}</time>
   <input type="range" min="0" max={p.duration} step="0.1" value={drag??at} aria-label="Position for everyone" onInput={e=>setDrag(+e.currentTarget.value)} onChange={e=>{move(+e.currentTarget.value,p.playing);setDrag(null)}}/>
   {file&&<input class="volume" type="range" min="0" max="1" step="0.05" value={volume} aria-label="My volume" onInput={e=>{setVolume(+e.currentTarget.value);pref.set('partyVolume',+e.currentTarget.value)}}/>}
   <IconButton icon="full" label="Full screen" onClick={()=>document.fullscreenElement?document.exitFullscreen():box.current.requestFullscreen?.()}/><IconButton icon="close" label="Stop for everyone" onClick={()=>send('party:stop',{})}/></div>
 </section>
}
