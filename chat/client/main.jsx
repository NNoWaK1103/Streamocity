import {render} from 'preact'
import {useEffect,useState} from 'preact/hooks'
import {arrive,attempt,boot,call,open,openServer} from './api.js'
import {state,set,useStore,pref,toast} from './store.js'
import {Auth,Leaving,takeInvite} from './auth.jsx'
import {Avatar,Icon,IconButton,Toast,initials,nameOf} from './ui.jsx'
import {Composer,Messages,Typing} from './messages.jsx'
import {AddChannel,AddServer,ChannelSettings,Invite,Pins,ServerSettings,UserSettings,applyTheme} from './dialogs.jsx'
import {slots} from './slots.js'
import './social.jsx'
import './files.jsx'
import './search.jsx'
import './keep.jsx'
import './polls.jsx'
import './notify.jsx'
import './events.jsx'
import './account.jsx'
import './webhooks.jsx'
import './sounds.jsx'
import './private.jsx'
import {StatusMenu} from './extras.jsx'
import {Ringing} from './voice.jsx'
import {P,can,channelTitle,roleColor,server,serverChannels,unread} from './model.js'
const modal=(View,props)=>set({modal:()=><View {...props}/>})
export const showModal=modal
function Rail(){
 const s=useStore(),dms=[...s.channels.values()].filter(c=>!c.server),pings=dms.filter(unread).length
 return <nav class="rail" aria-label="Servers">
  <button type="button" class={'home'+(!s.server?' on':'')} title="Direct messages" aria-label="Direct messages" aria-current={!s.server||undefined} onClick={()=>openServer(0)}><Icon name="chat"/>{!!pings&&<i class="badge">{pings}</i>}</button><hr/>
  {s.servers.map(x=>{const list=serverChannels(x.id),n=list.reduce((a,c)=>a+c.mentions,0)+[...s.channels.values()].reduce((a,c)=>a+(c.thread&&c.server===x.id?c.mentions:0),0);return <button type="button" key={x.id} class={(s.server===x.id?'on':'')+(list.some(unread)?' unread':'')} title={x.name} aria-label={x.name} aria-current={s.server===x.id||undefined} onClick={()=>openServer(x.id)}>{x.icon?<img src={'/api/files/'+x.icon} alt=""/>:initials(x.name)}{!!n&&<i class="badge">{n}</i>}</button>})}
  <button type="button" class="add" title="Add a server" aria-label="Add a server" onClick={()=>modal(AddServer)}><Icon name="plus"/></button>
  {slots.rail.map((X,i)=><X key={i}/>)}
 </nav>
}
function ChannelRow({c}){
 const s=useStore(),voice=c.kind==='voice'
 return <li><div class={'row'+(s.channel===c.id?' on':'')+(unread(c)?' unread':'')}>
  <button type="button" onClick={()=>voice&&slots.openVoice?slots.openVoice(c):open(c.id)}><Icon name={voice?'voice':'hash'}/><span>{c.name}</span>{!!c.mentions&&<i class="badge">{c.mentions}</i>}</button>
  {can(server(c.server),P.INVITE)&&<IconButton icon="link" label={`Invite to ${c.name}`} onClick={()=>modal(Invite,{sid:c.server,c})}/>}
  {can(c,P.MANAGE_CHANNELS)&&<IconButton icon="gear" label={`Settings for ${c.name}`} onClick={()=>modal(ChannelSettings,{c})}/>}
 </div>{slots.channelExtra.map((X,i)=><X key={i} c={c}/>)}</li>
}
function Channels(){
 const s=useStore(),x=server(s.server),[shut,setShut]=useState(pref.get('shut',[]))
 if(!x)return <aside class="side"><header><b>Direct messages</b></header><div class="lists">{slots.homeList?<slots.homeList/>:<p class="dim pad">Direct messages are coming next.</p>}</div><Me/></aside>
 const list=serverChannels(x.id),top=list.filter(c=>c.kind!=='category'&&!list.some(p=>p.id===c.parent)),toggle=id=>{const n=shut.includes(id)?shut.filter(i=>i!==id):[...shut,id];setShut(n);pref.set('shut',n)}
 return <aside class="side"><header><b title={x.name}>{x.name}</b><span>{can(x,P.INVITE)&&<IconButton icon="link" label="Invite people" onClick={()=>modal(Invite,{sid:x.id})}/>}<IconButton icon="gear" label="Server settings" onClick={()=>modal(ServerSettings,{sid:x.id})}/></span></header>
  <div class="lists">{slots.serverTop.map((X,i)=><X key={i} x={x}/>)}{[...s.channels.values()].some(c=>c.server===x.id&&unread(c))&&<button type="button" class="text pad" onClick={()=>attempt('POST',`/servers/${x.id}/read`,{})}>Mark all as read</button>}<ul>{top.map(c=><ChannelRow key={c.id} c={c}/>)}</ul>
   {list.filter(c=>c.kind==='category').map(cat=>{const kids=list.filter(c=>c.parent===cat.id),closed=shut.includes(cat.id);return <section key={cat.id}><div class="cat"><button type="button" aria-expanded={!closed} onClick={()=>toggle(cat.id)}><span class={closed?'turn':''}><Icon name="down"/></span>{cat.name}</button>{can(cat,P.MANAGE_CHANNELS)&&<><IconButton icon="gear" label={`Settings for ${cat.name}`} onClick={()=>modal(ChannelSettings,{c:cat})}/><IconButton icon="plus" label={`Add a channel to ${cat.name}`} onClick={()=>modal(AddChannel,{sid:x.id,parent:cat.id,kind:kids.length&&kids.every(k=>k.kind==='voice')?'voice':'text'})}/></>}</div><ul>{kids.filter(c=>!closed||c.id===s.channel||c.mentions).map(c=><ChannelRow key={c.id} c={c}/>)}</ul></section>})}
   {can(x,P.MANAGE_CHANNELS)&&<button type="button" class="text pad" onClick={()=>modal(AddChannel,{sid:x.id,kind:'category'})}>Add category</button>}
  </div><Me/></aside>
}
function Me(){const s=useStore(),u=s.users.get(s.me);return <footer class="me">{slots.panel.map((X,i)=><X key={i}/>)}<div><Avatar id={s.me} status/><span><b>{u.display}</b><small>{u.note||'@'+u.username}</small></span><IconButton icon="smile" label="Set status" onClick={()=>modal(StatusMenu)}/><IconButton icon="gear" label="Settings" onClick={()=>modal(UserSettings)}/></div></footer>}
function Members({c}){
 const s=useStore(),x=server(c.server),ids=x?x.members.map(m=>m.id):c.recipients
 const sorted=ids.toSorted((a,b)=>nameOf(a).localeCompare(nameOf(b))),on=sorted.filter(i=>s.online.has(i)),off=sorted.filter(i=>!s.online.has(i))
 const Row=({id})=><li><button type="button" class={s.online.has(id)?'':'away'} onClick={()=>slots.profile&&slots.profile(id,x?.id)}><Avatar id={id} status/><span style={{color:roleColor(x?.id,id)}}>{nameOf(id)}{s.users.get(id)?.note&&<small class="note">{s.users.get(id).note}</small>}</span>{x?.owner===id&&<small>Owner</small>}</button></li>
 return <aside class="members" aria-label="Members">{!!on.length&&<><h3>Online · {on.length}</h3><ul>{on.map(id=><Row key={id} id={id}/>)}</ul></>}{!!off.length&&<><h3>Offline · {off.length}</h3><ul>{off.map(id=><Row key={id} id={id}/>)}</ul></>}</aside>
}
function Main(){
 const s=useStore(),c=s.channels.get(s.channel),[members,setMembers]=useState(pref.get('members',true)),narrow=()=>matchMedia('(max-width:1000px)').matches
 const menu=<IconButton icon="menu" label="Channels" class="narrow" onClick={()=>set({drawer:'left'})}/>
 if(!c)return <main class="chat"><header class="top">{menu}</header>{!s.server&&slots.home?<slots.home/>:<div class="empty"><h1>{s.servers.length?'Pick a channel':'Start your first server'}</h1><p class="dim">{s.servers.length?'Choose one from the list to start talking.':'Create a place for your friends, or join one with an invite.'}</p>{!s.servers.length&&<button type="button" class="primary" onClick={()=>modal(AddServer)}>Add a server</button>}</div>}</main>
 return <main class="chat"><header class="top">{menu}{c.thread?<IconButton icon="reply" label={`Back to #${s.channels.get(c.parent)?.name}`} onClick={()=>open(c.parent)}/>:<Icon name={c.server?c.kind==='voice'?'voice':'hash':'chat'}/>}<h1>{channelTitle(c)}</h1>{c.topic&&<p title={c.topic}>{c.topic}</p>}<span class="tools">{slots.header.map((X,i)=><X key={i} c={c}/>)}<IconButton icon="pin" label="Pinned messages" onClick={()=>modal(Pins,{channel:c})}/><IconButton icon="users" label="Members" aria-pressed={members} onClick={()=>{if(narrow())set({drawer:'right'});else{setMembers(!members);pref.set('members',!members)}}}/></span></header>
  {slots.stage&&<slots.stage c={c}/>}
  <div class="columns"><div class="talk"><Messages key={s.clock} channel={c}/><Composer channel={c}/><Typing channel={c}/></div>{(members||s.drawer==='right')&&<Members c={c}/>}</div></main>
}
function App(){
 const s=useStore()
 useEffect(()=>{
  const n=[...s.channels.values()].reduce((a,c)=>a+(c.server?c.mentions:+unread(c)),0),c=s.channels.get(s.channel)
  document.title=(n?`(${n}) `:'')+(c?channelTitle(c)+' · ':'')+'OpenStream Chat'
 })
 useEffect(()=>{const code=s.phase==='app'&&takeInvite();if(code){call('POST','/invites/'+code,{}).then(arrive,e=>toast(e.message))}},[s.phase])
 if(s.phase==='leaving')return <><Leaving/><Toast/></>
 if(s.phase==='loading')return <main class="auth"><p class="dim">Connecting…</p></main>
 return <>{s.phase==='auth'?s.setup?<Auth/>:<main class="auth"><p class="dim">Loading…</p></main>:<div class={'app '+s.drawer}>{!s.connected&&<p class="offline" role="status">Connection lost. Reconnecting…</p>}<Rail/><Channels/><Main/>{s.drawer&&<button type="button" class="shade" aria-label="Close panel" onClick={()=>set({drawer:''})}/>}</div>}{s.phase==='app'&&<Ringing/>}{s.modal&&<s.modal/>}<Toast/></>
}
applyTheme()
render(<App/>,document.getElementById('app'))
boot()
