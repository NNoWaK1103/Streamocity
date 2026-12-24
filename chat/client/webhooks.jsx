import {useEffect,useState} from 'preact/hooks'
import {attempt,call} from './api.js'
import {toast} from './store.js'
import {channelTabs} from './dialogs.jsx'
import {Field,Form,copy} from './ui.jsx'
import {P,can} from './model.js'
import {full} from './format.jsx'
function Webhooks({c}){
 const [list,setList]=useState(null),[made,setMade]=useState(''),[round,setRound]=useState(0),load=()=>call('GET',`/channels/${c.id}/webhooks`).then(d=>setList(d.webhooks),e=>toast(e.message))
 useEffect(()=>{load()},[c.id])
 return <><p class="dim">A webhook lets another program post here. Anyone with its address can post, so keep it private.</p>
  {made&&<div class="made" role="status"><b>Copy the address now. It is not shown again.</b><code class="key">{made}</code><div class="buttons"><button type="button" class="primary" onClick={async()=>toast(await copy(made)?'Copied':'Select and copy it by hand','good')}>Copy address</button></div><small>Send JSON such as {'{"content":"Hello"}'}. For GitHub, add <code>/github</code> to the end and choose the JSON content type.</small></div>}
  <Form key={round} label="Create webhook" submit={async f=>{const r=await call('POST',`/channels/${c.id}/webhooks`,f);setMade(location.origin+r.path);setRound(n=>n+1);load()}}><Field label="Name shown on its messages" name="name" required maxlength="32"/></Form>
  {!!list?.length&&<ul class="rows">{list.map(w=><li key={w.id}><span><b>{w.name}</b> <small>by {w.by} · {w.used?'last used '+full(w.used):'not used yet'}</small></span><button type="button" aria-label={`Remove ${w.name}`} onClick={async()=>{await attempt('DELETE','/webhooks/'+w.id);setMade('');load()}}>Remove</button></li>)}</ul>}</>
}
channelTabs.push({name:'Webhooks',Body:Webhooks,when:c=>c.kind==='text'&&!c.thread&&can(c,P.MANAGE_CHANNELS)})
