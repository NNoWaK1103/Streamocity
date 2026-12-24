import {state} from './store.js'
export {P} from '../server/perms.js'
export const can=(thing,bit)=>!!thing&&(thing.perms&bit)===bit
export const server=id=>state.servers.find(s=>s.id===id)
export function roleColor(sid,user){
 const s=server(sid),m=s?.members.find(m=>m.id===user)
 return m&&s.roles.find(r=>r.color&&m.roles.includes(r.id))?.color
}
export function channelTitle(c){
 if(c.server||c.name)return c.name
 const others=c.recipients.filter(u=>u!==state.me)
 return others.map(u=>state.users.get(u)?.display??'Unknown user').join(', ')||'Just you'
}
// A thread counts as unread only for people who have opened it.
export const unread=c=>c.kind!=='category'&&c.last>c.read&&!(c.thread&&!c.read)
export const serverChannels=id=>[...state.channels.values()].filter(c=>c.server===id&&!c.thread)
export const threadsOf=id=>[...state.channels.values()].filter(c=>c.thread&&c.parent===id).sort((a,b)=>Math.max(b.last,b.id)-Math.max(a.last,a.id))
export const emojisHere=()=>server(state.server)?.emojis??[]
