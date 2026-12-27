import {nameOf} from './model.js'
import {useEffect,useRef,useState} from 'preact/hooks'
import {state,set,useStore} from './store.js'
import {emoji} from './emoji.js'
const paths={
 plus:'M12 5v14M5 12h14',save:'M7 4h10v16l-5-4-5 4z',unread:'M20 11v7H4V6h9M4 7l8 6 3-2M19 3a2 2 0 100 4 2 2 0 000-4z',pop:'M20 11V5H3v14h7M13 14h8v6h-8z',close:'M6 6l12 12M18 6L6 18',hash:'M5 9h14M5 15h14M10 4L8 20M16 4l-2 16',voice:'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 010 7M19 6a8.500 8.500 0 010 12',lock:'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
 gear:'M12 9a3 3 0 100 6 3 3 0 000-6zM12 2v3M12 19v3M4.900 4.900L7 7M17 17l2.100 2.100M2 12h3M19 12h3M4.900 19.100L7 17M17 7l2.100-2.100',users:'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2 20c0-4 3-6 7-6s7 2 7 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2.500.7 4 2.500 4 5.500',
 smile:'M12 3a9 9 0 100 18 9 9 0 000-18zM8 14c1 2 2.500 3 4 3s3-1 4-3M9 9.500v.5M15 9.500v.5',reply:'M9 7L4 12l5 5M4 12h10c4 0 6 2 6 6',edit:'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',trash:'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',pin:'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
 menu:'M4 6h16M4 12h16M4 18h16',send:'M4 12l16-8-5 16-4-6zM11 14l9-10',chat:'M4 5h16v11H9l-5 4z',link:'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1',down:'M6 9l6 6 6-6',exit:'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',copy:'M9 9h11v11H9zM15 9V4H4v11h5',check:'M5 13l4 4L19 7',
 search:'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',file:'M6 3h8l4 4v14H6zM14 3v4h4',mic:'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3',screen:'M3 5h18v12H3zM8 21h8M12 17v4',phone:'M5 4h4l2 5-3 2a12 12 0 005 5l2-3 5 2v4c-9 1-16-6-15-15z',camera:'M3 7h12v10H3zM15 11l6-4v10l-6-4',deaf:'M4 14v-2a8 8 0 0116 0v2M4 14h3v6H4zM17 14h3v6h-3z',more:'M5 12h.01M12 12h.01M19 12h.01',play:'M7 4l13 8-13 8z',pause:'M8 5v14M16 5v14',film:'M3 5h18v14H3zM8 5v14M16 5v14M3 12h5M16 12h5',thread:'M5 4v9a4 4 0 004 4h10M15 13l4 4-4 4M9 5h10M9 9h7',poll:'M5 20V10M12 20V4M19 20v-7',calendar:'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',forward:'M15 7l5 5-5 5M20 12H10c-4 0-6 2-6 6',at:'M16 12a4 4 0 11-8 0 4 4 0 018 0zM16 8v5.500a2.500 2.500 0 005 0V12a9 9 0 10-3.500 7.100',sounds:'M9 18a3 2.500 0 11-3-2.500 3 2.500 0 013 2.500zM9 18V5l10-2v12M19 15a3 2.500 0 11-3-2.500 3 2.500 0 013 2.500z',bell:'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4',full:'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'
}
export const Icon=({name,off})=><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]+(off?'M4 4l16 16':'')}/></svg>
export const IconButton=({icon,label,off,...rest})=><button type="button" title={label} aria-label={label} {...rest} class={'icon-button '+(rest.class??'')}><Icon name={icon} off={off}/></button>
export {nameOf}
export function Avatar({id,size='',status}){
 const u=state.users.get(id),name=u?nameOf(id):'?'
 return <span class={`avatar c${u?.color??0} ${size}`} aria-hidden="true">{u?.avatar?<img src={'/api/files/'+u.avatar} alt=""/>:[...name][0].toUpperCase()}{status&&<i class={'dot'+(state.online.has(id)?' '+(id===state.me?state.status:u?.status??'online'):'')}/>}</span>
}
export const initials=name=>name.split(/\s+/).slice(0,2).map(w=>[...w][0]).join('').toUpperCase()
export function Modal({title,children,wide,onClose=()=>set({modal:null})}){
 const ref=useRef()
 useEffect(()=>{const d=ref.current,back=document.activeElement;d.showModal();return ()=>{d.close();back?.focus?.()}},[])
 return <dialog ref={ref} class={wide?'wide':''} aria-label={title} onCancel={e=>{e.preventDefault();onClose()}} onMouseDown={e=>{if(e.target===ref.current)onClose()}}>
  <div class="sheet"><header><h2>{title}</h2><IconButton icon="close" label="Close" onClick={onClose}/></header>{children}</div>
 </dialog>
}
// A form that shows its own error and blocks double submits.
export function Form({submit,label,children,danger}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 return <form onSubmit={async e=>{
  e.preventDefault();if(busy)return
  setBusy(true);setError('')
  try{await submit(Object.fromEntries(new FormData(e.currentTarget)))}catch(x){setError(x.message)}
  setBusy(false)
 }}>{children}{error&&<p class="error" role="alert">{error}</p>}<button class={'primary'+(danger?' danger':'')} disabled={busy}>{label}</button></form>
}
export const Field=({label,hint,area,...rest})=><label class="field"><span>{label}</span>{area?<textarea {...rest}/>:<input {...rest}/>}{hint&&<small>{hint}</small>}</label>
export function confirmModal(title,text,label,action){set({modal:()=><Modal title={title}><p>{text}</p><Form label={label} danger submit={async()=>{await action();set({modal:null})}}/></Modal>})}
export function EmojiPicker({pick,close,custom=[]}){
 const [q,setQ]=useState(''),ref=useRef()
 useEffect(()=>{
  const away=e=>{if(!ref.current?.contains(e.target))close()},key=e=>{if(e.key==='Escape'){e.stopPropagation();close()}}
  ref.current.querySelector('input').focus({preventScroll:true})
  setTimeout(()=>document.addEventListener('click',away));document.addEventListener('keydown',key,true)
  return ()=>{document.removeEventListener('click',away);document.removeEventListener('keydown',key,true)}
 },[])
 const list=emoji.filter(e=>e.name.includes(q.trim().toLowerCase()))
 return <div class="picker" ref={ref} role="dialog" aria-label="Emoji">
  <input placeholder="Search emoji" aria-label="Search emoji" value={q} onInput={e=>setQ(e.currentTarget.value)}/>
  <div class="grid">{custom.filter(e=>e.name.includes(q.trim().toLowerCase())).map(e=><button type="button" key={e.name} title={e.name} aria-label={e.name} onClick={()=>pick(`:${e.name}: `)}><img class="emoji" src={'/api/files/'+e.file} alt=""/></button>)}{list.map(e=><button type="button" key={e.char} title={e.name} aria-label={e.name} onClick={()=>pick(e.char)}>{e.char}</button>)}{!list.length&&<p class="dim">No emoji found</p>}</div>
 </div>
}
export function Toast(){const s=useStore(),ref=useRef();useEffect(()=>{const e=ref.current;if(!e.showPopover)return;if(e.matches(':popover-open'))e.hidePopover();if(s.toast)e.showPopover()},[s.toast]);return <div ref={ref} popover="manual" class="toasts" role="status">{s.toast&&<div class={'toast '+s.toast.kind}>{s.toast.text}</div>}</div>}
export async function copy(text){try{await navigator.clipboard.writeText(text);return true}catch{return false}}
