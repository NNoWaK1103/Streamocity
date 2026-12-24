import {useEffect,useState} from 'preact/hooks'
import {call,signIn} from './api.js'
import {useStore} from './store.js'
import {Form,Field} from './ui.jsx'
export const inviteCode=()=>location.pathname.match(/^\/invite\/([\w-]+)$/)?.[1]
export const parseInvite=s=>s.trim().split('/').pop()
export function Auth(){
 const s=useStore(),code=inviteCode(),first=s.setup?.first
 const [mode,setMode]=useState(first||code?'new':'in'),[invite,setInvite]=useState(),[second,setSecond]=useState(null)
 useEffect(()=>{if(code)call('GET','/invites/'+code).then(setInvite,e=>setInvite({error:e.message}))},[])
 const making=mode==='new'
 return <main class="auth"><div class="card">
  <p class="brand">OpenStream <b>Chat</b></p>
  <h1>{first?'Set up your server':invite?.name?`Join ${invite.name}`:making?'Create an account':'Welcome back'}</h1>
  <p class="dim">{first?'You are the first person here. Your account will own this installation.':invite?.error??(invite?.name?`${invite.inviter} invited you. ${invite.members} ${invite.members===1?'member':'members'}.`:making?'You need an invite from someone already here.':'Sign in to keep talking.')}</p>
  <Form key={mode+(second?'-code':'')} label={making?'Create account':'Sign in'} submit={async f=>{
   if(await signIn(making?'/register':'/login',making?{username:f.username,display:f.display,password:f.password,invite:code??(f.invite?parseInvite(f.invite):undefined)}:{...second,...f}))return setSecond(f)
   if(code&&!making)await call('POST','/invites/'+code,{}).catch(()=>{})
   if(code)history.replaceState(null,'','/')
  }}>
   {second?<><p>Enter the code from your authenticator app.</p><Field label="Code, or a recovery code" name="code" required autofocus autocomplete="one-time-code" autocapitalize="none"/></>:<>
   {making&&!first&&!code&&!s.setup?.open&&<Field label="Invite link or code" name="invite" required autocomplete="off"/>}
   <Field label="Username" name="username" required maxlength="32" autocomplete="username" autocapitalize="none" spellcheck={false}/>
   {making&&<Field label="Display name (optional)" name="display" maxlength="32" autocomplete="nickname"/>}
   <Field label="Password" name="password" type="password" required minlength={making?10:undefined} autocomplete={making?'new-password':'current-password'} hint={making?'At least 10 characters':undefined}/></>}
  </Form>
  {second&&<button type="button" class="text" onClick={()=>setSecond(null)}>Back</button>}
  {!first&&!second&&<button type="button" class="text" onClick={()=>setMode(making?'in':'new')}>{making?'I already have an account':'Create an account'}</button>}
 </div></main>
}
