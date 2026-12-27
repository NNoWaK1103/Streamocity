import {state,changed,hooks,pref} from './store.js'
import {call} from './api.js'
import {sniff} from '../server/sniff.js'
// End-to-end encryption for direct messages, with OpenPGP (RFC 9580). Each account has one key, made on the device.
// Whatever the server says is checked here, because it could hand out its own keys or change who is in a conversation.
state.secret={phase:'loading',saved:true,error:''};state.keys={};state.key=null
const enc=new TextEncoder,b64=b=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')}
const raw=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)),random=n=>crypto.getRandomValues(new Uint8Array(n))
let lib
// A file of its own: people who never open the app's private side of things still get their key made, but later.
const pgp=()=>lib??=import('/openpgp.js').then(m=>{Object.assign(m.config,{v6Keys:true,aeadProtect:true,preferredAEADAlgorithm:m.enums.aead.gcm,showVersion:false,showComment:false});return m},e=>{lib=null;throw e})
export const isPrivate=c=>!!c&&!c.server
// --- Kept on this device only
const at=name=>`${name}.${state.me}`,mine=()=>pref.get(at('key'),null),people=()=>pref.get(at('people'),{}),rooms=()=>pref.get(at('rooms'),{})
const wipe=(...names)=>{for(const n of names)try{localStorage.removeItem('chat.'+n)}catch{/* Nothing was stored. */}}
// Signing out on purpose leaves nothing. When a session ends some other way, a key that was never written down is kept.
export const forget=()=>wipe(at('key'),at('people'),at('rooms'))
export function lapse(){
 try{for(const k of Object.keys(localStorage)){const id=/^chat\.key\.(\d+)$/.exec(k)?.[1];if(id&&pref.get('key.'+id,null)?.saved)wipe('key.'+id)}}catch{/* No storage, no keys. */}
}
let own=null,past=[],opened=new Map(),used=new Map()
const show=(phase,error='')=>{state.secret={phase,error,saved:mine()?.saved??true};changed()}
// --- The recovery key: 160 random bits, in letters that are hard to confuse.
const LETTERS='0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const spell=b=>{let n=BigInt('0x'+[...b].map(x=>x.toString(16).padStart(2,'0')).join('')),s='';for(let i=0;i<32;i++){s=LETTERS[Number(n&31n)]+s;n>>=5n}return s.match(/.{4}/g).join('-')}
function unspell(text){
 const s=text.toUpperCase().replace(/[\s-]/g,'').replaceAll('O','0').replace(/[IL]/g,'1');if(s.length!==32||[...s].some(c=>!LETTERS.includes(c)))throw Error('A recovery key has 32 letters and numbers')
 let n=0n;for(const c of s)n=n<<5n|BigInt(LETTERS.indexOf(c));return Uint8Array.from(n.toString(16).padStart(40,'0').match(/../g),x=>parseInt(x,16))
}
async function lockKey(code,salt){const k=await crypto.subtle.importKey('raw',code,'HKDF',false,['deriveKey']);return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:enc.encode('OpenStream key backup')},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function lock(code,data){const salt=random(16),iv=random(12),box=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(String(state.me))},await lockKey(code,salt),enc.encode(JSON.stringify(data))));return b64(new Uint8Array([...salt,...iv,...box]))}
async function unlock(code,vault){const b=raw(vault);return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(16,28),additionalData:enc.encode(String(state.me))},await lockKey(code,b.subarray(0,16)),b.subarray(28))))}
// --- This account's key
const reads=async s=>(await pgp()).readPrivateKey({binaryKey:raw(s)}),readsOpen=async s=>(await pgp()).readKey({binaryKey:raw(s)})
async function make(old=[]){
 // The date is fixed, so a computer whose clock is wrong can still use the key.
 const m=await pgp(),{privateKey}=await m.generateKey({type:'curve25519',userIDs:[{name:'OpenStream account '+state.me}],date:new Date(Date.UTC(2026,0,1)),format:'object'}),code=random(20),priv=b64(privateKey.write())
 return {fingerprint:privateKey.getFingerprint(),private:priv,public:b64(privateKey.toPublic().write()),old,recovery:spell(code),vault:await lock(code,{private:priv,old}),saved:false,up:false}
}
function keep(k){pref.set(at('key'),k);if(mine()?.fingerprint!==k.fingerprint)throw Error('This browser does not allow storage, so it cannot keep your encryption key')}
async function load(k,phase='ready'){own=await reads(k.private);past=await Promise.all(k.old.map(reads));show(phase);refresh()}
async function settle(){
 const me=state.me
 if(!me)return
 if(!globalThis.crypto?.subtle||!navigator.locks)return show('broken','Private messages need a secure (https) address')
 // One tab at a time, or two of them would each make a key.
 await navigator.locks.request('chat-key',async()=>{
  if(me!==state.me)return
  let k=mine()
  if(k&&!k.up&&state.key&&state.key!==k.fingerprint){wipe(at('key'));k=null}
  if(!k&&!state.key){k=await make();if(me!==state.me)return;keep(k)}
  if(k&&!state.key){
   try{await call('PUT','/me/key',{fingerprint:k.fingerprint,public:k.public,vault:k.vault})}
   catch(e){if(e.status!==409)throw e;state.key=(await call('GET','/me/key')).fingerprint;if(state.key!==k.fingerprint&&!k.up){wipe(at('key'));k=null}}
   if(k){state.key??=k.fingerprint;keep({...k,up:true})}
  }else if(k&&!k.up&&state.key===k.fingerprint)keep({...k,up:true})
  if(me!==state.me)return
  if(!k)own=null,show('locked')
  else if(state.key!==k.fingerprint)await load(k,'replaced')
  else if(own?.getFingerprint()!==k.fingerprint||state.secret.phase!=='ready')await load(k)
 })
}
let again
// Who is in each conversation, from the first moment it is seen. Someone who leaves has to be let in again.
function remember(channels){const old=rooms(),now={};for(const c of channels)if(isPrivate(c))now[c.id]=old[c.id]?old[c.id].filter(u=>c.recipients.includes(u)):c.recipients;if(JSON.stringify(old)!==JSON.stringify(now))pref.set(at('rooms'),now)}
const start=()=>{clearTimeout(again);settle().catch(e=>{if(!state.me)return;show('broken',e.offline||e instanceof TypeError?'The encryption code could not be loaded. Trying again.':e.message);again=setTimeout(start,5000)})}
hooks.sync.push(d=>{
 if(!d){own=null;past=[];opened=new Map();used=new Map();state.keys={};state.key=null;clearTimeout(again);state.secret={phase:'loading',saved:true,error:''};return}
 remember(d.channels);const before=JSON.stringify([state.keys,state.key]);state.keys=d.keys??{};state.key=d.key??null
 if(state.secret.phase!=='ready'||before!==JSON.stringify([state.keys,state.key]))start()
})
export const recovery=()=>mine()?.recovery
export function noted(){const k=mine();if(k){keep({...k,saved:true});show(state.secret.phase)}}
export async function restore(text){
 const code=unspell(text),server=await call('GET','/me/key');let data
 try{data=await unlock(code,server.vault)}catch{throw Error('That recovery key does not fit this account')}
 const priv=await reads(data.private);if(priv.getFingerprint()!==server.fingerprint)throw Error('The server returned a different key than yours')
 const here=mine(),old=[...new Set([...data.old,...(here?[here.private,...here.old]:[])])].filter(k=>k!==data.private)
 state.key=server.fingerprint;keep({fingerprint:server.fingerprint,private:data.private,public:b64(priv.toPublic().write()),old,recovery:spell(code),vault:server.vault,saved:true,up:true});await load(mine())
}
// Keys still on this device go along, so it keeps reading what it could read before.
export async function startOver(password){
 const before=mine(),k=await make(before?[before.private,...before.old].slice(0,5):[])
 await call('PUT','/me/key',{fingerprint:k.fingerprint,public:k.public,vault:k.vault,replace:true,password});state.key=k.fingerprint;keep({...k,up:true});await load(k)
}
// --- Other people's keys. The first one seen is remembered, and any later one has to be accepted by a person.
const pins=(id,fn)=>{const all=people();all[id]=fn(all[id]);pref.set(at('people'),all)}
async function published(id){
 const list=[];for(const k of (await call('GET',`/users/${id}/keys`,undefined,8000)).keys)try{const key=await readsOpen(k.public);if(!key.isPrivate())list.push({fingerprint:key.getFingerprint(),public:k.public,current:k.current})}catch{/* Not a key at all. */}
 return list
}
async function meet(id){
 if(people()[id])return
 const k=(await published(id)).find(k=>k.current);if(k&&!people()[id])pins(id,()=>({fingerprint:k.fingerprint,public:k.public,verified:false,old:[]}))
}
export async function trust(id){
 const k=(await published(id)).find(k=>k.current&&k.fingerprint===state.keys[id]);if(!k)throw Error('The new key could not be loaded')
 pins(id,p=>({fingerprint:k.fingerprint,public:k.public,verified:false,old:p?[p.public,...p.old].slice(0,10):[]}));opened=new Map();refresh();changed()
}
export function verify(id,on){pins(id,p=>({...p,verified:on}));changed()}
export const person=id=>people()[id]
// Both people compute the same 60 digits from both accounts and both keys.
export async function safetyCode(id){
 const p=people()[id];if(!p||!own)return
 const text=[`${state.me}:${own.getFingerprint()}`,`${id}:${p.fingerprint}`].sort().join('\n'),h=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('OpenStream safety code\n'+text)))
 return (BigInt('0x'+[...h].map(x=>x.toString(16).padStart(2,'0')).join(''))%10n**60n).toString().padStart(60,'0').match(/.{5}/g)
}
// Why nothing may be sent in this conversation right now, or undefined when all is well.
export function obstacle(c){
 if(!isPrivate(c))return
 const {phase}=state.secret;if(phase!=='ready')return {kind:phase}
 const others=c.recipients.filter(u=>u!==state.me);if(c.kind==='dm'&&others.length>1)return {kind:'crowd'}
 const known=rooms()[c.id],fresh=known?others.filter(u=>!known.includes(u)):[];if(fresh.length)return {kind:c.kind==='dm'?'crowd':'joined',who:fresh}
 const all=people(),missing=others.filter(u=>!state.keys[u]);if(missing.length)return {kind:'waiting',who:missing}
 const swapped=others.filter(u=>all[u]&&all[u].fingerprint!==state.keys[u]);if(swapped.length)return {kind:'changed',who:swapped}
}
export function welcome(c){pref.set(at('rooms'),{...rooms(),[c.id]:[...new Set([...rooms()[c.id]??[],...c.recipients])]});changed()}
// --- Messages
// A receiver checks all of this against where the server put the message, so it cannot be moved or credited to someone else.
export async function seal(channel,body,id){
 const c=state.channels.get(channel);let stop=obstacle(c);if(stop)throw Error('Not sent. Check the notice about encryption first.')
 const others=c.recipients.filter(u=>u!==state.me);await Promise.all(others.map(meet))
 const all=people(),now=state.channels.get(channel);stop=obstacle(now);if(stop||now.recipients.length!==c.recipients.length||others.some(u=>all[u]?.fingerprint!==state.keys[u]))throw Error('Not sent. Someone\'s encryption key could not be confirmed.')
 const to=await Promise.all(others.map(u=>readsOpen(all[u].public)));to.forEach((k,i)=>{if(k.getFingerprint()!==state.keys[others[i]])throw Error('Not sent. A stored key is damaged.')})
 // Padding hides the exact length. JSON ignores the spaces.
 let text=JSON.stringify({v:1,id,to:channel,from:state.me,time:Date.now(),...body});text+=' '.repeat((256-enc.encode(text).length%256)%256)
 const m=await pgp();return b64(await m.encrypt({message:await m.createMessage({binary:enc.encode(text)}),encryptionKeys:[own.toPublic(),...to],signingKeys:own,format:'binary'}))
}
async function candidates(author){
 if(author===state.me)return [own,...past].map(k=>k.toPublic())
 await meet(author).catch(()=>{});const p=people()[author];return p?Promise.all([p.public,...p.old].map(readsOpen)):[]
}
async function read(m,inside){
 if(!own)return {lock:'key'}
 const lib=await pgp();let r,keys
 try{const message=await lib.readMessage({binaryMessage:raw(m.sealed)});keys=await candidates(m.author);r=await lib.decrypt({message,decryptionKeys:[own,...past],verificationKeys:keys,format:'binary',date:null})}
 catch{return {lock:'sealed'}}
 let d;try{d=JSON.parse(new TextDecoder().decode(r.data))}catch{return {bad:'moved'}}
 if(r.signatures.length!==1)return {bad:'signature'}
 const [s]=r.signatures
 if(!keys.some(k=>k.getKeys(s.keyID).length))return {bad:'signature'}
 try{await s.verified}catch{return {bad:'signature'}}
 if(d?.v!==1||d.to!==m.channel||d.from!==m.author||typeof d.text!=='string'||typeof d.id!=='string'||!inside&&(d.reply??0)!==(m.reply?.id??0))return {bad:'moved'}
 const place=m.channel+' '+d.from+' '+d.id;if((used.get(place)??m.id)!==m.id)return {bad:'copy'};used.set(place,m.id)
 const files=Array.isArray(d.files)?d.files.filter(f=>f&&typeof f.id==='string'&&typeof f.name==='string'&&typeof f.key==='string'):[],sent=(m.files??[]).map(f=>f.id)
 if(!inside&&(sent.length!==files.length||files.some(f=>!sent.includes(f.id))))return {bad:'moved'}
 const side=n=>Number.isInteger(n)&&n>0&&n<=20000?n:undefined
 return {content:d.text.slice(0,4000),secret:d,late:m.time&&Math.abs(m.time-d.time)>3600000?d.time:undefined,forward:d.forward===true||undefined,
  files:files.length?files.map(f=>({id:f.id,name:f.name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\]/g,'').slice(-120)||'file',type:String(f.type),size:Number(f.size)||0,width:side(f.width),height:side(f.height),key:f.key})):undefined,
  poll:m.poll&&Array.isArray(d.poll)&&d.poll.length===m.poll.options.length?{...m.poll,options:d.poll.map(String)}:m.poll}
}
const clean=({lock,bad,late,secret,...m})=>m
export async function open(m){
 if(!m.sealed||!m.id)return m
 const reply=m.reply?.sealed?{...m.reply,content:(await open({...m.reply,channel:m.channel,inside:true})).content}:m.reply
 const key=[m.id,m.author,!!m.inside,m.reply?.id,m.sealed].join(' ');let r=opened.get(key)
 if(!r){r=await read(m,m.inside).catch(()=>({lock:'sealed'}));if(!r.lock)opened.set(key,r)}
 return {...clean(m),content:'',...r,reply,...(r.poll&&m.poll?{poll:{...m.poll,options:r.poll.options}}:{})}
}
export const openAll=list=>Promise.all(list.map(open))
// Called when a key arrives or is accepted, for what is already on screen.
async function refresh(){for(const box of state.messages.values()){const before=box.list,after=new Map((await openAll(before.filter(m=>m.sealed))).map(m=>[m.id,m]));if(after.size){box.list=box.list.map(m=>m.sealed&&after.get(m.id)?.sealed===m.sealed?after.get(m.id):m);changed()}}}
// --- Files. Each has a key of its own, which travels inside the message.
export async function sealFile(blob){
 const key=random(32),iv=random(12),k=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt'])
 return {blob:new Blob([await crypto.subtle.encrypt({name:'AES-GCM',iv},k,await blob.arrayBuffer())]),key:b64(new Uint8Array([...key,...iv]))}
}
export async function openFile(f){
 const r=await fetch('/api/files/'+f.id);if(!r.ok)throw Error('The file could not be loaded')
 const b=raw(f.key),k=await crypto.subtle.importKey('raw',b.subarray(0,32),'AES-GCM',false,['decrypt']);let data
 try{data=await crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(32)},k,await r.arrayBuffer())}catch{throw Error('The file was changed and cannot be opened')}
 // The sender names the type, but only the bytes decide what this page may show.
 return new Blob([data],{type:sniff(String.fromCharCode(...new Uint8Array(data,0,Math.min(16,data.byteLength))))})
}
