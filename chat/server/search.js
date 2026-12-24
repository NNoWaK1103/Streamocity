import {need,text,int} from './errors.js'
import {P} from './perms.js'
export function search(ctx){
 const {db,perms,route,limits}=ctx
 function find(user,channels,query){
  limits.take('search:'+user,20,20)
  let q=text(query.get('q')??'','Search',{min:0,max:200}),from,files=false
  q=q.replace(/(^|\s)from:@?([\w.]+)/gi,(_,a,n)=>{from=n;return a}).replace(/(^|\s)has:file\b/gi,(_,a)=>{files=true;return a})
  // Every word becomes a quoted prefix, so search syntax in the text has no effect.
  const words=(q.match(/[\p{L}\p{N}]+/gu)??[]).slice(0,12).map(w=>`"${w}"*`)
  need(words.length||from||files,400,'Type something to search for')
  const before=query.has('before')?int(Number(query.get('before')),'Before'):Number.MAX_SAFE_INTEGER,where=['m.id<?','m.channel_id in(select value from json_each(?))'],args=[before,JSON.stringify(channels)]
  if(words.length){where.push('m.id in(select rowid from messages_fts where messages_fts match ?)');args.push(words.join(' '))}
  if(from){where.push('m.author_id=(select id from users where username=?)');args.push(from)}
  if(files)where.push('exists(select 1 from files f where f.message_id=m.id)')
  const rows=db.all(`select m.* from messages m where ${where.join(' and ')} order by m.id desc limit 26`,...args),messages=ctx.hydrate(rows.slice(0,25),user)
  return {body:{messages,users:ctx.authors(messages),more:rows.length>25}}
 }
 // Everything that mentioned you and that you may still see, newest first.
 route('GET','/mentions',({user,query})=>{
  limits.take('search:'+user,20,20)
  let before=query.has('before')?int(Number(query.get('before')),'Before'):Number.MAX_SAFE_INTEGER;const found=[],seen=new Map(),visible=c=>{if(!seen.has(c))seen.set(c,!!(perms.channel(user,c)&P.VIEW));return seen.get(c)}
  // Mentions in channels that are now closed to you are skipped, so look a little further than one page.
  for(let round=0;round<5&&found.length<26;round++){
   const rows=db.all('select message_id id,channel_id channel from mentions where user_id=? and message_id<? order by message_id desc limit 200',user,before);if(!rows.length)break
   before=rows.at(-1).id;found.push(...rows.filter(r=>visible(r.channel)).map(r=>r.id))
  }
  const messages=ctx.hydrate(db.all('select * from messages where id in(select value from json_each(?)) order by id desc',JSON.stringify(found.slice(0,25))),user)
  return {body:{messages,users:ctx.authors(messages),more:found.length>25}}
 })
 route('GET','/servers/:server/search',({user,p,query})=>{
  perms.needServer(user,p.server,0)
  return find(user,db.all('select id from channels where server_id=?',p.server).map(c=>c.id).filter(c=>perms.channel(user,c)&P.VIEW),query)
 })
 route('GET','/channels/:channel/search',({user,p,query})=>{perms.needChannel(user,p.channel);return find(user,[p.channel],query)})
}
