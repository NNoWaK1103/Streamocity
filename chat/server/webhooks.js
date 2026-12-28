import {createHash,randomBytes} from 'node:crypto'
import {need,text,int} from './errors.js'
import {P} from './perms.js'
const digest=t=>createHash('sha256').update(t).digest('base64url'),line=(s,n=200)=>[...String(s??'').replace(/\s+/g,' ').trim()].slice(0,n).join('')
// The GitHub events people usually want to see. Anything else is accepted and ignored.
export function github(event,d){
 const repo=line(d.repository?.full_name,120),who=line(d.sender?.login,60),url=v=>/^https:\/\/[^\s]{1,500}$/.test(v)?v:''
 if(event==='ping')return `GitHub is connected to ${repo||'this channel'}`
 if(event==='push'){
  const list=Array.isArray(d.commits)?d.commits:[],branch=line(String(d.ref??'').replace(/^refs\/(heads|tags)\//,''),100);if(!list.length)return
  return [`**${who}** pushed ${list.length} ${list.length===1?'commit':'commits'} to ${branch} in ${repo}`,...list.slice(0,5).map(c=>'> '+line(String(c?.message??'').split('\n')[0],120)),...(list.length>5?[`> and ${list.length-5} more`]:[]),url(d.compare)].filter(Boolean).join('\n')
 }
 const item=(kind,x,done)=>[`**${who}** ${done} ${kind} #${int(x?.number??0,'Number')} in ${repo}: ${line(x?.title)}`,url(x?.html_url)].filter(Boolean).join('\n')
 if(event==='pull_request'&&['opened','reopened','closed'].includes(d.action))return item('pull request',d.pull_request,d.pull_request?.merged?'merged':d.action)
 if(event==='issues'&&['opened','reopened','closed'].includes(d.action))return item('issue',d.issue,d.action)
 if(event==='release'&&d.action==='published')return [`**${who}** released ${line(d.release?.name||d.release?.tag_name,120)} in ${repo}`,url(d.release?.html_url)].filter(Boolean).join('\n')
 if(event==='workflow_run'&&d.action==='completed'&&d.workflow_run?.conclusion==='failure')return [`${line(d.workflow_run.name,100)} failed on ${line(d.workflow_run.head_branch,100)} in ${repo}`,url(d.workflow_run.html_url)].filter(Boolean).join('\n')
}
export function webhooks(ctx){
 const {db,route,limits,perms}=ctx
 const mayManage=(user,channel)=>{const c=db.get('select id,server_id,kind,thread_of from channels where id=?',channel);perms.needChannel(user,channel,P.VIEW|P.MANAGE_CHANNELS);need(c.server_id&&c.kind==='text'&&!c.thread_of,400,'Webhooks are for text channels');return c}
 const issue=id=>{const token=randomBytes(32).toString('base64url');db.run('update webhooks set hash=? where user_id=?',digest(token),id);return `/api/hooks/${id}/${token}`}
 route('GET','/channels/:channel/webhooks',({user,p})=>{mayManage(user,p.channel);return {body:{webhooks:db.all('select w.user_id id,u.display name,m.display "by",w.used from webhooks w join users u on u.id=w.user_id join users m on m.id=w.created_by where channel_id=? order by w.user_id',p.channel)}}})
 route('POST','/channels/:channel/webhooks',({user,p,body})=>{
  const c=mayManage(user,p.channel),name=text(body.name,'Name',{max:32});limits.take('webhook:'+user,20,3600)
  need(db.get('select count(*) n from webhooks where channel_id=?',c.id).n<10,400,'This channel already has 10 webhooks')
  const id=db.id()
  // Messages need an author. This one has no password, and a name nobody can register.
  const path=db.tx(()=>{db.run("insert into users(id,username,display,password,color,created) values(?,?,?,'webhook',?,?)",id,'hook:'+id.toString(36),name,id%8,Date.now());db.run("insert into webhooks values(?,?,?,'',0)",id,c.id,user);return issue(id)})
  ctx.audit(c.server_id,user,'added webhook',name);return {status:201,body:{id,path}}
 })
 route('DELETE','/webhooks/:webhook',({user,p})=>{
  const w=db.get('select user_id id,channel_id channel from webhooks where user_id=?',int(Number(p.webhook),'Webhook'));need(w,404,'Webhook not found');const c=mayManage(user,w.channel)
  db.run('delete from webhooks where user_id=?',w.id);ctx.audit(c.server_id,user,'removed webhook',ctx.getUser(w.id).display);return {body:{}}
 })
 // Whoever made a webhook knows its secret address, so it goes when they leave the server, however that happens.
 ctx.onLeave.push((user,server)=>{if(server)db.run('delete from webhooks where created_by=? and channel_id in(select id from channels where server_id=?)',user,server)})
 // Called by other programs. The address itself is the key, so no cookie counts here and no page is involved.
 ctx.raw.push(async(req,res,url,{ip})=>{
  const m=/^\/api\/hooks\/(\d{1,16})\/([\w-]{43})(\/github)?$/.exec(url.pathname);if(!m)return false
  need(req.method==='POST',405,'Send a POST request');limits.take('hook-ip:'+ip,120,60)
  const w=db.get('select user_id id,channel_id channel from webhooks where user_id=? and hash=?',+m[1],digest(m[2]));need(w,404,'Webhook not found')
  limits.take('hook:'+w.id,30,60)
  const body=await ctx.json(req,m[3]?2097152:65536),content=m[3]?github(req.headers['x-github-event'],body):body.content??body.text
  if(content!==undefined||!m[3]){
   // It may have been removed while the body arrived.
   need(db.get('select 1 from webhooks where user_id=? and hash=?',w.id,digest(m[2])),404,'Webhook not found')
   ctx.post(w.id,w.channel,{content},P.VIEW|P.SEND|P.MANAGE_MESSAGES);db.run('update webhooks set used=? where user_id=?',Date.now(),w.id)
  }
  res.writeHead(204).end();return true
 })
}
