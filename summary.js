const missing='—'
const numbers=values=>values.filter(Number.isFinite)
function median(values){
 const a=numbers(values).sort((a,b)=>a-b),i=Math.floor(a.length/2)
 return a.length?Math.round((a[i]+a[a.length-1-i])*5)/10:missing
}
function change(values){
 let last,total=0,seen=false
 for(const n of numbers(values)){
  if(last!==undefined&&n>=last){total+=n-last;seen=true}
  last=n
 }
 return seen?total:missing
}
export function summarize(log){
 const rows=log?.samples
 if(!['sender','viewer'].includes(log?.role)||!['0.7','0.8','0.9.1'].includes(log.version)||
    !Array.isArray(rows)||rows.some(r=>!Number.isFinite(r?.ms)||!Array.isArray(r.video)))throw Error()
 const visible=rows.filter(r=>!r.hidden)
 const single=rows.every(r=>r.video.length<=1)
 const video=single?visible.map(r=>r.video[0]).filter(Boolean):[]
 const counters=single?rows.map(r=>r.video[0]).filter(Boolean):[]
 const last=video.findLast(v=>Number.isFinite(v.width)&&Number.isFinite(v.height))
 const latest=video.at(-1),shown=visible.findLast(r=>Number.isFinite(r.shownWidth)&&Number.isFinite(r.shownHeight))
 const rate=key=>median(video.map(v=>v[key]))
 const values=key=>median(visible.map(r=>r[key]))
 const hidden=rows.filter(r=>r.hidden).length
 const audio=log.session?.audio
 return {
  'Role':log.role==='sender'?'Sender':'Viewer',
  'Version':log.version,
  'Outcome':({left:'Left room',stopped:'Capture stopped',cancelled:'Cancelled',capture:'Capture error',file:'Invalid file',route:'No route',failed:'Connection failed',closed:'Disconnected',room:'Room unavailable',resized:'Resize'})[log.session?.end?.reason]||missing,
  'Samples':rows.length,
  'Hidden samples':rows.some(r=>typeof r.hidden==='boolean')?hidden:missing,
  'Last video size':!single?'Multiple streams':last?last.width+' × '+last.height:missing,
  'Shown size':shown?shown.shownWidth+' × '+shown.shownHeight+(shown.fullscreen?' · full screen':''):missing,
  'Codec':single&&latest?.codec||missing,
  'Encoder / decoder':single&&latest?.implementation||missing,
  'Codec ms per frame':rate('frameMs'),
  'Capture fps':values('captureFps'),'Encode fps':rate('encodedFps'),
  'RTC fps':rate('fps'),'Decode fps':rate('decodedFps'),
  'Preview / present fps':values('presentedFps'),
  'Video kbps':values('videoKbps'),'Audio kbps':values('audioKbps'),
  'Audio track':audio?.captured?'Captured':audio?.received?'Received':audio?.requested?'Missing':audio?.requested===false?'Off':missing,
  'New drops':change(counters.map(v=>v.dropped)),
  'New freezes':change(counters.map(v=>v.freezes)),
  'RTT ms':values('maxRttMs')
 }
}
export function setupComparison(input,table,message){
 input.onchange=async()=>{
  table.replaceChildren()
  const files=[...input.files]
  input.value=''
  if(!files.length)return
  input.disabled=true
  try{
   if(files.length>2||files.some(f=>f.size>32*1024*1024))throw Error()
   const reports=await Promise.all(files.map(async f=>summarize(JSON.parse(await f.text()))))
   for(const key of Object.keys(reports[0])){
    const row=table.insertRow()
    for(const value of [key,...reports.map(r=>r[key])])row.insertCell().textContent=value
   }
   message.textContent='Rates are medians excluding known hidden samples. Size is sent or received video. Counters show increases between samples. A dash means unavailable. Files use independent clocks.'
  }catch{
   message.textContent='Choose one or two OpenStream stats files up to 32 MB each. Invite and reply files are unsupported.'
  }finally{input.disabled=false}
 }
}
