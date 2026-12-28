import {useEffect,useState} from 'preact/hooks'
import {arrive,call,openServer,open} from './api.js'
import {slots} from './slots.js'
import {openAll} from './secret.js'
import {changed,state,set,toast,pref} from './store.js'
import {Avatar,Field,Form,Modal,confirmModal,copy,nameOf} from './ui.jsx'
import {parseInvite} from './auth.jsx'
import {P,can,server} from './model.js'
import {jumpTo} from './messages.jsx'
import {PictureButton} from './files.jsx'
import {setClock,when} from './format.jsx'
const close=()=>set({modal:null})
// A sync may arrive before or after the response, so wait for either order.
const once=(ready,then,tries=40)=>ready()?then():tries&&setTimeout(()=>once(ready,then,tries-1),50)
export const AddServer=()=><Modal title="Add a server">
 <Form label="Create server" submit={async f=>{const {id}=await call('POST','/servers',f);close();once(()=>server(id),()=>openServer(id))}}><Field label="Server name" name="name" required maxlength="60"/></Form>
 <hr/><Form label="Join server" submit={async f=>{const r=await call('POST','/invites/'+encodeURIComponent(parseInvite(f.code)),{});close();arrive(r)}}><Field label="Have an invite?" name="code" placeholder="Paste a link or code" required autocomplete="off"/></Form>
</Modal>
export const AddChannel=({sid,parent,kind='text'})=><Modal title={kind==='category'?'New category':'New channel'}>
 <Form label="Create" submit={async f=>{const {id}=await call('POST',`/servers/${sid}/channels`,{name:f.name,kind:f.kind??kind,private:f.private==='on',...(parent?{parent}:{})});close();if((f.kind??kind)==='text')once(()=>state.channels.has(id),()=>open(id))}}>
  {kind!=='category'&&<fieldset class="choice"><legend>Type</legend><label><input type="radio" name="kind" value="text" defaultChecked={kind==='text'}/> Text</label><label><input type="radio" name="kind" value="voice" defaultChecked={kind==='voice'}/> Voice and streaming</label></fieldset>}
  <Field label="Name" name="name" required maxlength="60"/>
  <label class="check"><input type="checkbox" name="private"/> Private, visible only to roles you allow</label>
 </Form></Modal>
export function Invite({sid,c}){
 const [link,setLink]=useState(''),[done,setDone]=useState(false)
 return <Modal title={'Invite people to '+(c?(c.kind==='text'?'#':'')+c.name:server(sid)?.name)}>
  {link?<><Field label="Send this link to a friend" readOnly value={link} onFocus={e=>e.currentTarget.select()}/><button type="button" class="primary" onClick={async()=>{if(await copy(link))setDone(true);else toast('Copy the link by hand')}}>{done?'Copied':'Copy link'}</button>{['localhost','127.0.0.1'].includes(location.hostname)&&<p class="dim">This address only works on this PC. Set ORIGIN to your public address to invite others.</p>}</>
  :<><p class="dim">Anyone with the link can create an account here and join {server(sid)?.name}.{c&&' It opens this channel first.'}</p><Form label="Create link" submit={async f=>{const {code}=await call('POST',`/servers/${sid}/invites`,{hours:+f.hours,uses:+f.uses,channel:c?.id});setLink(location.origin+'/invite/'+code)}}>
   <label class="field"><span>Expires after</span><select name="hours"><option value="24">1 day</option><option value="168" selected>7 days</option><option value="720">30 days</option><option value="0">Never</option></select></label>
   <label class="field"><span>Maximum uses</span><select name="uses"><option value="1">1</option><option value="10">10</option><option value="0" selected>No limit</option></select></label></Form></>}
 </Modal>
}
export const channelTabs=[],serverTabs=[],userTabs=[]
export function Tabs({title,tabs,...rest}){
 const [at,setAt]=useState(0),Body=(tabs[at]??tabs[0]).Body
 return <Modal title={title} wide><div class="tabs"><nav role="tablist">{tabs.map((t,i)=><button type="button" role="tab" aria-selected={i===at} key={t.name} onClick={()=>setAt(i)}>{t.name}</button>)}</nav><section role="tabpanel"><Body {...rest}/></section></div></Modal>
}
// Tab bodies are module-level components: a live event must never remount a half-filled form.
const ChannelOverview=({c})=><>
 <Form label="Save" submit={async f=>{await call('PATCH','/channels/'+c.id,f);toast('Saved','good')}}><Field label="Name" name="name" defaultValue={c.name} required maxlength="60"/>{c.kind==='text'&&<Field label="Topic" name="topic" defaultValue={c.topic} maxlength="300"/>}{c.kind==='text'&&!c.thread&&<label class="field"><span>Slow mode</span><select name="slow">{[[0,'Off'],[5,'5 seconds'],[30,'30 seconds'],[60,'1 minute'],[300,'5 minutes'],[3600,'1 hour'],[21600,'6 hours']].map(([v,n])=><option key={v} value={v} selected={c.slow===v}>{n}</option>)}</select><small>How long people wait between messages. Moderators are not limited.</small></label>}</Form>
 <hr/><button type="button" class="danger" onClick={()=>confirmModal(`Delete ${c.name}?`,c.kind==='category'?'Channels inside it are kept.':'All of its messages are deleted. This cannot be undone.','Delete',()=>call('DELETE','/channels/'+c.id))}>Delete {c.kind==='category'?'category':'channel'}</button></>
