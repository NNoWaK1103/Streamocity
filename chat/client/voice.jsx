import {useEffect,useRef,useState} from 'preact/hooks'
import {open} from './api.js'
import {state,set,useStore,hooks,pref,toast} from './store.js'
import {slots} from './slots.js'
import {P,can,channelTitle} from './model.js'
import {Avatar,Form,Icon,IconButton,Modal,nameOf} from './ui.jsx'
import {Party,PartyButton} from './party.jsx'
import {userTabs} from './dialogs.jsx'
import {voice,presets,join,leave,setMuted,setDeaf,shareScreen,shareCamera,stopStream,watch,unwatch,viewers,volume,setVolume,setBuffer,helps,setHelps,passing,picture,ptt,openMic,askMic,shape,tuneMic,setLoud,loudness} from './voice.js'
import {renderer} from '../../renderer.js'
const canShare=()=>!!navigator.mediaDevices?.getDisplayMedia
function Controls({c}){
 useStore()
 const stream=can(c,P.STREAM)
 return <div class="controls"><IconButton icon="mic" off={voice.muted||voice.deaf} aria-pressed={!voice.muted&&!voice.deaf} label={voice.muted||voice.deaf?'Unmute':'Mute'} onClick={()=>setMuted(!voice.muted&&!voice.deaf)}/><IconButton icon="deaf" off={voice.deaf} aria-pressed={voice.deaf} label={voice.deaf?'Undeafen':'Deafen'} onClick={()=>setDeaf(!voice.deaf)}/>
  {stream&&<IconButton icon="camera" aria-pressed={!!voice.camera} label={voice.camera?'Turn camera off':'Turn camera on'} onClick={()=>shareCamera().catch(()=>toast('Camera unavailable or blocked'))}/>}
  {stream&&canShare()&&<IconButton icon="screen" aria-pressed={!!voice.screen} label={voice.screen?'Stop sharing':'Share screen'} onClick={()=>voice.screen?stopStream('screen'):set({modal:Share})}/>}
  {stream&&<PartyButton/>}
  {slots.controls.map((X,i)=><X key={i} c={c}/>)}
  <button type="button" class="danger" onClick={()=>leave()}>Leave</button></div>
}
function Share(){
 const [id,setId]=useState(pref.get('preset','movie')),p=presets.find(x=>x.id===id)??presets[2],[audio,setAudio]=useState(pref.get('shareAudio',48000))
 const total=(p.bitrate+audio)/1000
 return <Modal title="Share your screen"><Form label="Choose what to share" submit={async f=>{
  pref.set('preset',id);pref.set('shareAudio',audio)
  try{pref.set('adapt',f.adapt==='on');pref.set('once',f.once==='on');await shareScreen(id,{codec:f.codec,audio,adapt:f.adapt==='on',once:f.once==='on'});set({modal:null})}catch(e){if(e.name==='NotAllowedError'||e.name==='AbortError')return;throw Error('Screen capture is not available here')}
 }}><fieldset class="presets"><legend>Quality</legend>{presets.map(x=><label key={x.id}><input type="radio" name="preset" value={x.id} checked={x.id===id} onChange={()=>setId(x.id)}/><b>{x.name}</b><small>{x.height}p{x.fps} · {x.bitrate<1e6?x.bitrate/1000+' kbps':x.bitrate/1e6+' Mbps'}</small></label>)}</fieldset>
  <label class="field"><span>Sound</span><select value={audio} onChange={e=>setAudio(+e.currentTarget.value)}><option value={0}>No sound</option><option value={48000}>Saver · 48 kbps</option><option value={64000}>Stereo · 64 kbps</option><option value={96000}>Stereo · 96 kbps</option></select></label>
  <label class="field"><span>Codec</span><select name="codec" disabled={!!p.codec}><option value="best">Best picture</option><option value="auto">Low power</option><option value="AV1" selected={p.codec==='AV1'}>Prefer AV1</option><option value="H264">Prefer H.264</option><option value="H265">Prefer H.265</option><option value="VP9">Prefer VP9</option><option value="VP8">Prefer VP8</option></select></label>
  <label class="check"><input type="checkbox" name="adapt" defaultChecked={pref.get('adapt',true)}/> Shrink the picture for viewers who cannot keep up</label>
  <label class="check"><input type="checkbox" name="once" defaultChecked={pref.get('once',false)}/> Save my upload when viewers offer to pass it on</label>
  <p class="dim">Up to {total<1000?Math.round(total)+' kbps':(total/1000).toFixed(1)+' Mbps'} of upload for each person watching. Nothing is sent until someone watches.</p></Form></Modal>
}
// Original keeps the browser's own playback, which graphics driver upscalers such as RTX need.
const looks=[['','Original'],['Crisp','Sharper · smooth enlarging, then careful sharpening']]
const chosen=s=>{const l=s.look??pref.get('look','');return looks.some(([v])=>v===l)?l:l?'Crisp':''}
function Picture(){
 const s=useStore(),look=chosen(s)
 return <Modal title="Picture options"><div class="stack"><fieldset class="statuses"><legend>Picture on this device</legend>{looks.map(([v,n])=><label key={v}><input type="radio" name="look" checked={look===v} onChange={()=>{pref.set('look',v);set({look:v})}}/>{n}</label>)}</fieldset><p class="dim">Sharper uses a little of this device's graphics card, and only while the picture is enlarged, such as in full screen. Keep Original for graphics driver upscaling such as RTX.</p>
  <label class="field"><span>Delay</span><select value={pref.get('buffer',0)} onChange={e=>setBuffer(+e.currentTarget.value)}><option value={0}>Automatic</option><option value={40}>Short · for games</option><option value={250}>Smooth · for an uneven connection</option></select></label>
  <label class="check"><input type="checkbox" checked={helps()} onChange={e=>setHelps(e.currentTarget.checked)}/> Help pass streams on</label><p class="dim">When the person sharing wants to save upload, you send the stream on to up to 2 others. This uses your upload and some of your graphics card or processor.</p></div></Modal>
}
// When the stream comes from somewhere new, the old picture stays until the new one has a frame to show.
function Watched({stream,muted,label,shown}){
 const box=useRef(),look=chosen(useStore()),[front,setFront]=useState(stream)
 useEffect(()=>{
  if(!look)return shown('')
  const v=box.current.querySelector('video:not(.waiting)'),c=document.createElement('canvas');c.hidden=true;c.setAttribute('aria-hidden','true');box.current.append(c)
  let text='';const status={get textContent(){return text},set textContent(t){text=t;shown(c.hidden?'':t)}}
  const r=renderer(v,c,{value:'Auto'},{checked:false},status,{value:look});r.refresh()
  return ()=>{r.stop();c.remove();shown('')}
 },[look,front])
 return <div class="screen" ref={box}>{[...new Set([front,stream])].map(x=><Video key={x.id} stream={x} muted={muted||x!==front} label={label} ready={x===front?undefined:()=>setFront(x)}/>)}</div>
}
function Video({stream,muted,label,ready}){
 const ref=useRef(),waiting=!!ready
 useEffect(()=>{if(!ready)return;const v=ref.current;if(!v.requestVideoFrameCallback){v.onloadeddata=ready;return}const id=v.requestVideoFrameCallback(ready);return ()=>v.cancelVideoFrameCallback(id)},[waiting])
 useEffect(()=>{const v=ref.current;v.srcObject=stream;v.play().catch(()=>{});return ()=>{v.srcObject=null}},[stream])
 useEffect(()=>{ref.current.muted=!!muted},[muted])
 return <video ref={ref} class={waiting?'waiting':undefined} aria-hidden={waiting||undefined} autoplay playsinline muted={muted} aria-label={label} onDblClick={e=>e.currentTarget.requestFullscreen?.()}/>
}
// Its own video element, so the window stays open while you look at other channels.
const canPop=()=>!!document.pictureInPictureEnabled
function Popped(){
 const s=useStore(),ref=useRef(),p=s.popped,i=p&&voice.ins.get(p.key),shows=i&&!i.failed&&picture(i)
 useEffect(()=>{if(p&&!shows)set({popped:null})},[p,shows])
 useEffect(()=>{const v=ref.current;if(!v||!shows)return;v.srcObject=shows;v.play().catch(()=>{});return ()=>{v.srcObject=null}},[shows])
 useEffect(()=>{
  const v=ref.current;if(!v)return
  const show=()=>v.requestPictureInPicture().catch(()=>{toast('This browser could not open the window');set({popped:null})}),gone=()=>set({popped:null})
  if(v.readyState)show();else v.addEventListener('loadedmetadata',show,{once:true})
  v.addEventListener('leavepictureinpicture',gone);return ()=>{v.removeEventListener('loadedmetadata',show);v.removeEventListener('leavepictureinpicture',gone);if(document.pictureInPictureElement===v)document.exitPictureInPicture().catch(()=>{})}
 },[p?.key,!!shows])
 useEffect(()=>{if(ref.current)ref.current.muted=!!(p?.quiet||voice.deaf)})
 return shows?<video ref={ref} class="popped" aria-hidden="true" playsinline/>:null
}
slots.panel.push(Popped)
function Stream({m,kind}){
 const s=useStore(),key=m.peer+':'+kind,out=s.popped?.key===key,box=useRef(),mine=m.peer===voice.self,i=voice.ins.get(m.peer+':'+kind),name=nameOf(m.user),own=voice[kind],[quiet,setQuiet]=useState(false),[drawn,setDrawn]=useState('')
 const x=i?.stats,shows=picture(i),seen=viewers(kind)
 return <figure class={'tile stream '+kind} ref={box}>{mine?own&&<Video stream={own.stream} muted label={`Your ${kind}`}/>:shows&&!i.failed?kind==='screen'?<Watched stream={shows} muted={quiet||out||voice.deaf} label={`${name}'s ${kind}`} shown={setDrawn}/>:<Video stream={shows} muted={quiet||out||voice.deaf} label={`${name}'s ${kind}`}/>
  :<div class="offer"><Avatar id={m.user}/><p>{i?.failed?'Could not connect to this stream.':i?'Connecting…':`${name} is sharing ${kind==='screen'?'their screen':'video'}`}</p>{(!i||i.failed)&&<button type="button" class="primary" onClick={()=>watch(m.peer,kind)}>{i?'Try again':'Watch'}</button>}</div>}
  <figcaption><span>{mine?kind==='screen'?`You · ${seen} watching`:'You':name}</span>{x&&kind==='screen'&&<small>{x.width}×{x.height} · {Math.round(x.fps??0)} fps · {x.codec}{x.kbps!==undefined&&` · ${x.kbps} kbps`}{x.route==='relayed'&&' · relayed'}{i.from!==i.peer&&` · passed on by ${nameOf(voice.members.get(voice.channel)?.find(p=>p.peer===i.from)?.user)}`}{!!passing(i)&&` · you pass it on to ${passing(i)}`}{drawn&&` · shown at ${drawn}`}</small>}
   <span class="end">{i?.stream&&i.sound&&<IconButton icon="voice" off={quiet} label={quiet?'Unmute stream':'Mute stream'} onClick={()=>setQuiet(!quiet)}/>}{i?.stream&&kind==='screen'&&<IconButton icon="gear" label="Picture options" onClick={()=>set({modal:Picture})}/>}{i?.stream&&canPop()&&<IconButton icon="pop" aria-pressed={out} label={out?'Close pop-out':'Pop out'} onClick={()=>set({popped:out?null:{key,quiet}})}/>}{(i?.stream||mine)&&<IconButton icon="full" label="Full screen" onClick={()=>document.fullscreenElement?document.exitFullscreen():box.current.requestFullscreen?.()}/>}{!mine&&i&&<IconButton icon="close" label="Stop watching" onClick={()=>unwatch(m.peer,kind)}/>}</span></figcaption></figure>
}
function Person({m}){
 useStore()
 const mine=m.peer===voice.self,talk=voice.speaking.has(m.peer)
 return <div class={'tile person'+(talk?' talking':'')}><Avatar id={m.user} size="large"/><b>{nameOf(m.user)}</b><span>{m.deaf?<Icon name="deaf" off/>:m.muted&&<Icon name="mic" off/>}</span>{!mine&&voice.channel&&voice.phase==='live'&&<input type="range" min="0" max="1" step="0.05" value={volume(m.user)} aria-label={`Volume for ${nameOf(m.user)}`} onInput={e=>setVolume(m.user,+e.currentTarget.value)}/>}</div>
}
slots.stage=function({c}){
 useStore()
 const members=voice.members.get(c.id)??[],here=voice.channel===c.id
 if(c.kind!=='voice'&&!members.length&&!here)return null
 const streams=members.flatMap(m=>['screen','camera'].filter(k=>m[k]).map(kind=>({m,kind})))
 return <section class={'stage'+(streams.length||here&&voice.party?' live':'')} aria-label="Voice">
  {here&&<Party/>}
  {here&&!!streams.length&&<div class="streams">{streams.map(({m,kind})=><Stream key={m.peer+kind} m={m} kind={kind}/>)}</div>}
  <div class="people-row">{members.map(m=><Person key={m.peer} m={m}/>)}{!members.length&&<p class="dim">{here?'Joining…':'Nobody is here yet.'}</p>}</div>
  {here?<Controls c={c}/>:can(c,P.CONNECT)?<button type="button" class="primary" onClick={()=>join(c.id)}>{c.kind==='voice'?'Join voice':'Join call'}</button>:<p class="dim">You cannot join this voice channel.</p>}
 </section>
}
slots.openVoice=c=>{open(c.id);if(can(c,P.CONNECT))join(c.id)}
slots.channelExtra.push(({c})=>{useStore();const list=c.kind==='voice'&&voice.members.get(c.id);return list?<ul class="in-voice">{list.map(m=><li key={m.peer} class={voice.speaking.has(m.peer)?'talking':''}><Avatar id={m.user} size="small"/><span>{nameOf(m.user)}</span>{(m.screen||m.camera)&&<i class="live-tag">Live</i>}{(m.muted||m.deaf)&&<Icon name={m.deaf?'deaf':'mic'} off/>}</li>)}</ul>:null})
slots.panel.push(()=>{const s=useStore(),c=s.channels.get(voice.channel);if(!c)return null
 return <div class="connected"><button type="button" class="text" onClick={()=>open(c.id)}><b>{voice.phase==='live'?s.connected?'Voice connected':'Reconnecting…':'Joining…'}</b><small>{channelTitle(c)}{voice.upload!==undefined&&` · ${voice.upload} kbps up`}</small></button><IconButton icon="mic" off={voice.muted||voice.deaf} label={voice.muted||voice.deaf?'Unmute microphone':'Mute microphone'} onClick={()=>setMuted(!voice.muted&&!voice.deaf)}/><IconButton icon="exit" label="Leave voice" class="red" onClick={()=>leave()}/></div>})
