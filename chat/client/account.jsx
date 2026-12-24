import {useEffect,useMemo,useState} from 'preact/hooks'
import qrcode from 'qrcode-generator'
import {attempt,call} from './api.js'
import {set,toast,useStore} from './store.js'
import {userTabs} from './dialogs.jsx'
import {Field,Form,Modal,confirmModal,copy} from './ui.jsx'
import {full} from './format.jsx'
// Good enough to tell your own devices apart.
export function device(agent){
 const on=[[/Android/,'Android'],[/iPhone|iPad/,'iPhone or iPad'],[/Windows/,'Windows'],[/Mac OS/,'Mac'],[/CrOS/,'ChromeOS'],[/Linux/,'Linux']].find(([r])=>r.test(agent))?.[1]
 const app=[[/Electron/,'Desktop app'],[/; wv\)/,'Android app'],[/Edg\//,'Edge'],[/OPR\//,'Opera'],[/Firefox\//,'Firefox'],[/Chrome\//,'Chrome'],[/Safari\//,'Safari']].find(([r])=>r.test(agent))?.[1]
 return app?on&&app!=='Android app'?`${app} on ${on}`:app:on??'Unknown device'
}
function Code({text}){
 const {n,path}=useMemo(()=>{const q=qrcode(0,'M');q.addData(text);q.make();const n=q.getModuleCount();let path='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))path+=`M${x} ${y}h1v1h-1z`;return {n,path}},[text])
 return <svg class="qr" viewBox={`-4 -4 ${n+8} ${n+8}`} role="img" aria-label="QR code for your authenticator app"><path fill="#fff" d={`M-4-4h${n+8}v${n+8}h-${n+8}z`}/><path fill="#000" d={path}/></svg>
}
// Each step has its own key. Otherwise the page reuses the box and shows the password in the next step.
function Setup(){
 const [step,setStep]=useState({})
 if(step.codes)return <Modal title="Save your recovery codes"><p>Two-step sign-in is on. If you lose your phone, each of these codes signs you in once. They are not shown again.</p><pre class="codes">{step.codes.join('\n')}</pre><div class="buttons"><button type="button" onClick={async()=>toast(await copy(step.codes.join('\n'))?'Copied':'Select and copy them by hand','good')}>Copy</button><button type="button" class="primary" onClick={()=>set({modal:null})}>I saved them</button></div></Modal>
 if(step.key)return <Modal title="Add this to your app"><Form key="code" label="Turn on" submit={async f=>setStep(await call('POST','/me/totp/confirm',f))}><p>Scan this with an authenticator app.</p><Code text={step.uri}/><p class="dim">Or type this key: <code class="key">{step.key.match(/.{1,4}/g).join(' ')}</code> <a href={step.uri}>Open on this device</a></p><Field label="6-digit code from the app" name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="7"/></Form></Modal>
 return <Modal title="Turn on two-step sign-in"><Form key="password" label="Continue" submit={async f=>setStep(await call('POST','/me/totp',f))}><p>Signing in will also need a code from an app on your phone, so a stolen password is not enough.</p><Field label="Your password" name="password" type="password" required autocomplete="current-password"/></Form></Modal>
}
const Off=()=><Modal title="Turn off two-step sign-in?"><Form label="Turn off" danger submit={async f=>{await call('POST','/me/totp/off',f);set({modal:null});toast('Two-step sign-in is off')}}><Field label="Your password" name="password" type="password" required autocomplete="current-password"/><Field label="Code from your app, or a recovery code" name="code" required autocomplete="one-time-code"/></Form></Modal>
function Security(){
 const s=useStore(),[list,setList]=useState(null),load=()=>call('GET','/me/devices').then(d=>setList(d.devices),e=>toast(e.message))
 useEffect(()=>{load()},[])
 return <><h3>Two-step sign-in</h3><p class="dim">{s.twoStep?'On. New sign-ins need a code from your app.':'Off. Turn it on to protect your account if your password is stolen.'}</p><button type="button" class={s.twoStep?'':'primary'} onClick={()=>set({modal:s.twoStep?Off:Setup})}>{s.twoStep?'Turn off…':'Turn on…'}</button><hr/>
  <h3>Signed-in devices</h3>{!list?<p class="dim">Loading…</p>:<ul class="rows">{list.map(d=><li key={d.id}><span><b>{device(d.agent)}</b> <small>{d.current?'This device':d.online?'Online now':'Last used '+full(d.seen)} · signed in {full(d.created)}</small></span>{!d.current&&<button type="button" aria-label={`Sign out ${device(d.agent)}`} onClick={async()=>{await attempt('DELETE','/me/devices/'+d.id);load()}}>Sign out</button>}</li>)}</ul>}
  {list?.length>1&&<p class="gap"><button type="button" onClick={()=>confirmModal('Sign out everywhere else?','Every other device has to sign in again.','Sign out others',async()=>{const r=await call('DELETE','/me/devices');toast(`${r.signedOut} signed out`,'good')})}>Sign out all other devices</button></p>}</>
}
userTabs.push({name:'Security',Body:Security})