export const ChannelSettings=({c})=><Tabs title={(c.kind==='text'?'#':'')+c.name} c={c} tabs={[{name:'Overview',Body:ChannelOverview},...channelTabs.filter(t=>!t.when||t.when(c))]}/>
const ServerOverview=({sid})=>{const s=server(sid);return <>
 {can(s,P.MANAGE_SERVER)&&<Form label="Save" submit={async f=>{await call('PATCH','/servers/'+sid,f);toast('Saved','good')}}><Field label="Server name" name="name" defaultValue={s.name} required maxlength="60"/></Form>}{can(s,P.MANAGE_SERVER)&&<p class="gap"><PictureButton path={`/servers/${sid}/icon`} label="Change icon"/></p>}<hr/>
 {s.owner===state.me&&s.members.length>1&&<><Form label="Hand over" danger submit={async f=>{await call('PUT',`/servers/${sid}/owner`,{user:+f.user,password:f.password});set({modal:null});toast('The server has a new owner','good')}}><label class="field"><span>Hand this server to</span><select name="user" required><option value="">Choose a member</option>{s.members.filter(m=>m.id!==state.me).map(m=><option key={m.id} value={m.id}>{nameOf(m.id,sid)} · @{state.users.get(m.id)?.username}</option>)}</select><small>They get full control. You stay as a member with the roles you have, and only they can hand it back.</small></label><Field label="Your password" name="password" type="password" autocomplete="current-password" required/></Form><hr/></>}
 {s.owner===state.me?<button type="button" class="danger" onClick={()=>confirmModal(`Delete ${s.name}?`,'Every channel and message is deleted for everyone. This cannot be undone.','Delete server',()=>call('DELETE','/servers/'+sid))}>Delete server</button>
 :<button type="button" class="danger" onClick={()=>confirmModal(`Leave ${s.name}?`,'You need a new invite to come back.','Leave',()=>call('DELETE',`/servers/${sid}/members/me`))}>Leave server</button>}</>}
export function ServerSettings({sid}){
 const s=server(sid);if(!s)return null
 return <Tabs title={s.name} sid={sid} tabs={[{name:'Overview',Body:ServerOverview},...serverTabs.filter(t=>!t.when||t.when(s))]}/>
}
export function applyTheme(){
 const root=document.documentElement;root.dataset.theme=pref.get('theme','auto');root.dataset.density=pref.get('density','cozy');root.toggleAttribute('data-calm',pref.get('calm',false));root.style.setProperty('--size',pref.get('size',1))
}
const Profile=()=>{const u=state.users.get(state.me),[color,setColor]=useState(u.color);return <>
 <div class="profile"><Avatar id={state.me} size="large"/><PictureButton path="/me/avatar" label="Change picture"/></div><Form label="Save" submit={async f=>{await call('PATCH','/me',{display:f.display,bio:f.bio,color});toast('Saved','good')}}><Field label="Display name" name="display" defaultValue={u.display} required maxlength="32"/><Field label="About you" name="bio" area defaultValue={u.bio} maxlength="300"/>
 <fieldset class="swatches"><legend>Avatar color</legend>{Array.from({length:8},(_,i)=><button type="button" key={i} class={'c'+i} aria-label={'Color '+(i+1)} aria-pressed={i===color} onClick={()=>setColor(i)}/>)}</fieldset></Form></>}
