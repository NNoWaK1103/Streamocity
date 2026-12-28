import {createReadStream,createWriteStream,mkdirSync,readdirSync,statSync,unlinkSync} from 'node:fs'
import {open,rename,unlink} from 'node:fs/promises'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {pipeline} from 'node:stream/promises'
import {int,need} from './errors.js'
import {P} from './perms.js'
import {isPrivate} from './keys.js'
import {sniff as kind} from './sniff.js'
export const sniff=b=>kind(b.toString('latin1',0,16))
export function files(ctx,{dir,maxFile=25*1024*1024,quota=2*1024*1024*1024,idle=30000}){
 const {db,perms,limits}=ctx,path=id=>join(dir,id),busy=new Map()
 mkdirSync(dir,{recursive:true,mode:0o700})
 // Unfinished uploads do not outlive the server that was receiving them.
 for(const f of readdirSync(dir))if(f.endsWith('.part'))unlinkSync(join(dir,f))
 const erase=ids=>{for(const {id} of ids)unlink(path(id)).catch(()=>{})}
 ctx.eraseFiles=erase
 const stored=user=>db.get('select coalesce(sum(size),0) n from files where user_id=?',user).n
 // Checked again when an upload finishes, because others may have finished meanwhile. Save right after, without waiting.
 const room=(user,size)=>need(stored(user)+size<=quota,413,'You have used all of your upload space')
 async function receive(req,user,max){
  const claimed=Number(req.headers['content-length'])
  need(claimed>0,411,'The file is empty');need(claimed<=max,413,`Files can be at most ${Math.round(max/1048576)} MB`)
  need((busy.get(user)??0)<4,429,'Wait for your other uploads to finish')
  room(user,claimed)
  busy.set(user,(busy.get(user)??0)+1)
  // A slow connection may take as long as it needs, but one that stops sending gives its place back.
  let moved=true;req.upload=true;const watch=setInterval(()=>{if(!moved)req.destroy();moved=false},idle)
  const id=randomBytes(18).toString('base64url'),part=path(id+'.part');let size=0,head=Buffer.alloc(0)
  try{
   await pipeline(req,async function*(source){for await(const c of source){moved=true;size+=c.length;need(size<=max,413,'That file is too large');if(head.length<16)head=Buffer.concat([head,c.subarray(0,16)]);yield c}},createWriteStream(part,{mode:0o600}))
   need(size===claimed,400,'The upload was interrupted')
   await rename(part,path(id))
   room(user,size)
   return {id,size,type:sniff(head)}
  }catch(e){await unlink(part).catch(()=>{});await unlink(path(id)).catch(()=>{});throw e.code==='ERR_STREAM_PREMATURE_CLOSE'||e.code==='ECONNRESET'?Object.assign(e,{quiet:true}):e}
  finally{clearInterval(watch);const n=busy.get(user)-1;n?busy.set(user,n):busy.delete(user)}
 }
 // Files in direct messages arrive encrypted. Whatever a sender says about one is not kept.
 const hush=(channel,f)=>isPrivate(db.get('select kind from channels where id=?',channel)?.kind)?{...f,name:'file',type:'application/octet-stream',w:null,h:null}:f
 const save=(f,user,kind,name,channel,w,h)=>db.run('insert into files(id,user_id,kind,channel_id,name,type,size,width,height,created) values(?,?,?,?,?,?,?,?,?,?)',f.id,user,kind,channel,name,f.type,f.size,w,h,Date.now())
 const side=v=>{const n=Number(v);return Number.isInteger(n)&&n>0&&n<=20000?n:null}
 const clean=v=>{let n='file';try{n=decodeURIComponent(v??'file')}catch{}return n.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\]/g,'').trim().slice(-120)||'file'}
 // --- Uploads that continue after a lost connection. The size of the partial file is the truth about what arrived.
 const parts=new Map(),forget=(id,u)=>{parts.delete(id);u.req?.destroy();if(!u.file)unlink(path(id+'.part')).catch(()=>{})}
 const part=(user,id)=>{const u=parts.get(id);need(u?.user===user,404,'That upload has expired. Add the file again.');u.at=Date.now();return u}
 ctx.route('POST','/channels/:channel/uploads',({user,p,body})=>{
  limits.take('upload:'+user,30,60);perms.needChannel(user,p.channel,P.VIEW|P.SEND|P.ATTACH)
  const size=int(body.size,'Size'),mine=[...parts.values()].filter(u=>u.user===user&&!u.file);need(size>0,400,'The file is empty');need(size<=maxFile,413,`Files can be at most ${Math.round(maxFile/1048576)} MB`)
  need(mine.length<20,429,'Wait for your other uploads to finish')
  need(db.get('select coalesce(sum(size),0) n from files where user_id=?',user).n+mine.reduce((n,u)=>n+u.size,0)+size<=quota,413,'You have used all of your upload space')
  const id=randomBytes(18).toString('base64url');parts.set(id,{user,channel:Number(p.channel),size,have:0,name:clean(encodeURIComponent(String(body.name??'file').slice(0,300).toWellFormed())),w:side(body.width),h:side(body.height),at:Date.now()});return {status:201,body:{id}}
 })
 ctx.route('GET','/uploads/:upload',({user,p})=>{const u=part(user,p.upload);return {body:{have:u.have,file:u.file}}})
 ctx.route('DELETE','/uploads/:upload',({user,p})=>{const u=part(user,p.upload);if(!u.file)forget(p.upload,u);return {body:{}}})
 async function resume(req,user,id,from){
  const u=part(user,id)
  // The previous request may still be waiting on a dead connection.
  while(u.req){u.req.destroy();await u.done}
  if(u.file)return u;need(parts.get(id)===u,404,'That upload has expired. Add the file again.');need(from===u.have,409,'Ask where to continue')
  const claimed=Number(req.headers['content-length']);need(claimed>0&&u.have+claimed<=u.size,400,'That is more than the file holds')
  let moved=true,free;u.req=req;u.done=new Promise(r=>free=r);req.upload=true
  const watch=setInterval(()=>{if(!moved)req.destroy();moved=false},idle),to=createWriteStream(path(id+'.part'),{flags:u.have?'r+':'w',start:u.have,mode:0o600})
  try{
   try{await pipeline(req,async function*(source){for await(const c of source){moved=true;u.at=Date.now();yield c}},to)}
   finally{if(!to.closed)await once(to,'close').catch(()=>{});try{u.have=statSync(path(id+'.part')).size}catch{u.have=0}}
   if(u.have===u.size&&parts.get(id)===u){
    perms.needChannel(user,u.channel,P.VIEW|P.SEND|P.ATTACH)
    const f=await open(path(id+'.part')),head=Buffer.alloc(16);let type;try{type=sniff(head.subarray(0,(await f.read(head,0,16,0)).bytesRead))}finally{await f.close()}
    await rename(path(id+'.part'),path(id));try{room(user,u.size)}catch(e){parts.delete(id);erase([{id}]);throw e}const kept=hush(u.channel,{name:u.name,type,w:u.w,h:u.h});save({id,size:u.size,type:kept.type},user,'attachment',kept.name,u.channel,kept.w,kept.h);u.file={id,name:kept.name,type:kept.type,size:u.size,width:kept.w,height:kept.h}
   }
   return u
  }finally{clearInterval(watch);u.req=null;free()}
 }
 const reply=(res,status,body)=>res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(body))
 async function picture(req,user){const f=await receive(req,user,1024*1024);if(!['image/png','image/jpeg','image/webp','image/gif'].includes(f.type)){erase([f]);need(false,400,'Choose a PNG, JPEG, WebP or GIF picture')}return f}
 ctx.raw.push(async(req,res,url,info)=>{
  const p=url.pathname;let m
  if(req.method==='POST'&&(m=/^\/api\/channels\/(\d{1,16})\/files$/.exec(p))){
   need(info.user,401,'Sign in to continue');limits.take('upload:'+info.user,30,60)
   const channel=+m[1];perms.needChannel(info.user,channel,P.VIEW|P.SEND|P.ATTACH)
   const got=await receive(req,info.user,maxFile),f=hush(channel,{...got,name:clean(req.headers['x-file-name']),w:side(req.headers['x-width']),h:side(req.headers['x-height'])})
   save(f,info.user,'attachment',f.name,channel,f.w,f.h);reply(res,201,{file:{id:f.id,name:f.name,type:f.type,size:f.size,width:f.w,height:f.h}});return true
  }
  if(req.method==='PUT'&&(m=/^\/api\/uploads\/([\w-]{24})$/.exec(p))){
   need(info.user,401,'Sign in to continue');limits.take('part:'+info.user,120,60)
   const u=await resume(req,info.user,m[1],Number(url.searchParams.get('from')));reply(res,200,{have:u.have,file:u.file});return true
  }
  if(req.method==='PUT'&&p==='/api/me/avatar'){
   need(info.user,401,'Sign in to continue');limits.take('avatar:'+info.user,10,600)
   const f=await picture(req,info.user),old=db.all("select id from files where user_id=? and kind='avatar'",info.user)
   db.tx(()=>{db.run("delete from files where user_id=? and kind='avatar'",info.user);save(f,info.user,'avatar','avatar',null,null,null);db.run('update users set avatar=? where id=?',f.id,info.user)});erase(old)
   const now=ctx.getUser(info.user);ctx.gateway.toUsers([info.user,...ctx.gateway.peersOf(info.user)],'user',now);reply(res,200,{user:now});return true
  }
  if(req.method==='PUT'&&(m=/^\/api\/servers\/(\d{1,16})\/icon$/.exec(p))){
   need(info.user,401,'Sign in to continue');const sid=+m[1];perms.needServer(info.user,sid,P.MANAGE_SERVER);limits.take('avatar:'+info.user,10,600)
   const f=await picture(req,info.user),old=db.get('select icon id from servers where id=?',sid)
   db.tx(()=>{if(old?.id)db.run('delete from files where id=?',old.id);save(f,info.user,'icon','icon',null,null,null);db.run('update servers set icon=? where id=?',f.id,sid)});if(old?.id)erase([old])
   ctx.joined(sid);reply(res,200,{});return true
  }
  if(req.method==='POST'&&(m=/^\/api\/servers\/(\d{1,16})\/emojis$/.exec(p))){
   need(info.user,401,'Sign in to continue');const sid=+m[1],name=String(req.headers['x-name']??'').toLowerCase()
   perms.needServer(info.user,sid,P.MANAGE_SERVER);limits.take('emoji:'+info.user,30,600)
   need(/^[a-z0-9_]{2,32}$/.test(name),400,'Names use 2 to 32 letters, numbers or underscores')
   const free=()=>{need(db.get('select count(*) n from emojis where server_id=?',sid).n<100,400,'A server can have at most 100 emoji');need(!db.get('select 1 from emojis where server_id=? and name=?',sid,name),409,'That name is taken')}
   free();const f=await picture(req,info.user)
   try{db.tx(()=>{free();save(f,info.user,'emoji',name,null,null,null);db.run('insert into emojis values(?,?,?,?)',db.id(),sid,name,f.id)})}catch(e){erase([f]);throw e}
   perms.clear();ctx.joined(sid);reply(res,201,{});return true
  }
  if(req.method==='POST'&&(m=/^\/api\/servers\/(\d{1,16})\/sounds$/.exec(p))){
   need(info.user,401,'Sign in to continue');const sid=+m[1],name=clean(req.headers['x-file-name']).slice(0,32);perms.needServer(info.user,sid,P.MANAGE_SERVER);limits.take('emoji:'+info.user,30,600)
   const free=()=>need(db.get('select count(*) n from sounds where server_id=?',sid).n<48,400,'A server can have at most 48 sounds')
   free();const f=await receive(req,info.user,1048576)
   try{need(/^audio\/|^video\/webm$/.test(f.type),400,'Choose an MP3, WAV, OGG, M4A or WebM sound');db.tx(()=>{free();save(f,info.user,'sound',name,null,null,null);db.run('insert into sounds values(?,?,?,?)',db.id(),sid,name,f.id)})}catch(e){erase([f]);throw e}
   perms.clear();ctx.joined(sid);reply(res,201,{});return true
  }
  if(['GET','HEAD'].includes(req.method)&&(m=/^\/api\/files\/([\w-]{24})$/.exec(p))){
   need(info.user,401,'Sign in to continue')
   const f=db.get('select * from files where id=?',m[1])
   need(f&&(f.kind!=='attachment'||(f.message_id?perms.channel(info.user,f.channel_id)&P.VIEW:f.user_id===info.user)),404,'File not found')
   let size;try{size=statSync(path(f.id)).size}catch{need(false,404,'File not found')}
   const inline=f.type!=='application/octet-stream'&&!url.searchParams.has('download')
   const h={'Content-Type':f.type,'Cache-Control':'private, max-age=31536000, immutable','Accept-Ranges':'bytes','Content-Security-Policy':"default-src 'none'; sandbox",'Content-Disposition':`${inline?'inline':'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16))}`}
   const r=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range??'');let from=0,to=size-1,status=200
   if(r&&(r[1]||r[2])){
    if(r[1]){from=+r[1];if(r[2])to=Math.min(to,+r[2])}else from=Math.max(0,size-r[2])
    if(from>to||from>=size){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return true}
    status=206;h['Content-Range']=`bytes ${from}-${to}/${size}`
   }
   res.writeHead(status,{...h,'Content-Length':to-from+1})
   if(req.method==='HEAD')res.end();else await pipeline(createReadStream(path(f.id),{start:from,end:to}),res).catch(()=>{})
   return true
  }
 })
 ctx.extend.push((_,out)=>{for(const s of out.servers)s.emojis=perms.memo('emojis'+s.id,()=>db.all('select name,file_id file from emojis where server_id=? order by name',s.id));for(const s of out.servers)s.sounds=perms.memo('sounds'+s.id,()=>db.all('select id,name,file_id file from sounds where server_id=? order by name,id',s.id));return {}})
 // --- Attachments belong to one message in the channel they were uploaded to
 ctx.beforePost.push((user,channel,body,bits)=>{
  if(body.files===undefined)return
  need(Array.isArray(body.files)&&body.files.length<=10&&body.files.every(f=>typeof f==='string'),400,'Attach at most 10 files')
  body.files=[...new Set(body.files)]
  if(!body.files.length)return
  need(bits&P.ATTACH,403,'You cannot attach files here')
  for(const f of body.files)need(db.get("select 1 from files where id=? and user_id=? and channel_id=? and message_id is null and kind='attachment'",f,user,channel),400,'An attachment is no longer available. Add it again.')
 })
 ctx.onPost.push((_,__,id,body)=>{(body.files??[]).forEach((f,i)=>db.run('update files set message_id=?,position=? where id=?',id,i,f))})
 ctx.decorate.push(list=>{
  const by=new Map(list.map(m=>[m.id,m]))
  for(const f of db.all('select id,message_id,name,type,size,width,height from files where message_id in(select value from json_each(?)) order by position',JSON.stringify([...by.keys()]))){const {message_id,...rest}=f;(by.get(message_id).files??=[]).push(rest)}
 })
 ctx.route('DELETE','/servers/:server/emojis/:emoji',({user,p})=>{
  perms.needServer(user,p.server,P.MANAGE_SERVER)
  const e=db.get('select * from emojis where server_id=? and name=?',p.server,p.emoji);need(e,404,'Emoji not found')
  db.run('delete from emojis where id=?',e.id);drop('id=?',e.file_id);perms.clear();ctx.joined(p.server);return {body:{}}
 })
 ctx.route('DELETE','/servers/:server/sounds/:sound',({user,p})=>{
  perms.needServer(user,p.server,P.MANAGE_SERVER)
  const x=db.get('select * from sounds where server_id=? and id=?',p.server,Number(p.sound)||0);need(x,404,'Sound not found')
  db.run('delete from sounds where id=?',x.id);drop('id=?',x.file_id);perms.clear();ctx.joined(p.server);return {body:{}}
 })
 const drop=(where,...a)=>{const old=db.all('select id from files where '+where,...a);db.run('delete from files where '+where,...a);erase(old)}
 ctx.onMessageDelete.push(id=>drop('message_id=?',id))
 ctx.onChannelDelete.push(id=>drop('channel_id=?',id))
 ctx.onServerDelete.push(id=>{drop('channel_id in(select id from channels where server_id=?)',id);drop('id=(select icon from servers where id=?)',id);drop('id in(select file_id from emojis where server_id=?)',id);drop('id in(select file_id from sounds where server_id=?)',id)})
 const tidy=()=>{for(const [id,u] of parts)if(Date.now()-u.at>3600000)forget(id,u);drop("kind='attachment' and message_id is null and created<?",Date.now()-86400000)}
 tidy();const timer=setInterval(tidy,3600000);timer.unref()
 return {close:()=>clearInterval(timer)}
}
