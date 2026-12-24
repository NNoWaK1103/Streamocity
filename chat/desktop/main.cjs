const {app,BrowserWindow,Menu,desktopCapturer,ipcMain,session,shell}=require('electron')
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs'),{join}=require('node:path'),{pathToFileURL}=require('node:url')
const address=require('./address.cjs')
app.setAppUserModelId('app.openstream.chat')
if(!app.requestSingleInstanceLock())app.quit()
const page=n=>pathToFileURL(join(__dirname,n)).href
const config=()=>join(app.getPath('userData'),'server.json')
let win,origin=''
const load=()=>{try{return address(JSON.parse(readFileSync(config(),'utf8')).server).origin}catch{return ''}}
const store=server=>{mkdirSync(app.getPath('userData'),{recursive:true});writeFileSync(config(),JSON.stringify({server}))}
const same=url=>{try{return !!origin&&new URL(url).origin===origin}catch{return false}}
const setup=()=>{origin='';return win.loadFile('setup.html')}
async function visit(path='/'){await win.loadURL(origin+path).catch(e=>{if(e.code!=='ERR_ABORTED')return win.loadFile('setup.html',{query:{error:'Cannot reach '+origin,server:origin}})})}
// The page never receives Node access. It may use only these permissions, and only on the chosen server.
function guard(ses){
 const allowed=new Set(['media','display-capture','notifications','fullscreen','clipboard-sanitized-write','speaker-selection'])
 ses.setPermissionRequestHandler((_,permission,done,details)=>done(allowed.has(permission)&&same(details.requestingUrl)))
 ses.setPermissionCheckHandler((_,permission,from)=>allowed.has(permission)&&same(from))
 ses.setDisplayMediaRequestHandler(async(request,done)=>{
  if(!same(request.securityOrigin)||!request.userGesture&&!process.env.OPENSTREAM_TEST)return done({})
  const pick=await choose(request.audioRequested).catch(()=>null)
  // Whole-system sound can be captured on Windows only.
  done(pick?{video:pick.source,...(pick.audio&&process.platform==='win32'?{audio:'loopback'}:{})}:{})
 })
}
// The system sometimes reports nothing for a moment, so an empty answer is worth asking again.
async function look(){
 for(let i=0;;i++){
  const list=desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:320,height:180}}),late=new Promise(r=>setTimeout(r,8000,[]))
  const found=await Promise.race([list.catch(()=>[]),late])
  if(found.length||i===4)return found
  await new Promise(r=>setTimeout(r,300))
 }
}
async function choose(audio){
 // The window opens first, because listing every screen can take seconds on a slow computer.
 let sources=[]
 return new Promise(ok=>{
  const w=new BrowserWindow({parent:win,modal:true,width:760,height:560,title:'Choose what to share',backgroundColor:'#111a29',autoHideMenuBar:true,webPreferences:{preload:join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true}})
  let answer=null
  const mine=e=>e.sender===w.webContents&&e.senderFrame.url.startsWith(page('picker.html'))
  ipcMain.handle('sources',async e=>{if(!mine(e))return null;sources=await look();return {audio:audio&&process.platform==='win32',list:sources.map(s=>({id:s.id,name:s.name,image:s.thumbnail.isEmpty()?'':s.thumbnail.toDataURL()}))}})
  ipcMain.handle('pick',(e,id,sound)=>{if(!mine(e))return;const source=sources.find(s=>s.id===id);answer=source?{source,audio:!!sound}:null;w.close()})
  w.on('closed',()=>{ipcMain.removeHandler('sources');ipcMain.removeHandler('pick');ok(answer)})
  w.loadFile('picker.html')
 })
}
ipcMain.handle('connect',async(e,value)=>{
 if(!e.senderFrame.url.startsWith(page('setup.html')))return 'Not allowed'
 try{const a=address(value);origin=a.origin;store(origin);setImmediate(()=>visit(a.path));return ''}catch(x){return x.message}
})
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}})
app.on('web-contents-created',(_,c)=>{
 const outside=url=>{if(/^https?:\/\//.test(url))shell.openExternal(url)}
 c.setWindowOpenHandler(({url})=>{outside(url);return {action:'deny'}})
 c.on('will-navigate',(e,url)=>{if(!same(url)&&url!==page('setup.html')){e.preventDefault();outside(url)}})
 c.on('will-attach-webview',e=>e.preventDefault())
})
app.whenReady().then(()=>{
 guard(session.defaultSession)
 win=new BrowserWindow({width:1280,height:820,minWidth:380,minHeight:480,backgroundColor:'#0a111d',title:'OpenStream Chat',icon:join(__dirname,'icon.png'),autoHideMenuBar:true,webPreferences:{preload:join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
 Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'App',submenu:[{label:'Change server…',click:setup},{role:'reload'},{role:'quit'}]},{role:'editMenu'},{label:'View',submenu:[{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]}]))
 origin=load();origin?visit():setup()
})
app.on('window-all-closed',()=>app.quit())
