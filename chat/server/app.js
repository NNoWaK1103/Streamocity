import http from 'node:http'
import {brotliCompressSync,constants} from 'node:zlib'
import {readFileSync,existsSync,readdirSync,mkdtempSync,rmSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import {join,extname} from 'node:path'
import {tmpdir} from 'node:os'
import {open} from './db.js'
import {permissions} from './perms.js'
import {auth as makeAuth} from './auth.js'
import {limiter} from './limits.js'
import {gateway} from './gateway.js'
import {build} from './api.js'
import {voice} from './voice.js'
import {files as attachments} from './files.js'
import {search} from './search.js'
import {keep} from './keep.js'
import {push} from './push.js'
import {notify} from './notify.js'
import {webhooks} from './webhooks.js'
import {account} from './account.js'
import {events} from './events.js'
import {polls} from './polls.js'
import {threads} from './threads.js'
import {social} from './social.js'
import {keys} from './keys.js'
import {Fail,need} from './errors.js'
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'}
const COOKIE='openstream_session'
export function createApp({beat,patience={request:60000,upload:30000},database=':memory:',origin,open:openSignup=false,trustProxy=false,publicDir,voice:voiceOptions,push:pushOptions,filesDir,maxFile,quota,log=console.error}={}){
 const db=open(database),perms=permissions(db),auth=makeAuth(db),limits=limiter()
 const allowed=origin?new URL(origin):undefined
 // On a public address a stranger could be first. The code is new at every start and useless once an account exists.
 const setupCode=origin?randomBytes(15).toString('base64url'):undefined
 const ctx=build({db,perms,auth,limits,config:{open:openSignup,setupCode}})
 const calls=voice(ctx,voiceOptions)
 ctx.gateway=gateway({db,perms,snapshot:ctx.snapshot,onMessage:(c,m)=>m?.type==='focus'?c.focused=m.data?.on===true:calls.onMessage(c,m),onOffline:calls.onOffline,beforeSync:calls.sweep,every:beat})
 social(ctx)
 ctx.raw=[] // Handlers that stream their own request or response body.
 const temporary=filesDir?undefined:mkdtempSync(join(tmpdir(),'openstream-chat-'))
 const uploads=attachments(ctx,{dir:filesDir??temporary,maxFile,quota,idle:patience.upload})
 search(ctx)
 keep(ctx)
 threads(ctx)
 polls(ctx)
 events(ctx)
 account(ctx)
 webhooks(ctx)
 keys(ctx)
 notify(ctx)
 const pushes=push(ctx,{log,...pushOptions})
 const files=new Map()
 if(publicDir&&existsSync(publicDir))for(const f of readdirSync(publicDir))if(types[extname(f)]){
  const body=readFileSync(join(publicDir,f)),type=types[extname(f)]
  files.set('/'+f,[type,body,/^(text|application|image.svg)/.test(type)?brotliCompressSync(body,{params:{[constants.BROTLI_PARAM_QUALITY]:9}}):undefined,'"'+createHash('sha256').update(body).digest('base64url').slice(0,24)+'"'])
 }
 // Without a configured origin only loopback names are served, which defeats DNS rebinding.
 const goodHost=req=>{const host=req.headers.host??'';return allowed?host===allowed.host:/^(localhost|127[.]0[.]0[.]1|\[::1\])(:\d+)?$/.test(host)}
 const secure=allowed?.protocol==='https:'
 const goodOrigin=req=>req.headers.origin===(secure?'https://':'http://')+req.headers.host
 const cookie=req=>(req.headers.cookie??'').split(/;\s*/).find(c=>c.startsWith(COOKIE+'='))?.slice(COOKIE.length+1)
 const address=req=>trustProxy&&req.headers['x-forwarded-for']?.split(',').at(-1).trim()||req.socket.remoteAddress
 const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Resource-Policy':'same-origin',
  'Permissions-Policy':'camera=(self),microphone=(self),display-capture=(self),geolocation=()',
  'Content-Security-Policy':"default-src 'self';img-src 'self' blob: data:;media-src 'self' blob:;style-src 'self' 'unsafe-inline';connect-src 'self';object-src 'none';base-uri 'none';frame-ancestors 'none';form-action 'self'",
  ...(secure?{'Strict-Transport-Security':'max-age=31536000'}:{})}
 async function json(req,max=65536){
  need((req.headers['content-type']??'').startsWith('application/json'),415,'Send JSON')
  const parts=[];let size=0
  for await(const c of req){size+=c.length;need(size<=max,413,'That is too large');parts.push(c)}
  try{const v=JSON.parse(Buffer.concat(parts));need(v&&typeof v==='object'&&!Array.isArray(v),400,'Bad request');return v}
  catch(e){throw e instanceof Fail?e:new Fail(400,'Bad request')}
 }
 ctx.json=json
 async function api(req,res,url){
  const session=auth.session(cookie(req)),change=!['GET','HEAD'].includes(req.method)
  // Programs calling a webhook have no page behind them. Its secret address is what counts.
  if(change&&!url.pathname.startsWith('/api/hooks/'))need(goodOrigin(req),403,'Request came from another site')
  const info={user:session?.user,session:session?.hash,ip:address(req),agent:req.headers['user-agent'],query:url.searchParams}
  for(const h of ctx.raw)if(await h(req,res,url,info))return
  const out=await ctx.handle(req.method,url.pathname,{...info,body:change&&(req.headers['content-length']>0||req.headers['transfer-encoding'])?await json(req):{}})
  const extra={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}
  if(out.token!==undefined)extra['Set-Cookie']=`${COOKIE}=${out.token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${out.token?2592000:0}${secure?'; Secure':''}`
  res.writeHead(out.status??200,extra).end(JSON.stringify(out.body??out))
 }
 const server=http.createServer(async(req,res)=>{
  for(const [k,v] of Object.entries(headers))res.setHeader(k,v)
  // An accepted upload sets req.upload and has its own rule in files.js.
  const late=setTimeout(()=>{if(!req.complete&&!req.upload)req.destroy()},patience.request);res.once('close',()=>clearTimeout(late))
  try{
   need(goodHost(req),421,'Unknown host')
   const url=new URL(req.url,'http://localhost')
   if(url.pathname.startsWith('/api/'))return await api(req,res,url)
   need(['GET','HEAD'].includes(req.method),405,'Method not allowed')
   const page=url.pathname==='/'||/^[/]invite[/][\w-]+$/.test(url.pathname)
   const file=files.get(page?'/index.html':url.pathname)
   need(file,404,'Not found')
   const h={'Content-Type':file[0],'Cache-Control':'no-cache',ETag:file[3],Vary:'Accept-Encoding'}
   // Unchanged files cost one small round trip instead of a download.
   if(req.headers['if-none-match']===file[3])return res.writeHead(304,h).end()
   const small=file[2]&&/\bbr\b/.test(req.headers['accept-encoding']??'')
   res.writeHead(200,{...h,...(small?{'Content-Encoding':'br'}:{})}).end(req.method==='HEAD'?undefined:small?file[2]:file[1])
  }catch(e){
   if(!(e instanceof Fail)&&!e.quiet&&!['ERR_STREAM_PREMATURE_CLOSE','ECONNRESET'].includes(e.code))log(e)
   if(res.headersSent)return res.destroy()
   // Drop the connection when a body was left unread.
   res.writeHead(e instanceof Fail?e.status:500,{'Content-Type':'application/json; charset=utf-8',...(req.complete?{}:{Connection:'close'})}).end(JSON.stringify({error:e instanceof Fail?e.message:'Something went wrong'}))
  }
 })
 // Node would limit the whole request, which cuts off big files on slow connections. Each request is timed above instead.
 server.requestTimeout=0;server.headersTimeout=30000
 server.on('upgrade',(req,socket,head)=>{
  socket.on('error',()=>socket.destroy())
  const session=req.url==='/gateway'&&goodHost(req)&&goodOrigin(req)?auth.session(cookie(req)):undefined
  if(!session)return socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n')
  if(ctx.gateway.connections(session.user).length>=20)return socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n')
  ctx.gateway.accept(req,socket,head,session)
 })
 return {server,ctx,db,setupCode:()=>db.get('select 1 from users')?undefined:setupCode,
  listen:(port=0,host='127.0.0.1')=>new Promise((ok,no)=>{server.once('error',no);server.listen(port,host,()=>ok(server.address().port))}),
  close:()=>new Promise(ok=>{ctx.closed=true;ctx.gateway.close();limits.stop();uploads.close();pushes.close();server.close(()=>{db.close();if(temporary)rmSync(temporary,{recursive:true,force:true});ok()});server.closeAllConnections()})}
}
