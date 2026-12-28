import {useState} from 'preact/hooks'
import {pref,state} from './store.js'
import {channelTitle,emojisHere,nameOf,serverChannels} from './model.js'
// Builds elements directly. Message text never becomes HTML.
const rules=[
 [/^`([^`\n]+)`/,m=><code>{m[1]}</code>],
 [/^\*\*([^]+?)\*\*(?!\*)/,m=><strong>{inline(m[1])}</strong>],
 [/^__([^]+?)__/,m=><u>{inline(m[1])}</u>],
 [/^~~([^]+?)~~/,m=><s>{inline(m[1])}</s>],
 [/^\|\|([^]+?)\|\|/,m=><Spoiler>{inline(m[1])}</Spoiler>],
 [/^\*([^*\s](?:[^*]*[^*\s])?)\*/,m=><em>{inline(m[1])}</em>],
 [/^https?:\/\/[^\s<>]+/,m=>{
  const own=m[0].startsWith(location.origin+'/#/c/')&&/^(\d+)(?:\/(\d+))?(?![\w/])/.exec(m[0].slice(location.origin.length+5))
  if(own){const c=state.channels.get(+own[1]);return {node:<a class="mention" href={'/#/c/'+own[0]}>{c?(c.server?'#':'')+channelTitle(c):'A private channel'}{own[2]?' › message':''}</a>,size:location.origin.length+5+own[0].length}}
  let url=m[0].replace(/[.,!?;:'"]+$/,'');if(url.endsWith(')')&&!url.includes('('))url=url.slice(0,-1)
  return {node:<a href={url} target="_blank" rel="noopener noreferrer nofollow">{url}</a>,size:url.length}
 }],
 [/^:([a-z0-9_]{2,32}):/i,m=>{const e=emojisHere().find(e=>e.name===m[1].toLowerCase());return e&&<img class="emoji" src={'/api/files/'+e.file} alt={`:${e.name}:`} title={`:${e.name}:`}/>}],
 [/^#([^\s#@:`*~|,;!?()]{1,64})/u,(m,prev)=>{
  if(/[\w#/&]$/.test(prev))return
  const name=m[1].replace(/[.]+$/,''),c=state.server&&serverChannels(state.server).find(c=>c.kind==='text'&&c.name.toLowerCase()===name.toLowerCase())
  return c&&{node:<a class="mention" href={'/#/c/'+c.id}>#{c.name}</a>,size:name.length+1}
 }],
 [/^@([a-z0-9_.]{2,32})/i,(m,prev)=>{
  if(/[\w.@]$/.test(prev))return
  const name=m[1].replace(/[.]+$/,'').toLowerCase()
  if(['everyone','here'].includes(name))return {node:<span class="mention me">@{name}</span>,size:name.length+1}
  const u=[...state.users.values()].find(u=>u.username===name)
  return u&&{node:<span class={'mention'+(u.id===state.me?' me':'')} title={'@'+u.username}>@{nameOf(u.id)}</span>,size:name.length+1}
 }]
]
function Spoiler({children}){
 const [open,setOpen]=useState(false)
 return open?<span class="spoiler open">{children}</span>:<button type="button" class="spoiler" aria-label="Reveal spoiler" onClick={()=>setOpen(true)}><span aria-hidden="true">{children}</span></button>
}
export function inline(text){
 const out=[];let plain='',i=0
 while(i<text.length){
  // Skip straight to the next character that could start a rule.
  if(!'`*_~|h@:#'.includes(text[i])){plain+=text[i++];continue}
  const rest=text.slice(i);let hit
  for(const [re,make] of rules){
   const m=re.exec(rest);if(!m)continue
   const r=make(m,plain);if(!r)continue
   hit=r.node?r:{node:r,size:m[0].length};break
  }
  if(hit){if(plain)out.push(plain);plain='';out.push(hit.node);i+=hit.size}else plain+=text[i++]
 }
 if(plain)out.push(plain)
 return out
}
export function Rich({text}){
 const emoji=text.length<60&&/^(?:\p{RGI_Emoji}|\s)+$/v.test(text)&&[...text.matchAll(/\p{RGI_Emoji}/gv)].length<=8
 if(/^(?::[a-z0-9_]{2,32}:\s*){1,8}$/i.test(text)&&[...text.matchAll(/:([a-z0-9_]{2,32}):/gi)].every(m=>emojisHere().some(e=>e.name===m[1].toLowerCase())))return <div class="rich jumbo">{inline(text)}</div>
 if(emoji)return <div class="rich jumbo">{text}</div>
 const parts=text.split(/```(?:[\w+-]*\n)?([^]*?)```/g)
 return <div class="rich">{parts.map((p,i)=>{
  if(i%2)return <pre key={i}><code>{p.replace(/\n$/,'')}</code></pre>
  const lines=p.replace(i?/^\n/:/^$/,'').split('\n'),out=[];let quote=[],body=[]
  const flush=()=>{if(quote.length)out.push(<blockquote>{inline(quote.join('\n'))}</blockquote>);if(body.length&&body.join(''))out.push(<span>{inline(body.join('\n'))}</span>);quote=[];body=[]}
  for(const line of lines){
   if(/^> /.test(line)){if(body.length)flush();quote.push(line.slice(2))}
   else{if(quote.length)flush();body.push(line)}
  }
  flush();return out
 })}</div>
}
export const hours=()=>{const h=pref.get('clock','');return ['h12','h23'].includes(h)?{hourCycle:h}:{}}
const date=new Intl.DateTimeFormat(undefined,{dateStyle:'long'});let clock,both
export function setClock(){clock=new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',...hours()});both=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short',...hours()});state.clock=pref.get('clock','')}
setClock()
export const time=t=>clock.format(t),day=t=>date.format(t),full=t=>both.format(t)
export function when(t){
 const d=new Date(t),now=new Date(),yesterday=new Date(now);yesterday.setDate(now.getDate()-1)
 return d.toDateString()===now.toDateString()?'Today at '+time(t):d.toDateString()===yesterday.toDateString()?'Yesterday at '+time(t):full(t)
}
