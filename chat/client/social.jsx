import {useEffect,useState} from 'preact/hooks'
import {attempt,call,open} from './api.js'
import {state,set,useStore,hooks,toast,changed} from './store.js'
import {Avatar,Field,Form,Icon,IconButton,Modal,confirmModal,nameOf} from './ui.jsx'
import {P,can,channelTitle,server,unread} from './model.js'
import {AddServer,channelTabs,serverTabs,userTabs} from './dialogs.jsx'
import {full} from './format.jsx'
import {slots} from './slots.js'
state.relations=new Map()
hooks.sync.push(d=>{state.relations=new Map(d?.relations.map(r=>[r.id,r.kind]))})
export const isBlocked=id=>state.relations.get(id)==='block'
const close=()=>set({modal:null})
export async function message(id){const r=await attempt('POST','/dms',{users:[id]});if(!r)return;close();for(let i=0;i<40&&!state.channels.has(r.id);i++)await new Promise(f=>setTimeout(f,50));open(r.id)}
slots.homeList=function(){
 const s=useStore(),list=[...s.channels.values()].filter(c=>!c.server).sort((a,b)=>Math.max(b.last,b.id)-Math.max(a.last,a.id)),asks=[...s.relations.values()].filter(k=>k==='in').length
 return <><ul><li><div class={'row'+(!s.channel?' on':'')}><button type="button" onClick={()=>{state.drawer='';state.channel=0;changed()}}><Icon name="users"/><span>Friends</span>{!!asks&&<i class="badge">{asks}</i>}</button></div></li></ul>
  <div class="cat"><button type="button" disabled>Conversations</button><IconButton icon="plus" label="New group" onClick={()=>set({modal:NewGroup})}/></div>
  <ul>{list.map(c=>{const them=c.recipients.find(u=>u!==s.me);return <li key={c.id}><div class={'row dm'+(s.channel===c.id?' on':'')+(unread(c)?' unread':'')}><button type="button" onClick={()=>open(c.id)}>{c.kind==='dm'?<Avatar id={them} status/>:<Icon name="users"/>}<span>{channelTitle(c)}</span>{unread(c)&&<i class="badge">{c.mentions||1}</i>}</button></div></li>})}</ul>
  {!list.length&&<p class="dim pad">Message a friend to start one.</p>}</>
}
slots.home=function(){
 const s=useStore(),of=k=>[...s.relations].filter(r=>r[1]===k).map(r=>r[0]).sort((a,b)=>s.online.has(b)-s.online.has(a)||nameOf(a).localeCompare(nameOf(b)))
 const List=({title,ids,actions})=>!!ids.length&&<section><h2>{title} · {ids.length}</h2><ul>{ids.map(id=><li key={id}><button type="button" class="person" onClick={()=>slots.profile(id)}><Avatar id={id} status/><span><b>{nameOf(id)}</b><small>@{s.users.get(id)?.username}</small></span></button>{actions(id)}</li>)}</ul></section>
 return <div class="friends">{!s.servers.length&&<div class="start"><div><h1>Start your first server</h1><p class="dim">Create a place for your friends, or join one with an invite.</p></div><button type="button" class="primary" onClick={()=>set({modal:AddServer})}>Add a server</button></div>}<h1>Friends</h1><Form label="Send request" submit={async f=>{const r=await call('POST','/friends',f);toast(r.state==='friend'?'You are now friends':'Request sent','good')}}><Field label="Add a friend by username" name="username" required autocomplete="off" autocapitalize="none"/></Form>
  <List title="Requests" ids={of('in')} actions={id=><><button type="button" class="primary" onClick={()=>attempt('PUT','/friends/'+id,{})}>Accept</button><button type="button" onClick={()=>attempt('DELETE','/friends/'+id)}>Decline</button></>}/>
  <List title="Friends" ids={of('friend')} actions={id=><IconButton icon="chat" label={`Message ${nameOf(id)}`} onClick={()=>message(id)}/>}/>
  <List title="Sent" ids={of('out')} actions={id=><button type="button" onClick={()=>attempt('DELETE','/friends/'+id)}>Cancel</button>}/>
  <List title="Blocked" ids={of('block')} actions={id=><button type="button" onClick={()=>attempt('DELETE','/blocks/'+id)}>Unblock</button>}/>
  {!s.relations.size&&<p class="dim">Friends can message you without sharing a server.</p>}</div>
}
function NewGroup(){
 const s=useStore(),[who,setWho]=useState([]),ids=[...s.relations].filter(r=>r[1]==='friend').map(r=>r[0])
 return <Modal title="New group">{!ids.length?<p class="dim">Add some friends first.</p>:<Form label="Create group" submit={async f=>{if(who.length<2)throw Error('Choose at least 2 friends');const {id}=await call('POST','/dms',{users:who,name:f.name||undefined});close();setTimeout(()=>open(id),200)}}><Field label="Name (optional)" name="name" maxlength="60"/><fieldset class="people"><legend>Friends</legend>{ids.map(id=><label class="check" key={id}><input type="checkbox" checked={who.includes(id)} onChange={()=>setWho(who.includes(id)?who.filter(x=>x!==id):[...who,id])}/><Avatar id={id} size="small"/>{nameOf(id)}</label>)}</fieldset></Form>}</Modal>
}
function GroupSettings({c}){return <Modal title="Group settings"><Form label="Save" submit={async f=>{await call('PATCH','/groups/'+c.id,f);close()}}><Field label="Name" name="name" defaultValue={c.name} maxlength="60"/></Form><hr/><Form label="Add" submit={async f=>{await call('PUT',`/groups/${c.id}/${f.user}`,{});toast('Added','good')}}><label class="field"><span>Add a friend</span><select name="user">{[...state.relations].filter(r=>r[1]==='friend'&&!c.recipients.includes(r[0])).map(([id])=><option key={id} value={id}>{nameOf(id)}</option>)}</select></label></Form><hr/><button type="button" class="danger" onClick={()=>confirmModal('Leave this group?','Someone has to add you back.','Leave',()=>call('DELETE','/groups/'+c.id))}>Leave group</button></Modal>}
slots.header.push(({c})=>c.kind==='group'&&<IconButton icon="gear" label="Group settings" onClick={()=>set({modal:()=><GroupSettings c={c}/>})}/>)
const rank=(s,id)=>s.owner===id?Infinity:Math.max(0,...s.roles.filter(r=>s.members.find(m=>m.id===id)?.roles.includes(r.id)).map(r=>r.position))
const BanButton=({id,sid,name})=><button type="button" class="danger" onClick={()=>set({modal:()=><Modal title={`Ban ${name}?`}><Form label="Ban" danger submit={async f=>{await call('PUT',`/servers/${sid}/bans/${id}`,f);close()}}><p>They are removed and cannot rejoin until you unban them.</p><Field label="Reason (optional)" name="reason" maxlength="200"/></Form></Modal>})}>Ban</button>
function Profile({id,sid}){
 const s=useStore(),u=s.users.get(id),x=server(sid),m=x?.members.find(m=>m.id===id),kind=s.relations.get(id),me=id===s.me
 if(!u)return null
 const below=m&&!me&&rank(x,id)<rank(x,s.me),mine=x?rank(x,s.me):0
 return <Modal title={nameOf(id,sid)}><div class="profile"><Avatar id={id} size="large" status/><div><p>{m?.nick&&u.display+' · '}@{u.username}</p>{u.note&&<p><b>{u.note}</b></p>}{u.bio&&<p class="bio">{u.bio}</p>}{m&&<small>Joined {full(m.joined)}</small>}</div></div>
  {!me&&<div class="buttons">{kind!=='block'&&<button type="button" class="primary" onClick={()=>message(id)}>Message</button>}{!kind&&<button type="button" onClick={async()=>{if(await attempt('POST','/friends',{username:u.username}))toast('Request sent','good')}}>Add friend</button>}{kind==='in'&&<button type="button" onClick={()=>attempt('PUT','/friends/'+id,{})}>Accept request</button>}{kind==='friend'&&<button type="button" onClick={()=>attempt('DELETE','/friends/'+id)}>Remove friend</button>}<button type="button" onClick={()=>attempt(kind==='block'?'DELETE':'PUT','/blocks/'+id,kind==='block'?undefined:{})}>{kind==='block'?'Unblock':'Block'}</button></div>}
  {m&&(me||below&&can(x,P.KICK))&&<Form label="Save nickname" submit={async f=>{await call('PUT',`/servers/${sid}/members/${id}/nick`,f);toast('Saved','good')}}><Field label={`Nickname in ${x.name}`} name="nick" defaultValue={m.nick??''} maxlength="32" placeholder={u.display}/></Form>}
  {m&&x.roles.length>1&&<fieldset class="people"><legend>Roles</legend>{x.roles.filter(r=>!r.everyone).map(r=>{const has=m.roles.includes(r.id),edit=can(x,P.MANAGE_ROLES)&&r.position<mine;return (has||edit)&&<label class="check" key={r.id}><input type="checkbox" checked={has} disabled={!edit} onChange={()=>attempt(has?'DELETE':'PUT',`/servers/${sid}/members/${id}/roles/${r.id}`,has?undefined:{})}/><i class="role" style={{background:r.color||'var(--dim)'}}/>{r.name}</label>})}</fieldset>}
  {below&&<div class="buttons">{can(x,P.KICK)&&(x.timeouts?.[id]>Date.now()?<button type="button" onClick={()=>attempt('DELETE',`/servers/${sid}/members/${id}/timeout`)}>End timeout</button>:<button type="button" onClick={()=>set({modal:()=><Timeout id={id} sid={sid}/>})}>Time out</button>)}{can(x,P.KICK)&&<button type="button" onClick={()=>confirmModal(`Remove ${u.display}?`,'They can come back with a new invite.','Remove',()=>call('DELETE',`/servers/${sid}/members/${id}`))}>Remove from server</button>}{can(x,P.BAN)&&<BanButton id={id} sid={sid} name={u.display}/>}</div>}
  {x&&!m&&!me&&!u.bot&&can(x,P.BAN)&&<div class="buttons"><BanButton id={id} sid={sid} name={u.display}/></div>}
 </Modal>
}
slots.profile=(id,sid)=>set({modal:()=><Profile id={id} sid={sid}/>})
// --- Roles and permissions
function Timeout({id,sid}){
 const until=server(sid)?.timeouts?.[id]
 return <Modal title={`Time out ${nameOf(id)}?`}><Form label="Time out" submit={async f=>{await call('PUT',`/servers/${sid}/members/${id}/timeout`,{minutes:+f.minutes});close();toast('Timed out','good')}}><p>They can still read, but cannot write, react or join voice until it ends.</p>{until>Date.now()&&<p class="dim">Already timed out until {full(until)}.</p>}<label class="field"><span>For how long</span><select name="minutes">{[[5,'5 minutes'],[60,'1 hour'],[1440,'1 day'],[10080,'1 week'],[40320,'4 weeks']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label></Form></Modal>
}
const labels=[[P.VIEW,'View channels'],[P.SEND,'Send messages and react'],[P.ATTACH,'Attach files'],[P.MENTION_ALL,'Mention @everyone'],[P.CONNECT,'Join voice'],[P.STREAM,'Share screen and camera'],[P.MANAGE_MESSAGES,'Delete and pin messages'],[P.INVITE,'Create invites'],[P.MANAGE_CHANNELS,'Manage channels'],[P.MANAGE_ROLES,'Manage roles'],[P.KICK,'Remove and time out members'],[P.BAN,'Ban members'],[P.MANAGE_SERVER,'Manage server'],[P.ADMIN,'Administrator, every permission in every channel']]
const inChannel=labels.filter(l=>l[0]&(P.VIEW|P.SEND|P.ATTACH|P.MENTION_ALL|P.CONNECT|P.STREAM|P.MANAGE_MESSAGES))
function Roles({sid}){
 useStore()
 const x=server(sid),[at,setAt]=useState(0),r=x?.roles.find(r=>r.id===at)
 if(!x)return null
 if(!r)return <><Form label="Create role" submit={async f=>{const {id}=await call('POST',`/servers/${sid}/roles`,f);setAt(id)}}><Field label="New role" name="name" required maxlength="40"/></Form><p class="dim">Higher roles can manage the ones below them.</p><ul class="rows">{x.roles.map(r=><li key={r.id}><button type="button" onClick={()=>setAt(r.id)}><i class="role" style={{background:r.color||'var(--dim)'}}/>{r.everyone?'Everyone':r.name}</button>{!r.everyone&&<><button type="button" aria-label={`Move ${r.name} up`} onClick={()=>attempt('POST',`/roles/${r.id}/move`,{up:true})}>↑</button><button type="button" aria-label={`Move ${r.name} down`} onClick={()=>attempt('POST',`/roles/${r.id}/move`,{up:false})}>↓</button></>}</li>)}</ul></>
 const locked=r.position>=rank(x,state.me)
 return <><button type="button" class="text" onClick={()=>setAt(0)}>← All roles</button><Form key={r.id} label="Save" submit={async f=>{const bits=labels.reduce((a,[b])=>a|(f['p'+b]?b:0),0);await call('PATCH','/roles/'+r.id,{...(r.everyone?{}:{name:f.name,color:f.plain?'':f.color}),perms:bits});toast('Saved','good')}}>
  {!r.everyone&&<><Field label="Name" name="name" defaultValue={r.name} required maxlength="40"/><Field label="Color" name="color" type="color" defaultValue={r.color||'#78e7c6'}/><label class="check"><input type="checkbox" name="plain" defaultChecked={!r.color}/> No name color</label></>}
  <fieldset class="people"><legend>Permissions</legend>{labels.map(([b,n])=><label class="check" key={b}>{!can(x,b)&&!!(r.perms&b)&&<input type="hidden" name={'p'+b} value="on"/>}<input type="checkbox" name={'p'+b} defaultChecked={!!(r.perms&b)} disabled={locked||!can(x,b)}/> {n}</label>)}</fieldset></Form>
  {!r.everyone&&!locked&&<><hr/><button type="button" class="danger" onClick={()=>confirmModal(`Delete ${r.name}?`,'Members lose this role.','Delete',()=>call('DELETE','/roles/'+r.id))}>Delete role</button></>}</>
}
function useLoad(path){const [d,setD]=useState(null),load=()=>call('GET',path).then(setD,e=>toast(e.message));useEffect(()=>{load()},[path]);return [d,load]}
function Bans({sid}){const [d,load]=useLoad(`/servers/${sid}/bans`);return !d?<p class="dim">Loading…</p>:!d.bans.length?<p class="dim">Nobody is banned.</p>:<ul class="rows">{d.bans.map(b=><li key={b.id}><span><b>{b.display}</b> <small>@{b.username} {b.reason&&'· '+b.reason}</small></span><button type="button" onClick={async()=>{await attempt('DELETE',`/servers/${sid}/bans/${b.id}`);load()}}>Unban</button></li>)}</ul>}
function Invites({sid}){const [d,load]=useLoad(`/servers/${sid}/invites`);return !d?<p class="dim">Loading…</p>:!d.invites.length?<p class="dim">No active invites.</p>:<ul class="rows">{d.invites.map(i=><li key={i.code}><span><b>{i.code}</b> <small>{i.channel&&state.channels.has(i.channel)?`opens ${state.channels.get(i.channel).name} · `:''}by {i.who} · used {i.uses}{i.max?` of ${i.max}`:''} · {i.expires?'expires '+full(i.expires):'never expires'}</small></span><button type="button" onClick={async()=>{await attempt('DELETE',`/servers/${sid}/invites/${i.code}`);load()}}>Cancel</button></li>)}</ul>}
function Audit({sid}){const [d]=useLoad(`/servers/${sid}/audit`);return !d?<p class="dim">Loading…</p>:!d.entries.length?<p class="dim">Role and moderation changes appear here.</p>:<ul class="rows">{d.entries.map((e,i)=><li key={i}><span><b>{e.who}</b> {e.action} <b>{e.detail}</b></span><time>{full(e.time)}</time></li>)}</ul>}
serverTabs.push({name:'Invites',Body:Invites},{name:'Roles',Body:Roles,when:s=>can(s,P.MANAGE_ROLES)},{name:'Bans',Body:Bans,when:s=>can(s,P.BAN)},{name:'Activity',Body:Audit,when:s=>can(s,P.MANAGE_SERVER)})
function Overrides({c}){
 useStore()
 const x=server(c.server),[d,load]=useLoad(`/channels/${c.id}/overrides`),[role,setRole]=useState(x.roles.find(r=>r.everyone).id)
 if(!d)return <p class="dim">Loading…</p>
 const o=d.overrides.find(o=>o.role===role)??{allow:0,deny:0}
 const change=async(bit,v)=>{await attempt('PUT',`/channels/${c.id}/overrides/${role}`,{allow:v==='allow'?o.allow|bit:o.allow&~bit,deny:v==='deny'?o.deny|bit:o.deny&~bit});load()}
 return <><p class="dim">These replace the server-wide setting in this channel only. Categories do not pass permissions to their channels.</p><label class="field"><span>Role</span><select value={role} onChange={e=>setRole(+e.currentTarget.value)}>{x.roles.map(r=><option key={r.id} value={r.id}>{r.everyone?'Everyone':r.name}</option>)}</select></label>
  <ul class="rows">{inChannel.map(([b,n])=><li key={b}><span>{n}</span><select aria-label={n} disabled={!can(x,b)} value={o.allow&b?'allow':o.deny&b?'deny':''} onChange={e=>change(b,e.currentTarget.value)}><option value="">Same as server</option><option value="allow">Allow</option><option value="deny">Deny</option></select></li>)}</ul></>
}
// --- Who may reach me. The server enforces it, so it covers every device.
hooks.sync.push(d=>{state.privacy=d?.privacy})
userTabs.push({name:'Privacy',Body(){
 const p=useStore().privacy??{},put=x=>attempt('PUT','/me/privacy',x)
 return <div class="stack"><label class="check"><input type="checkbox" checked={p.dms} onChange={e=>put({dms:e.currentTarget.checked})}/> People from my servers can message me</label><small>When off, only friends can start a conversation or add you to a group. Conversations you already have stay open. Block someone to stop those.</small>
  <label class="check"><input type="checkbox" checked={p.requests} onChange={e=>put({requests:e.currentTarget.checked})}/> People can send me friend requests</label></div>
}})
channelTabs.push({name:'Permissions',Body:Overrides,when:c=>can(server(c.server),P.MANAGE_ROLES)})
