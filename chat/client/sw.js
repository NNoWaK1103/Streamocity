// Shows notifications while the app is closed. It stores nothing and handles no page requests.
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
