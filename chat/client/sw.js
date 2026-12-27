// Shows notifications while the app is closed, and plays a film that is still arriving from a friend. All other requests go straight to the server.
self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('push',e=>{
 let d={};try{d=e.data.json()}catch{}
 e.waitUntil(self.registration.showNotification(d.title||'OpenStream Chat',{body:d.body||'You have a new message',tag:'c'+d.channel,renotify:true,icon:'/icon.png',data:{channel:d.channel}}))
})
self.addEventListener('notificationclick',e=>{
 e.notification.close();const channel=e.notification.data?.channel
 e.waitUntil((async()=>{const [page]=await self.clients.matchAll({type:'window',includeUncontrolled:true});if(page){page.postMessage({open:channel});return page.focus()}return self.clients.openWindow('/#/c/'+channel)})())
})
// The film's finished pieces are on disk (film.js puts them there). A piece that has not arrived yet is waited for.
const MB=1<<20,types=['video/mp4','video/webm','video/x-matroska']
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),m=/^\/film\/(\d+-[0-9a-f]{64}-(\d+))$/.exec(url.pathname)
 if(m&&url.origin===self.location.origin&&e.request.destination==='video')e.respondWith(film(e.request,m[1],+m[2],url.searchParams.get('type')))
})
async function film(request,print,size,type){
 const range=/^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range')??'bytes=0-'),start=+range?.[1]
 if(!range||start>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
 const step=Math.max(1,Math.ceil(size/256/MB))*MB,n=Math.floor(start/step),full=Math.min(step,size-n*step)
 for(const until=Date.now()+120000;Date.now()<until&&!request.signal.aborted;await new Promise(r=>setTimeout(r,250))){
  const f=await navigator.storage.getDirectory().then(d=>d.getDirectoryHandle('films')).then(d=>d.getDirectoryHandle(print)).then(d=>d.getFileHandle(String(n))).then(h=>h.getFile()).catch(()=>null)
  if(f?.size!==full)continue
  const end=Math.min(n*step+full-1,range[2]?+range[2]:Infinity)
  return new Response(f.slice(start-n*step,end-n*step+1),{status:206,headers:{'Content-Type':types.includes(type)?type:types[0],'Content-Range':`bytes ${start}-${end}/${size}`,'Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
 }
 return new Response(null,{status:503})
}