slots.header.push(({c})=>{useStore();return !c.server&&voice.channel!==c.id&&!voice.members.has(c.id)?<IconButton icon="phone" label="Start call" onClick={()=>join(c.id)}/>:null})
// --- Incoming calls in direct messages
const ringing=new Map()
hooks.voice.push((d,before)=>{
 const c=state.channels.get(d.channel);if(!c||c.server)return
 if(!before.length&&d.members.length&&d.members[0].user!==state.me&&voice.channel!==c.id){clearTimeout(ringing.get(c.id));ringing.set(c.id,setTimeout(()=>{ringing.delete(c.id);set({})},30000));for(const f of hooks.ring??[])f(c,d.members[0].user)}
 else if(!d.members.length||d.members.some(m=>m.user===state.me)){clearTimeout(ringing.get(c.id));ringing.delete(c.id)}
})
export function Ringing(){
 const s=useStore(),id=[...ringing.keys()][0],c=s.channels.get(id);if(!c)return null
 const stop=()=>{clearTimeout(ringing.get(id));ringing.delete(id);set({})}
 return <div class="ringing" role="alertdialog" aria-label="Incoming call"><Avatar id={(voice.members.get(id)??[])[0]?.user}/><div><b>{channelTitle(c)}</b><small>Incoming call</small></div><button type="button" class="primary" onClick={()=>{stop();slots.openVoice(c)}}>Join</button><button type="button" onClick={stop}>Dismiss</button></div>
}
// --- Settings
function MicTest({gate,gain,device,clean}){
 const [on,setOn]=useState(false),bar=useRef(),mine=useRef()
 useEffect(()=>{mine.current?.tune()},[gate,gain])
 useEffect(()=>{
  if(!on)return
  let over=false,frame,ctx,raw;const audio=new Audio()
  ;(async()=>{
   raw=await askMic();if(over)return raw.getTracks().forEach(t=>t.stop())
   const s=await shape(raw,true);if(over)return s?.close();mine.current=s
   audio.srcObject=s?.stream??raw;const out=pref.get('audio',{}).output;if(out)await audio.setSinkId?.(out).catch(()=>{});if(over)return;audio.play().catch(()=>{})
   ctx=new AudioContext();const a=ctx.createAnalyser(),data=new Float32Array(1024);a.fftSize=1024;ctx.createMediaStreamSource(raw).connect(a)
   const draw=()=>{a.getFloatTimeDomainData(data);let n=0;for(const x of data)n+=x*x;if(bar.current)bar.current.value=loudness(Math.sqrt(n/1024));frame=requestAnimationFrame(draw)};draw()
  })().catch(()=>{if(!over){toast('Microphone unavailable or blocked');setOn(false)}})
  return ()=>{over=true;cancelAnimationFrame(frame);audio.srcObject=null;raw?.getTracks().forEach(t=>t.stop());mine.current?.close();mine.current=null;ctx?.close().catch(()=>{})}
 },[on,device,clean])
 return <div class="mic-test"><button type="button" aria-pressed={on} onClick={()=>setOn(!on)}>{on?'Stop test':'Test microphone'}</button><div class="level"><meter ref={bar} min="0" max="100" value="0" aria-label="Microphone level"/>{!!gate&&<i style={{left:gate+'%'}}/>}</div><small>{on?'You hear what others would hear. Use headphones to avoid an echo.':'Hear yourself the way others do.'}</small></div>
}
function VoiceTab(){
 const [p,setP]=useState(pref.get('audio',{})),[list,setList]=useState([]),[key,setKey]=useState(ptt()),[wait,setWait]=useState(false)
 useEffect(()=>{navigator.mediaDevices?.enumerateDevices().then(setList).catch(()=>{})},[])
 const save=patch=>{const n={...p,...patch};setP(n);pref.set('audio',n);if(voice.channel&&!('camera' in patch))openMic().catch(()=>toast('Could not switch microphone'))}
 const Pick=({kind,name,label})=>{const own=list.filter(d=>d.kind===kind&&d.deviceId);return <label class="field"><span>{label}</span><select value={p[name]??''} onChange={e=>save({[name]:e.currentTarget.value})}><option value="">System default</option>{own.map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||`${label} ${i+1}`}</option>)}</select></label>}
 const savePtt=n=>{setKey(n);pref.set('ptt',n);setMuted(voice.muted)}
 // Moving a slider only changes numbers. The microphone is opened again at most once, when the slider rests.
 const rest=useRef()
 const slide=patch=>{const n={...p,...patch};setP(n);pref.set('audio',n);setLoud();clearTimeout(rest.current);rest.current=setTimeout(()=>Promise.resolve(tuneMic()).catch(()=>toast('Could not switch microphone')),120)}
 return <div class="stack">{Pick({kind:'audioinput',name:'input',label:'Microphone'})}
  <label class="field"><span>Microphone volume</span><input type="range" min="0" max="2" step="0.05" value={p.gain??1} onInput={e=>slide({gain:+e.currentTarget.value})}/><small>{Math.round((p.gain??1)*100)}%</small></label>
  <label class="field"><span>Input sensitivity</span><input type="range" min="0" max="100" step="1" value={p.gate??0} onInput={e=>slide({gate:+e.currentTarget.value})}/><small>{p.gate?'Quieter sounds than this are not sent. Test it below: your voice should pass the mark.':'Everything is sent. Move right to cut off keyboard and room noise.'}</small></label>
  <MicTest gate={p.gate??0} gain={p.gain} device={p.input} clean={p.clean}/>
  {Pick({kind:'audiooutput',name:'output',label:'Speakers'})}<label class="field"><span>Volume of voices</span><input type="range" min="0" max="1" step="0.05" value={p.volume??1} onInput={e=>slide({volume:+e.currentTarget.value})}/><small>{Math.round((p.volume??1)*100)}%</small></label>{Pick({kind:'videoinput',name:'camera',label:'Camera'})}<p class="dim">Names appear after you allow the microphone. New speakers and cameras apply the next time you join.</p>
  <label class="check"><input type="checkbox" checked={p.clean!==false} onChange={e=>save({clean:e.currentTarget.checked})}/> Reduce background noise</label>
  <label class="check"><input type="checkbox" checked={key.on} onChange={e=>savePtt({...key,on:e.currentTarget.checked})}/> Push to talk</label>
  {key.on&&<button type="button" onClick={()=>setWait(true)} onKeyDown={e=>{if(wait){e.preventDefault();e.stopPropagation();setWait(false);if(e.key!=='Escape')savePtt({...key,code:e.code})}}}>{wait?'Press a key…':`Key: ${key.code}`}</button>}
  {key.on&&<p class="dim">Works while this window is focused.</p>}<p class="dim">In a call, Ctrl+Shift+M mutes and Ctrl+Shift+D deafens.</p></div>
}
userTabs.push({name:'Voice',Body:VoiceTab})
