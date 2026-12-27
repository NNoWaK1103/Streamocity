import {useEffect,useRef,useState} from 'preact/hooks'
import {signOut} from './api.js'
import {set,state,toast,useStore} from './store.js'
import {slots} from './slots.js'
import {extras} from './messages.jsx'
import {userTabs} from './dialogs.jsx'
import {full} from './format.jsx'
import {Field,Form,Icon,IconButton,Modal,copy,nameOf} from './ui.jsx'
import {isPrivate,noted,obstacle,openFile,person,recovery,restore,safetyCode,startOver,trust,verify,welcome} from './secret.js'
const close=()=>set({modal:null}),names=list=>list.map(nameOf).join(', ')
function Recovery({then}){
 const code=recovery();if(!code)return null
 return <Modal title="Save your recovery key"><p>Your direct messages are locked with a key that only your devices have. This opens them on a new device. The server does not have it, so nobody can recover it for you, not even with your password.</p>
  <pre class="codes">{code}</pre><div class="buttons"><button type="button" onClick={async()=>toast(await copy(code)?'Copied':'Select and copy it by hand','good')}>Copy</button></div>
  <Form label={then?'Sign out':'Done'} danger={!!then} submit={()=>{noted();close();then?.()}}><label class="check"><input type="checkbox" name="kept" required/> I saved it somewhere safe</label></Form></Modal>
}
const Restore=()=><Modal title="Open your messages here"><Form label="Open" submit={async f=>{await restore(f.code);close();toast('Your messages are open on this device','good')}}><p>Enter the recovery key you saved, or find it on a device you already use, under Settings, Encryption.</p><Field label="Recovery key" name="code" required autofocus autocomplete="off" autocapitalize="characters" spellcheck={false}/></Form><hr/><button type="button" class="text" onClick={()=>set({modal:Reset})}>I do not have it</button></Modal>
const Reset=()=><Modal title="Start with a new key?"><Form label="Make a new key" danger submit={async f=>{await startOver(f.password);set({modal:Recovery})}}><p>Direct messages that this device cannot open now stay closed for good. Your friends are told that your key changed, and have to accept it.</p><Field label="Your password" name="password" type="password" required autocomplete="current-password"/></Form></Modal>
function Code({id}){const [code,setCode]=useState(null),fp=person(id)?.fingerprint;useEffect(()=>{safetyCode(id).then(setCode)},[id,fp]);return code&&<pre class="codes safety" aria-label={`Safety code with ${nameOf(id)}`}>{[0,4,8].map(i=>code.slice(i,i+4).join(' ')).join('\n')}</pre>}
function Safety({id}){
 const s=useStore(),c=s.channels.get(id);if(!c)return null
 return <Modal title="Encryption"><p>Only the people in this conversation can read it. The server stores scrambled text and files. It can still see who writes to whom and when, reactions, poll votes and group names.</p>
  {c.recipients.filter(u=>u!==s.me).map(u=>{const p=person(u);return <section key={u}><h3>{nameOf(u)} {p?.verified&&<small class="good">Checked</small>}</h3>{p?<><Code id={u}/><p class="dim">Read this aloud on a call, or compare it in person. The same digits on both screens mean nobody is in between.</p><button type="button" onClick={()=>verify(u,!p.verified)}>{p.verified?'Remove the check':'The digits match'}</button></>:<p class="dim">{s.keys[u]?'The code appears after the first message.':'Has not opened the updated app yet.'}</p>}</section>})}</Modal>
}
slots.header.push(({c})=>{useStore();return isPrivate(c)&&c.kind!=='voice'?<IconButton icon="lock" label="Encryption" onClick={()=>set({modal:()=><Safety id={c.id}/>})}/>:null})
const attempt=async job=>{try{await job()}catch(e){toast(e.message)}}
// Stands in for the message box until a person has decided.
slots.stop=({c})=>{
 useStore();const o=obstacle(c);if(!o)return null
 const Box=({children})=><div class="stop" role="status"><Icon name="lock"/><div>{children}</div></div>
 if(o.kind==='loading')return <Box><p>Preparing encryption…</p></Box>
 if(o.kind==='broken')return <Box><p>{state.secret.error}</p></Box>
 if(o.kind==='locked')return <Box><p>Direct messages are encrypted. This device needs your recovery key.</p><button type="button" class="primary" onClick={()=>set({modal:Restore})}>Enter recovery key</button></Box>
 if(o.kind==='replaced')return <Box><p><b>Your encryption key was replaced.</b> If you did that on another device, enter the new recovery key. If not, someone else may control your account or the server.</p><button type="button" class="primary" onClick={()=>set({modal:Restore})}>Enter recovery key</button></Box>
 if(o.kind==='crowd')return <Box><p><b>The people in this private conversation changed.</b> That should not be possible, so sending is off.</p></Box>
 if(o.kind==='joined')return <Box><p><b>{names(o.who)} joined this group.</b> They can read what you send from now on, but nothing earlier.</p><button type="button" class="primary" onClick={()=>welcome(c)}>OK, continue</button></Box>
 if(o.kind==='waiting')return <Box><p>{names(o.who)} {o.who.length>1?'have':'has'} to open the updated app once before you can write here. Nothing is sent without encryption.</p></Box>
 return <Box>{o.who.map(u=><div key={u}><p><b>{nameOf(u)}'s encryption key changed.</b> This is normal after starting over without a recovery key. It would also happen if someone tried to read along. Ask {nameOf(u)} on a call before you accept.</p><button type="button" class="primary" onClick={()=>attempt(()=>trust(u))}>Accept the new key</button></div>)}</Box>
}
extras.composer.push({Tray({channel}){const s=useStore();return isPrivate(channel)&&!s.secret.saved&&s.secret.phase==='ready'?<div class="stop"><Icon name="lock"/><div><p>Save your recovery key, or you lose these messages when you lose this device.</p><button type="button" class="primary" onClick={()=>set({modal:Recovery})}>Show it</button></div></div>:null}})
const why={signature:'This message was not signed with a key you have accepted from this person. It may be forged, so it is not shown.',moved:'This message was changed or moved by someone other than its writer, so it is not shown.',copy:'This is a copy of another message, so it is not shown.',sealed:'This message cannot be opened. It was locked for a different key, for example before you joined or started over.',key:'Locked. Enter your recovery key to read it.'}
extras.body.push(({m})=>{
 if(m.lock||m.bad)return <p class={m.bad?'warned':'dim'}><Icon name="lock"/> {why[m.bad??m.lock]}</p>
 if(m.late)return <small class="warned">Written {full(m.late)}, but delivered at another time</small>
 return !m.sealed&&isPrivate(state.channels.get(m.channel))?<small class="warned">Not encrypted</small>:null
})
userTabs.push({name:'Encryption',Body(){
 const s=useStore(),{phase,saved,error}=s.secret
 return <div class="stack"><p>Direct messages, group chats and the files in them are end-to-end encrypted. Server channels are not.</p>{phase==='ready'?<><p class={saved?'dim':'warned'}>{saved?'You have saved your recovery key.':'You have not saved your recovery key yet.'}</p><button type="button" class={saved?'':'primary'} onClick={()=>set({modal:Recovery})}>Show recovery key</button><p class="dim">Did someone else see it? Make a new key.</p><button type="button" onClick={()=>set({modal:Reset})}>Make a new key…</button></>:phase==='locked'||phase==='replaced'?<button type="button" class="primary" onClick={()=>set({modal:Restore})}>Enter recovery key</button>:<p class="dim">{error||'Preparing…'}</p>}</div>
}})
slots.signOut=()=>state.secret.saved||!recovery()?signOut():set({modal:()=><Recovery then={signOut}/>})
// --- Encrypted files are fetched and unlocked here before they can be shown. Big ones wait for a click.
export function Unlock({f,children}){
 const ref=useRef(),[url,setUrl]=useState(null),[type,setType]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),auto=f.size<3e6||f.type.startsWith('image/')
 const get=async()=>{setBusy(true);setError('');try{const b=await openFile(f);if(!ref.current)return;setType(b.type);setUrl(URL.createObjectURL(b))}catch(e){setError(e.message)}setBusy(false)}
 useEffect(()=>{if(!auto)return;const o=new IntersectionObserver(e=>{if(e.some(x=>x.isIntersecting)){o.disconnect();get()}},{rootMargin:'400px'});o.observe(ref.current);return ()=>o.disconnect()},[f.id])
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url])
 const k=f.width&&f.type.startsWith('image/')?Math.min(1,420/f.width,320/f.height):0
 return <div class="unlock" ref={ref}>{url?children({...f,type,url}):<div class="file" style={k?{width:Math.round(f.width*k)+'px',height:Math.round(f.height*k)+'px'}:undefined}><Icon name="lock"/><div><span>{f.name}</span><small role="status">{error||(busy||auto?'Unlocking…':'')}</small>{!busy&&(error||!auto)&&<button type="button" class="text" onClick={get}>{error?'Try again':'Load'}</button>}</div></div>}</div>
}
slots.unlock=Unlock
