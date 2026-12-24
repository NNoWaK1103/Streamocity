import {useEffect,useState} from 'preact/hooks'
import {attempt,post,patch} from './api.js'
import {changed,hooks,set,state,toast,useStore} from './store.js'
import {extras} from './messages.jsx'
import {P,can} from './model.js'
import {Field,Form,Icon,IconButton,Modal} from './ui.jsx'
import {add} from './files.jsx'
import {full} from './format.jsx'
const close=()=>set({modal:null})
// --- Polls
hooks.event.poll=d=>patch(d,m=>m.poll?{...m,poll:{...m.poll,counts:d.counts}}:m)
hooks.event.vote=d=>patch(d,m=>m.poll?{...m,poll:{...m.poll,mine:d.mine}}:m)
extras.body.push(({m})=>{
 const s=useStore(),p=m.poll,[,tick]=useState(0)
 // Close on time even when nothing else changes on screen.
 useEffect(()=>{const left=p&&p.closes-Date.now();if(left>0&&left<86400000){const t=setTimeout(()=>tick(n=>n+1),left+50);return ()=>clearTimeout(t)}},[p?.closes])
 if(!p)return null
 const total=p.counts.reduce((a,b)=>a+b,0),open=p.closes>Date.now(),may=open&&can(s.channels.get(m.channel),P.SEND)
 const pick=i=>attempt('PUT',`/messages/${m.id}/vote`,{options:p.mine.includes(i)?p.mine.filter(x=>x!==i):p.multi?[...p.mine,i]:[i]})
 return <div class="poll" role="group" aria-label="Poll">{p.options.map((o,i)=>{const share=total?Math.round(p.counts[i]*100/total):0;return <button type="button" key={i} disabled={!may} aria-pressed={p.mine.includes(i)} onClick={()=>pick(i)}><i style={{width:share+'%'}}/><span>{o}</span><small>{p.counts[i]} · {share}%</small></button>})}
  <small>{total} {total===1?'vote':'votes'}{p.multi&&' · choose as many as you like'} · {open?'ends':'ended'} {full(p.closes)}</small></div>
})
function NewPoll({channel}){
 return <Modal title="Create a poll"><Form label="Post poll" submit={async f=>{
  const options=f.options.split('\n').map(o=>o.trim()).filter(Boolean)
  if(options.length<2||options.length>10)throw Error('Write 2 to 10 options, one on each line')
  if(new Set(options.map(o=>o.toLowerCase())).size<options.length)throw Error('Every option must be different')
  if(options.some(o=>o.length>100))throw Error('Options can have at most 100 characters')
  close();post(channel.id,f.question.trim(),{poll:{options,multi:f.multi==='on',hours:+f.hours}})
 }}><Field label="Question" name="question" required maxlength="300"/><Field label="Options, one on each line" name="options" area required/><label class="field"><span>Ends after</span><select name="hours">{[[1,'1 hour'],[24,'1 day'],[72,'3 days'],[168,'1 week'],[720,'30 days']].map(([v,n])=><option key={v} value={v} selected={v===24}>{n}</option>)}</select></label><label class="check"><input type="checkbox" name="multi"/> Allow more than one choice</label></Form></Modal>
}
// --- Voice messages
let rec=null
const LIMIT=300
async function record(channel){
 if(rec)return
 const mine=rec={channel,seconds:0}
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1}})
  if(rec!==mine)return stream.getTracks().forEach(t=>t.stop())
  const type=['audio/webm;codecs=opus','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t)),r=new MediaRecorder(stream,{mimeType:type,audioBitsPerSecond:32000}),parts=[]
  r.ondataavailable=e=>parts.push(e.data)
  r.onstop=()=>{
   stream.getTracks().forEach(t=>t.stop());clearInterval(mine.timer);if(rec===mine)rec=null
   if(!mine.drop&&state.channels.has(channel))add(channel,[new File(parts,`Voice message ${Math.max(1,mine.seconds)} s.${r.mimeType.includes('mp4')?'m4a':'webm'}`,{type:r.mimeType.split(';')[0]})])
   changed()
  }
  const from=Date.now();mine.r=r;mine.timer=setInterval(()=>{mine.seconds=Math.round((Date.now()-from)/1000);if(mine.seconds>=LIMIT)r.stop();changed()},500);r.start()
 }catch{rec=null;toast('Microphone unavailable or blocked')}
 changed()
}
const finish=drop=>{if(!rec)return;rec.drop=drop;if(rec.r)rec.r.stop();else rec=null;changed()}
hooks.sync.push(d=>{if(!d)finish(true)})
function More({channel}){
 return <Modal title="Add to your message"><div class="stack"><button type="button" onClick={()=>{close();set({modal:()=><NewPoll channel={channel}/>})}}><Icon name="poll"/> Create a poll</button>{can(channel,P.ATTACH)&&!!globalThis.MediaRecorder&&!!navigator.mediaDevices&&<button type="button" onClick={()=>{close();record(channel.id)}}><Icon name="mic"/> Record a voice message</button>}</div></Modal>
}
extras.composer.push({
 Button:({channel})=><IconButton icon="more" label="Poll or voice message" onClick={()=>set({modal:()=><More channel={channel}/>})}/>,
 Tray({channel}){useStore();return rec?.channel===channel.id?<div class="recording" role="status"><i class="live-tag">Recording</i><span>{Math.floor(rec.seconds/60)}:{String(rec.seconds%60).padStart(2,'0')}</span><button type="button" onClick={()=>finish(true)}>Cancel</button><button type="button" class="primary" onClick={()=>finish(false)}>Done</button></div>:null},
 collect(channel){if(rec?.channel===channel.id){toast('Finish the recording first');return false}}
})
