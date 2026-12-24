import {useEffect,useLayoutEffect,useRef,useState} from 'preact/hooks'
import {memo} from 'preact/compat'
import {state,set,toast,useStore,pref} from './store.js'
import {attempt,call,discard,edit,load,markRead,newer,older,open,post,typing} from './api.js'
import {Rich,day,full,time,when} from './format.jsx'
import {Avatar,EmojiPicker,Icon,IconButton,confirmModal,nameOf} from './ui.jsx'
import {emoji,quick} from './emoji.js'
import {P,can,roleColor,channelTitle,emojisHere,serverChannels} from './model.js'
import {slots} from './slots.js'
import {obstacle} from './secret.js'
export const extras={composer:[],body:[]}
const react=(m,e,mine)=>attempt(mine?'DELETE':'PUT',`/messages/${m.id}/reactions/${encodeURIComponent(e)}`)
export const removeMessage=m=>confirmModal('Delete message?','This cannot be undone.','Delete',()=>call('DELETE','/messages/'+m.id))
function EditBox({m}){
 const ref=useRef();useEffect(()=>{const t=ref.current;t.focus();t.setSelectionRange(t.value.length,t.value.length)},[])
 const save=async()=>{const text=ref.current.value.trim();if(!text)return removeMessage(m);if(text===m.content||await edit(m,text))set({editing:0})}
 return <div class="editor"><textarea ref={ref} defaultValue={m.content} maxlength="4000" aria-label="Edit message" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();set({editing:0})}else if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();save()}}}/>
  <small><button type="button" class="text" onClick={save}>Save</button> · <button type="button" class="text" onClick={()=>set({editing:0})}>Cancel</button></small></div>
}
// Less common actions, with their names written out. It opens upwards when there is no room below.
function More({close,up,children}){
 const ref=useRef()
 useEffect(()=>{
  const from=document.activeElement,items=()=>[...ref.current.querySelectorAll('button')]
  const key=e=>{const all=items(),i=all.indexOf(document.activeElement);if(e.key==='Escape'){e.stopPropagation();close();from?.focus?.()}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();all[(i+(e.key==='ArrowDown'?1:all.length-1))%all.length]?.focus()}}
  items()[0]?.focus({preventScroll:true});const t=setTimeout(()=>document.addEventListener('click',close));document.addEventListener('keydown',key,true)
  return ()=>{clearTimeout(t);document.removeEventListener('click',close);document.removeEventListener('keydown',key,true)}
 },[])
 return <div ref={ref} class={'more-menu'+(up?' up':'')} role="group" aria-label="More actions">{children}</div>
}
const Message=memo(function Message({m,joined,editing,author,color,manage,write,mine,highlight,jump,sid,hidden,inThread}){
 const [picking,setPicking]=useState(false),[shown,setShown]=useState(false),[more,setMore]=useState('')
 if(hidden&&!shown)return <li id={'m'+m.id} class="message"><span/><button type="button" class="text" onClick={()=>setShown(true)}>Blocked message. Show it</button></li>
 return <li id={'m'+m.id} class={`message${joined?' joined':''}${highlight?' hit':''}${picking||more?' active':''}`}>
  {m.reply&&<button type="button" class="quote" onClick={()=>jump(m.reply.id)}><Icon name="reply"/><b>{m.reply.author?nameOf(m.reply.author):''}</b><span>{m.reply.author?m.reply.content||'Attachment':'Original message was deleted'}</span></button>}
  {joined?<time class="stamp" title={full(m.time)}>{time(m.time)}</time>:<button type="button" class="face" aria-label={`Profile of ${author}`} onClick={()=>slots.profile?.(m.author,sid)}><Avatar id={m.author}/></button>}
  <div class="content">
   {!joined&&<div class="head"><b style={color?{color}:undefined}>{author}</b>{!!state.users.get(m.author)?.bot&&<i class="bot">Bot</i>}<time title={full(m.time)}>{when(m.time)}</time>{m.pinned&&<Icon name="pin"/>}</div>}
   {m.forward&&<small class="forwarded"><Icon name="forward"/> Forwarded{m.forward!==true&&' from '+m.forward}</small>}
   {editing?<EditBox m={m}/>:m.content&&<Rich text={m.content}/>}
   {m.edited&&!editing&&<small class="edited" title={full(m.edited)}>edited</small>}
   {extras.body.map((Part,i)=><Part key={i} m={m}/>)}
   {!!m.reactions.length&&<div class="reactions">{m.reactions.map(r=><button type="button" key={r.emoji} class={r.mine?'mine':''} aria-pressed={r.mine} aria-label={`${r.emoji} ${r.count}`} disabled={!write} onClick={()=>react(m,r.emoji,r.mine)}>{r.emoji} <span>{r.count}</span></button>)}</div>}
  </div>
  <div class="actions" role="group" aria-label="Message actions">
   {write&&quick.slice(0,3).map(e=><button type="button" class="icon-button quick" key={e} aria-label={'React '+e} onClick={()=>react(m,e,m.reactions.find(r=>r.emoji===e)?.mine)}>{e}</button>)}
   {write&&<IconButton icon="smile" label="Add reaction" onClick={()=>setPicking(!picking)}/>}
   {write&&<IconButton icon="reply" label="Reply" onClick={()=>{set({reply:m});document.querySelector('.composer textarea')?.focus()}}/>}
   {mine&&write&&!m.poll&&!m.forward&&!m.lock&&!m.bad&&<IconButton icon="edit" label="Edit" onClick={()=>set({editing:m.id})}/>}
   <IconButton icon="more" label="More" aria-expanded={!!more} onClick={e=>{const low=e.currentTarget.getBoundingClientRect().bottom,end=e.currentTarget.closest('.scroll')?.getBoundingClientRect().bottom??innerHeight;setMore(more?'':low+300>end?'up':'down')}}/>
   {more&&<More up={more==='up'} close={()=>setMore('')}>
   {write&&sid&&!inThread&&!m.thread&&<IconButton icon="thread" label="Start thread" onClick={()=>slots.startThread(m)}/>}
   {slots.messageAction.map((X,i)=><X key={i} m={m}/>)}
   {manage&&<IconButton icon="pin" label={m.pinned?'Unpin':'Pin'} onClick={()=>attempt('PUT',`/messages/${m.id}/pin`,{pinned:!m.pinned})}/>}
   {(mine||manage==='all')&&<IconButton icon="trash" label="Delete" class="red" onClick={()=>removeMessage(m)}/>}
   </More>}
  </div>
  {picking&&<EmojiPicker close={()=>setPicking(false)} pick={e=>{setPicking(false);react(m,e,false)}}/>}
 </li>
})
export function jumpTo(channel,id){
 const show=()=>{const el=document.getElementById('m'+id);if(!el)return false;el.scrollIntoView({block:'center'});el.classList.add('flash');setTimeout(()=>el.classList.remove('flash'),1600);return true}
 if(!show())load(channel,id)
}
export function goTo(channel,id){
 const c=state.channels.get(channel);set({modal:null})
 if(!c||c.kind==='category')return toast('That link leads somewhere you cannot see')
 if(state.channel!==channel)open(channel)
 if(id)setTimeout(()=>jumpTo(channel,id),50)
}
// Links inside messages change only the part after #, so the page stays loaded.
addEventListener('hashchange',()=>{const m=/^#\/c\/(\d+)(?:\/(\d+))?$/.exec(location.hash);if(m&&state.phase==='app'){goTo(+m[1],+m[2]);if(state.channel)history.replaceState(null,'','/#/c/'+state.channel)}})
export function Messages({channel}){
 const s=useStore(),ref=useRef(),stick=useRef(true),height=useRef(0),firstId=useRef(0),aimed=useRef(0),[away,setAway]=useState(false)
 const box=s.messages.get(channel.id),list=box?.list??[]
 useLayoutEffect(()=>{stick.current=true;firstId.current=0;aimed.current=0;setAway(false)},[channel.id])
 useLayoutEffect(()=>{
  const el=ref.current;if(!el||!list.length)return
  if(box.around&&aimed.current!==box.around&&!box.loading){aimed.current=box.around;stick.current=false;jumpTo(channel.id,box.around)}
  else if(firstId.current&&list[0].id<firstId.current)el.scrollTop+=el.scrollHeight-height.current
  else if(stick.current)el.scrollTop=el.scrollHeight
  height.current=el.scrollHeight;firstId.current=list[0].id
 })
 useEffect(()=>{
  // Media and window size changes must not lose the bottom of the conversation.
  const el=ref.current,watch=new ResizeObserver(()=>{if(stick.current)el.scrollTop=el.scrollHeight;height.current=el.scrollHeight})
  watch.observe(el);watch.observe(el.firstElementChild)
  return ()=>watch.disconnect()
 },[channel.id])
 useEffect(()=>{
  const see=()=>{if(document.hasFocus()&&stick.current&&box?.live&&!box.loading)markRead(channel.id)}
  see();addEventListener('focus',see);return ()=>removeEventListener('focus',see)
 })
 const scroll=()=>{
  const el=ref.current,gap=el.scrollHeight-el.scrollTop-el.clientHeight
  stick.current=gap<60&&!!box?.live;setAway(gap>600||!box?.live)
  if(stick.current)markRead(channel.id)
  if(el.scrollTop<300)older(channel.id)
  if(gap<300)newer(channel.id)
 }
 const write=can(channel,P.SEND),manage=can(channel,P.MANAGE_MESSAGES)?'all':channel.server?false:'pin'
 const rows=[];let prev,split=false
 for(const m of list){
  const fresh=!prev||new Date(prev.time).toDateString()!==new Date(m.time).toDateString()
  if(fresh)rows.push(<li class="day" key={'d'+m.id}><span>{day(m.time)}</span></li>)
  const unread=!split&&box.divider&&m.id>box.divider&&m.author!==s.me
  if(unread){split=true;if(prev)rows.push(<li class="day new" key="new"><span>New</span></li>)}
  rows.push(<Message key={m.id} m={m} joined={!fresh&&!unread&&!m.reply&&prev.author===m.author&&m.time-prev.time<300000} editing={s.editing===m.id} author={nameOf(m.author)} color={roleColor(channel.server,m.author)} manage={manage} write={write} mine={m.author===s.me} sid={channel.server} inThread={!!channel.thread} hidden={s.relations?.get(m.author)==='block'}
   highlight={m.author!==s.me&&new RegExp(`(^|[^\\w.@])@(${s.users.get(s.me)?.username.replace(/[.]/g,'\\.')}|everyone|here)(?![\\w])`,'i').test(m.content)} jump={id=>jumpTo(channel.id,id)}/>)
  prev=m
 }
 return <div class="scroll" ref={ref} onScroll={scroll} tabindex="0" role="log" aria-label="Messages"><ol>
  {box&&!box.more&&!box.loading&&<li class="intro"><h2>{channel.server?'#'+channel.name:channelTitle(channel)}</h2><p class="dim">This is the start of the conversation.</p></li>}
  {box?.loading&&!list.length&&<li class="dim center">Loading messages…</li>}
  {box?.error&&<li class="center"><p>{box.error}</p><button type="button" onClick={()=>load(channel.id)}>Try again</button></li>}
  {rows}
  {box?.live&&box.pending.map(p=><li key={p.nonce} class={'message pending'+(p.error?' failed':'')}><Avatar id={p.author}/><div class="content"><div class="head"><b>{nameOf(p.author)}</b><time>{p.error??'Sending…'}</time></div><Rich text={p.content}/>{p.error&&<small><button type="button" class="text" onClick={()=>post(channel.id,'',{},p)}>Try again</button> · <button type="button" class="text" onClick={()=>discard(channel.id,p)}>Discard</button></small>}</div></li>)}
 </ol>{away&&<button type="button" class="jump" onClick={()=>{stick.current=true;if(box.live){ref.current.scrollTop=ref.current.scrollHeight;setAway(false)}else{aimed.current=0;firstId.current=0;setAway(false);load(channel.id)}}}>Jump to latest <Icon name="down"/></button>}</div>
}
const drafts=new Map()
export function Composer({channel}){
 const s=useStore(),ref=useRef(),[text,setText]=useState(''),[pick,setPick]=useState(false),[menu,setMenu]=useState(null)
 useEffect(()=>{setText(drafts.get(channel.id)??'');setMenu(null);if(matchMedia('(hover:hover)').matches)ref.current?.focus()},[channel.id])
 useLayoutEffect(()=>{const t=ref.current;if(t){t.style.height='auto';t.style.height=Math.min(t.scrollHeight,240)+'px'}},[text])
 const out=channel.server&&s.servers.find(x=>x.id===channel.server)?.timeout
 if(out>Date.now())return <p class="readonly">You are timed out until {when(out)}. You can still read.</p>
 if(!can(channel,P.SEND))return <p class="readonly">You can read this {channel.server?'channel':'conversation'} but not send messages.</p>
 if(obstacle(channel))return <slots.stop c={channel}/>
 const change=v=>{setText(v);drafts.set(channel.id,v)}
 const suggest=()=>{
  const t=ref.current,before=t.value.slice(0,t.selectionStart),m=/(?:^|\s)([@:#])([\w.-]*)$/.exec(before)
  if(!m||m[1]===':'&&m[2].length<2)return setMenu(null)
  const q=m[2].toLowerCase(),start=t.selectionStart-m[2].length-1
  const people=channel.server?s.servers.find(x=>x.id===channel.server).members.map(x=>x.id):channel.recipients
  const items=m[1]==='#'?serverChannels(channel.server).filter(c=>c.server&&c.kind==='text'&&c.name.toLowerCase().includes(q)).map(c=>({key:c.id,label:'#'+c.name,value:'#'+c.name+' '})):m[1]==='@'?[...people.map(id=>s.users.get(id)).filter(u=>u&&(u.username.includes(q)||u.display.toLowerCase().includes(q)||nameOf(u.id).toLowerCase().includes(q))).map(u=>({key:u.id,label:nameOf(u.id),hint:'@'+u.username,id:u.id,value:'@'+u.username+' '})),...(can(channel,P.MENTION_ALL)&&channel.server&&'everyone'.startsWith(q)?[{key:'e',label:'everyone',hint:'Notify everyone here',value:'@everyone '}]:[])]
   :[...emojisHere().filter(e=>e.name.includes(q)).map(e=>({key:e.name,file:e.file,label:`:${e.name}:`,value:`:${e.name}: `})),...emoji.filter(e=>e.name.includes(q)).map(e=>({key:e.char,label:e.char+' '+e.name,value:e.char+' '}))]
  setMenu(items.length?{items:items.slice(0,8),start,at:0}:null)
 }
 const choose=item=>{const t=ref.current,end=t.selectionStart,v=t.value.slice(0,menu.start)+item.value+t.value.slice(end);change(v);setMenu(null);requestAnimationFrame(()=>{t.focus();t.setSelectionRange(menu.start+item.value.length,menu.start+item.value.length)})}
 const submit=async()=>{
  const extra=s.reply?{reply:s.reply.id}:{}
  for(const x of extras.composer)if(await x.collect?.(channel,extra)===false)return
  const v=text.trim();if(!v&&!extra.files)return
  change('');set({reply:null});post(channel.id,v,extra)
 }
 const key=e=>{
  if(e.isComposing)return
  if(menu){
   const n=menu.items.length
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();return setMenu({...menu,at:(menu.at+(e.key==='ArrowDown'?1:n-1))%n})}
   if(e.key==='Enter'||e.key==='Tab'){e.preventDefault();return choose(menu.items[menu.at])}
   if(e.key==='Escape'){e.preventDefault();return setMenu(null)}
  }
  if(e.key==='Enter'&&!e.shiftKey&&matchMedia('(hover:hover)').matches){e.preventDefault();submit()}
  else if(e.key==='Escape'&&s.reply)set({reply:null})
  else if(e.key==='ArrowUp'&&!text){const mine=s.messages.get(channel.id)?.list.findLast(m=>m.author===s.me&&!m.poll&&!m.forward&&!m.lock&&!m.bad);if(mine){e.preventDefault();set({editing:mine.id})}}
 }
 const slow=(channel.thread?s.channels.get(channel.parent):channel)?.slow>0&&!can(channel,P.MANAGE_MESSAGES)&&!can(channel,P.MANAGE_CHANNELS)
 return <div class="composer">
  {s.reply&&<div class="replying"><span>Replying to <b>{nameOf(s.reply.author)}</b></span><IconButton icon="close" label="Cancel reply" onClick={()=>set({reply:null})}/></div>}
  {extras.composer.map((x,i)=>x.Tray&&<x.Tray key={i} channel={channel}/>)}
  {slow&&<small class="slow">Slow mode is on</small>}
  {menu&&<ul class="suggest" role="listbox">{menu.items.map((x,i)=><li key={x.key} role="option" aria-selected={i===menu.at} onMouseDown={e=>{e.preventDefault();choose(x)}}>{x.id&&<Avatar id={x.id} size="small"/>}{x.file&&<img class="emoji" src={'/api/files/'+x.file} alt=""/>}<b>{x.label}</b><small>{x.hint}</small></li>)}</ul>}
  <div class="bar">
   {extras.composer.map((x,i)=>x.Button&&<x.Button key={i} channel={channel}/>)}
   <textarea ref={ref} rows="1" value={text} maxlength="4000" placeholder={`Message ${channel.server?'#'+channel.name:channelTitle(channel)}`} aria-label="Message" onInput={e=>{change(e.currentTarget.value);suggest();if(e.currentTarget.value.trim())typing(channel.id)}} onKeyDown={key} onBlur={()=>setMenu(null)}/>
   <IconButton icon="smile" label="Emoji" onClick={()=>setPick(!pick)}/><IconButton icon="send" label="Send" class="send" onClick={submit}/>
  </div>
  {pick&&<EmojiPicker custom={emojisHere()} close={()=>setPick(false)} pick={e=>{change(text+e);ref.current.focus()}}/>}
 </div>
}
export function Typing({channel}){
 const s=useStore(),who=[...(s.typing.get(channel.id)?.keys()??[])].map(id=>nameOf(id))
 return <p class="typing" aria-live="polite">{who.length?who.length>3?'Several people are typing…':who.join(', ')+(who.length>1?' are typing…':' is typing…'):''}</p>
}
