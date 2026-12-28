import {useEffect,useState} from 'preact/hooks'
import {arrive,call,leave,signIn} from './api.js'
import {toast,useStore} from './store.js'
import {Form,Field} from './ui.jsx'
// Kept from the start, because opening a channel changes the address.
let pending=location.pathname.match(/^\/invite\/([\w-]+)$/)?.[1]
export const inviteCode=()=>pending
export function takeInvite(){const code=pending;if(code){pending=undefined;if(location.pathname!=='/')history.replaceState(null,'','/')}return code}
export const parseInvite=s=>s.trim().split('/').pop()
export function Leaving(){
 const {leaving}=useStore()
 return <main class="auth"><div class="card"><p class="brand">OpenStream <b>Chat</b></p><h1>{leaving?'Not signed out yet':'Signing out…'}</h1>
  {leaving&&<><p role="alert">{leaving} Your account is hidden here, but the server still has this browser signed in.</p><p class="dim">It keeps trying while this page is open.</p><button type="button" class="primary" onClick={leave}>Try again now</button></>}
 </div></main>
}
export function Auth(){
 const s=useStore(),code=inviteCode(),first=s.setup?.first
 const [mode,setMode]=useState(first||code?'new':'in'),[invite,setInvite]=useState(),[second,setSecond]=useState(null)
 useEffect(()=>{if(code)call('GET','/invites/'+code).then(setInvite,e=>setInvite({error:e.message}))},[])
 const making=mode==='new'
 return <main class="auth"><div class="card">
  <p class="brand">OpenStream <b>Chat</b></p>
  <h1>{first?'Set up your server':invite?.name?`Join ${invite.name}`:making?'Create an account':'Welcome back'}</h1>
  <p class="dim">{first?'You are the first person here. Your account will own this installation.':invite?.error??(invite?.name?`${invite.inviter} invited you${invite.channel?` to ${invite.channel.kind==='text'?'#':''}${invite.channel.name}`:''}. ${invite.members} ${invite.members===1?'member':'members'}.`:making?'You need an invite from someone already here.':'Sign in to keep talking.')}</p>
  <Form key={mode+(second?'-code':'')} label={making?'Create account':'Sign in'} submit={async f=>{
   if(await signIn(making?'/register':'/login',making?{username:f.username,display:f.display,password:f.password,setup:f.setup?.trim(),invite:code??(f.invite?parseInvite(f.invite):undefined)}:{...second,...f}))return setSecond(f)
   takeInvite()
   if(code&&!making)await call('POST','/invites/'+code,{}).then(arrive,e=>toast(e.message))
  }}>
   {second?<><p>Enter the code from your authenticator app.</p><Field label="Code, or a recovery code" name="code" required autofocus autocomplete="one-time-code" autocapitalize="none"/></>:<>
   {making&&s.setup?.code&&<Field label="Setup code" name="setup" required autocomplete="off" autocapitalize="none" spellcheck={false} hint="The server prints it when it starts. With Docker: docker compose logs chat"/>}
   {making&&!first&&!code&&!s.setup?.open&&<Field label="Invite link or code" name="invite" required autocomplete="off"/>}
   <Field label="Username" name="username" required maxlength="32" autocomplete="username" autocapitalize="none" spellcheck={false}/>
   {making&&<Field label="Display name (optional)" name="display" maxlength="32" autocomplete="nickname"/>}
   <Field label="Password" name="password" type="password" required minlength={making?10:undefined} autocomplete={making?'new-password':'current-password'} hint={making?'At least 10 characters':undefined}/></>}
  </Form>
  {second&&<button type="button" class="text" onClick={()=>setSecond(null)}>Back</button>}
  {!first&&!second&&<button type="button" class="text" onClick={()=>setMode(making?'in':'new')}>{making?'I already have an account':'Create an account'}</button>}
 </div></main>
}