const Account=()=><><p>Signed in as <b>@{state.users.get(state.me)?.username}</b></p><Form label="Change password" submit={async f=>{const r=await call('POST','/me/password',f);toast(r.signedOut?`Password changed. ${r.signedOut} other ${r.signedOut===1?'device was':'devices were'} signed out.`:'Password changed','good')}}><Field label="Current password" name="current" type="password" required autocomplete="current-password"/><Field label="New password" name="password" type="password" required minlength="10" autocomplete="new-password" hint="At least 10 characters. Other devices are signed out."/></Form><hr/><div class="buttons"><button type="button" onClick={()=>slots.signOut()}>Sign out</button><button type="button" class="danger" onClick={()=>set({modal:DeleteAccount})}>Delete account…</button></div></>
const DeleteAccount=()=><Modal title="Delete your account?"><Form label="Delete my account" danger submit={async f=>{await call('DELETE','/me',f);location.reload()}}><p>Your name, picture, friends and memberships are removed. Messages you sent stay, shown as from a deleted user. This cannot be undone.</p><Field label="Password" name="password" type="password" required autocomplete="current-password"/></Form></Modal>
function Look(){
 const [,again]=useState(0),put=(k,v)=>{pref.set(k,v);applyTheme();setClock();changed();again(n=>n+1)}
 const Pick=({name,legend,or,options})=><fieldset class="choice"><legend>{legend}</legend>{options.map(([v,n])=><label key={v}><input type="radio" name={name} checked={pref.get(name,or)===v} onChange={()=>put(name,v)}/> {n}</label>)}</fieldset>
 return <div class="stack">{Pick({name:'theme',legend:'Theme',or:'auto',options:[['auto','Match system'],['dark','Dark'],['light','Light']]})}
  {Pick({name:'size',legend:'Text size',or:1,options:[[.9,'Small'],[1,'Normal'],[1.15,'Large'],[1.3,'Very large']]})}
  {Pick({name:'density',legend:'Messages',or:'cozy',options:[['cozy','Roomy'],['compact','Compact']]})}
  {Pick({name:'clock',legend:'Clock',or:'',options:[['','Match system'],['h12','12-hour'],['h23','24-hour']]})}
  <label class="check"><input type="checkbox" checked={pref.get('calm',false)} onChange={e=>put('calm',e.currentTarget.checked)}/> Reduce motion</label></div>
}
export const UserSettings=()=><Tabs title="Settings" tabs={[{name:'Profile',Body:Profile},{name:'Account',Body:Account},{name:'Appearance',Body:Look},...userTabs]}/>
export function Pins({channel}){
 const [list,setList]=useState(null)
 useEffect(()=>{call('GET',`/channels/${channel.id}/pins`).then(async d=>{d.messages=await openAll(d.messages);for(const u of d.users)if(!state.users.has(u.id))state.users.set(u.id,u);setList(d.messages)},e=>{toast(e.message);close()})},[])
 return <Modal title="Pinned messages">{!list?<p class="dim">Loading…</p>:!list.length?<p class="dim">Nothing pinned yet.</p>:<ul class="results">{list.map(m=><li key={m.id}><button type="button" onClick={()=>{close();jumpTo(channel.id,m.id)}}><Avatar id={m.author} size="small"/><div><b>{nameOf(m.author)}</b> <time>{when(m.time)}</time><p>{m.content||(m.lock||m.bad?'This message cannot be opened':'Attachment')}</p></div></button></li>)}</ul>}</Modal>
}
