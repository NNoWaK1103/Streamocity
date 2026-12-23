// Performance test launcher. Starts the normal server and client in a separate
// browser profile, then records GPU load for each named phase. No dependencies.
import {spawn} from 'node:child_process'
import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createInterface} from 'node:readline'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const FIELDS=['power.draw','utilization.gpu','utilization.encoder','utilization.decoder','memory.used']
const KEYS=['watts','gpuPercent','encoderPercent','decoderPercent','memoryMB']

// Unsupported nvidia-smi fields read as "[N/A]". Keep them missing, never zero.
export function parseNvidia(line){
 const cells=line.split(',').map(s=>s.trim())
 if(cells.length!==KEYS.length)return
 const row={}
 cells.forEach((cell,i)=>{if(/^\d+(\.\d+)?$/.test(cell))row[KEYS[i]]=Number(cell)})
 return Object.keys(row).length?row:undefined
}
export function median(values){
 const a=values.filter(Number.isFinite).sort((x,y)=>x-y),i=Math.floor(a.length/2)
 return a.length?Math.round((a[i]+a[a.length-1-i])*50)/100:undefined
}
// Drop the first seconds of a phase while the GPU settles into the new load.
export function summarizePhases(phases,settleMs=5000){
 return phases.map(({name,samples})=>{
  const start=samples[0]?.ms??0,rows=samples.filter(s=>s.ms-start>=settleMs)
  const out={phase:name,samples:rows.length}
  for(const key of KEYS){const m=median(rows.map(r=>r[key]));if(m!==undefined)out[key]=m}
  return out
 })
}
export function browserFlags(platform,plain=false){
 const flags=['--no-first-run','--no-default-browser-check']
 if(plain)return flags
 // Stable Chromium leaves WebRTC AV1 hardware encoding off on Windows.
 if(platform==='win32')return [...flags,'--enable-features=WebRtcAV1HWEncode']
 return [...flags,'--ignore-gpu-blocklist','--use-angle=vulkan','--enable-features=Vulkan,AcceleratedVideoEncoder,VaapiIgnoreDriverChecks']
}
export function findBrowser(platform,env,exists=existsSync){
 if(env.LAB_BROWSER)return exists(env.LAB_BROWSER)?env.LAB_BROWSER:undefined
 if(platform==='win32'){
  const roots=[env.ProgramFiles,env['ProgramFiles(x86)'],env.LOCALAPPDATA].filter(Boolean)
  const apps=['Google\\Chrome\\Application\\chrome.exe','Microsoft\\Edge\\Application\\msedge.exe']
  return apps.flatMap(app=>roots.map(root=>root+'\\'+app)).find(p=>exists(p))
 }
 const names=['google-chrome','google-chrome-stable','chromium','chromium-browser','microsoft-edge']
 return names.flatMap(n=>(env.PATH||'').split(':').filter(Boolean).map(d=>join(d,n))).find(p=>exists(p))
}

function watchNvidia(add){
 return new Promise(done=>{
  const p=spawn('nvidia-smi',['--query-gpu='+FIELDS.join(','),'--format=csv,noheader,nounits','--id=0','-lms','1000'],{stdio:['ignore','pipe','ignore'],windowsHide:true})
  let started=false
  const limit=setTimeout(()=>{if(!started){p.kill();done()}},5000)
  p.on('error',()=>{clearTimeout(limit);done()})
  p.on('exit',()=>{clearTimeout(limit);done()})
  createInterface({input:p.stdout}).on('line',line=>{
   const row=parseNvidia(line)
   if(!row)return
   add(row)
   if(!started){started=true;clearTimeout(limit);done({name:'NVIDIA GPU 0 (nvidia-smi)',stop:()=>p.kill()})}
  })
 })
}
function watchLinux(add){
 const root='/sys/class/drm'
 const number=file=>{try{const n=Number(readFileSync(file,'utf8'));return Number.isFinite(n)?n:undefined}catch{}}
 let cards=[]
 try{cards=readdirSync(root).filter(n=>/^card\d+$/.test(n)).map(n=>join(root,n,'device'))}catch{}
 const card=cards.find(d=>number(join(d,'gpu_busy_percent'))!==undefined)
 if(!card)return
 let power
 try{
  for(const h of readdirSync(join(card,'hwmon')))for(const f of ['power1_average','power1_input']){
   const file=join(card,'hwmon',h,f)
   if(!power&&number(file)!==undefined)power=file
  }
 }catch{}
 const timer=setInterval(()=>{
  const row={gpuPercent:number(join(card,'gpu_busy_percent'))},watts=power&&number(power)
  if(watts!==undefined)row.watts=watts/1e6
  add(row)
 },1000)
 return {name:'Linux GPU sensors (integrated GPUs may report whole-chip power)',stop:()=>clearInterval(timer)}
}

async function main(){
 const plain=process.argv.includes('--plain'),port=process.env.PORT||'4780'
 const env={...process.env,HOST:'127.0.0.1',PORT:port};delete env.ORIGIN
 const browser=findBrowser(process.platform,process.env)
 if(!browser){console.error('Chrome or Edge was not found. Set LAB_BROWSER to the full path of its program file.');process.exitCode=1;return}
 const server=spawn(process.execPath,['host.cjs'],{env,stdio:['ignore','pipe','inherit']})
 const up=await new Promise(done=>{server.stdout.once('data',()=>done(true));server.once('exit',()=>done(false));server.once('error',()=>done(false))})
 if(!up){console.error('The server did not start. Close any other OpenStream server and try again.');process.exitCode=1;return}
 const phases=[]
 const add=row=>phases.at(-1)?.samples.push({ms:Math.round(performance.now()),...row})
 const gpu=await watchNvidia(add)||(process.platform==='linux'?watchLinux(add):undefined)
 // A separate profile guarantees a new browser process, so the flags apply.
 const profile=resolve('.runtime',plain?'lab-profile-plain':'lab-profile')
 mkdirSync(profile,{recursive:true})
 const app=spawn(browser,['--user-data-dir='+profile,...browserFlags(process.platform,plain),'http://127.0.0.1:'+port+'/'],{stdio:'ignore'})
 app.on('error',e=>console.error('Browser failed to start: '+e.code))
 console.log('\nOpenStream performance test · '+(plain?'normal browser settings':'hardware encoding flags on'))
 console.log('GPU readings: '+(gpu?.name||'unavailable. Session stats in the app still work.'))
 console.log('\nType a name for each phase and press Enter, for example: idle, rtx-off, rtx-on.')
 console.log('Hold each phase for about 60 seconds. Press Enter on an empty line to finish.\n')
 const input=createInterface({input:process.stdin,output:process.stdout,prompt:'phase> '})
 input.prompt()
 input.on('SIGINT',()=>input.close())
 for await(const line of input){
  const name=line.trim().replace(/[^\w .-]/g,'').slice(0,40)
  if(!name)break
  phases.push({name,samples:[]});console.log('Recording '+name);input.prompt()
 }
 input.close();gpu?.stop();app.kill();server.kill()
 if(!phases.length)return
 const summary=summarizePhases(phases)
 console.table(summary)
 mkdirSync('lab-results',{recursive:true})
 const file=join('lab-results','OpenStream-gpu-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json')
 writeFileSync(file,JSON.stringify({source:gpu?.name??null,hardwareFlags:!plain,platform:process.platform,summary,phases},null,1))
 console.log('Saved '+file)
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main()
