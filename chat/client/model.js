import {state} from './store.js'
export {P} from '../server/perms.js'
export const can=(thing,bit)=>!!thing&&(thing.perms&bit)===bit
export const server=id=>state.servers.find(s=>s.id===id)
// Looked up for every message on screen, so each member list is indexed once.
const indexed=new WeakMap()
function nicks(members){let m=indexed.get(members);if(!m)indexed.set(members,m=new Map(members.filter(x=>x.nick).map(x=>[x.id,x.nick])));return m}
export const nickIn=(sid,user)=>{const s=sid&&server(sid);return s?nicks(s.members).get(user):undefined}
export const nameOf=(id,sid=state.server)=>nickIn(sid,id)??state.users.get(id)?.display??'Unknown user'
export function roleColor(sid,user){
 const s=server(sid),m=s?.members.find(m=>m.id===user)
 return m&&s.roles.find(r=>r.color&&m.roles.includes(r.id))?.color
}
export function channelTitle(c){
 if(c.server||c.name)return c.name
 const others=c.recipients.filter(u=>u!==state.me)
 return others.map(u=>state.users.get(u)?.display??'Unknown user').join(', ')||'Just you'
}
// The closest choice wins: this channel, its parent channel for a thread, the server, then everything.
export function levelOf(c){
 const live=id=>{const n=id&&state.notify?.[id];return n&&(!n.until||n.until>Date.now())?n.level:undefined}
 return live(c.id)??(c.thread?live(c.parent):undefined)??live(c.server)??(c.server?state.notify?.[0]?.level??'mentions':'all')
}
export const muted=c=>levelOf(c)==='none'
// A thread counts as unread only for people who have opened it.
export const unread=c=>c.kind!=='category'&&c.last>c.read&&!(c.thread&&!c.read)&&(!!c.mentions||!muted(c))
export const serverChannels=id=>[...state.channels.values()].filter(c=>c.server===id&&!c.thread)
export const threadsOf=id=>[...state.channels.values()].filter(c=>c.thread&&c.parent===id).sort((a,b)=>Math.max(b.last,b.id)-Math.max(a.last,a.id))
export const emojisHere=()=>server(state.server)?.emojis??[]
