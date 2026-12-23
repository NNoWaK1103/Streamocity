export const profiles={
 350000:['motion','balanced'],
 600000:['motion','maintain-framerate'],
 650000:['text','maintain-resolution'],
 1000000:['detail','maintain-resolution'],
 1200000:['motion','maintain-framerate']
}
export function limitFor(w,h,width,height){
 const maxHeight=Math.max(2,Math.floor((w<h?Math.min(width,height):height)/2)*2)
 return {maxWidth:w<h?maxHeight:width,maxHeight}
}
export async function configureVideo(sender,w,h,settings){
 const {width,height,bitrate,fps}=settings
 const build=()=>{
  const p=sender.getParameters()
  p.degradationPreference=settings.adaptive?profiles[bitrate][1]:'maintain-resolution'
  for(const e of p.encodings){e.maxBitrate=bitrate;e.maxFramerate=fps}
  return p
 }
 const limit=limitFor(w,h,width,height)
 try{
  const p=build()
  for(const e of p.encodings){delete e.scaleResolutionDownBy;e.scaleResolutionDownTo=limit}
  await sender.setParameters(p)
  const saved=sender.getParameters().encodings
  if(saved.length&&saved.every(e=>e.scaleResolutionDownTo?.maxWidth===limit.maxWidth&&e.scaleResolutionDownTo?.maxHeight===limit.maxHeight))return 'native limit'
 }catch{/* Try the older proportional control. */}
 const by=Math.max(1,w/width,h/height)
 const p=build()
 for(const e of p.encodings){delete e.scaleResolutionDownTo;e.scaleResolutionDownBy=by}
 await sender.setParameters(p)
 if(by>1&&!sender.getParameters().encodings.every(e=>Math.abs(e.scaleResolutionDownBy-by)<.001))throw Error('Browser cannot limit the selected source. Choose a smaller window.')
 return by>1?'native ratio':'capture size'
}
export function opusAnswer(desc,budget){
 if(![64000,96000].includes(budget))return desc
 const sdp=desc.sdp.split(/(?=^m=)/m).map(section=>{
  if(!section.startsWith('m=audio '))return section
  const match=section.match(/^a=rtpmap:(\d+) opus\/48000\/2/im)
  if(!match)return section
  const id=match[1],prefix='a=fmtp:'+id+' '
  return section.split('\r\n').map(line=>{
   if(!line.startsWith(prefix))return line
   const keep=line.slice(prefix.length).split(';').filter(item=>!/^\s*(stereo|maxaveragebitrate|useinbandfec|usedtx)=/i.test(item))
   return prefix+[...keep,'stereo=1','useinbandfec=1','usedtx=0','maxaveragebitrate='+budget].join(';')
  }).join('\r\n')
 }).join('')
 return {type:desc.type,sdp}
}
export async function answer(pc,budget){
 const raw=await pc.createAnswer()
 try{await pc.setLocalDescription(opusAnswer(raw,budget))}
 catch(e){if(pc.signalingState!=='have-remote-offer'||budget===48000)throw e;await pc.setLocalDescription(raw)}
}
export function bufferCost(s,old){
 const n=s.jitterBufferEmittedCount-old?.emitted
 const seconds=s.jitterBufferDelay-old?.delay
 return n>0&&seconds>=0?Math.round(1000*seconds/n):null
}
