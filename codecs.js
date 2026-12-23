// A preference, never a hard requirement. Keep RTX, FEC and alternative profiles.
export const names=['VP8','H264','VP9','AV1','H265']
const family=c=>c.mimeType.split('/')[1].toUpperCase()
export function ordered(codecs,wanted){
 const first=codecs.filter(c=>family(c)===wanted)
 if(!first.length)return codecs
 return [...first,...codecs.filter(c=>family(c)!==wanted)]
}
function apply(pc,name,isHost){
 if(!names.includes(name))return
 try{
  const tx=pc.getTransceivers().find(t=>(isHost?t.sender:t.receiver).track?.kind==='video')
  if(!tx?.setCodecPreferences)return
  const codecs=RTCRtpReceiver.getCapabilities('video').codecs
  const sorted=ordered(codecs,name)
  if(sorted!==codecs)tx.setCodecPreferences(sorted)
 }catch{/* Older browsers keep their original offer order. */}
}
async function efficient(isHost,settings,choices){
 const api=navigator.mediaCapabilities
 const method=isHost?'encodingInfo':'decodingInfo'
 if(!api?.[method])return []
 const {width,height,framerate,bitrate}=settings
 if(![width,height,framerate,bitrate].every(n=>Number.isInteger(n)&&n>0)||width>1280||height>720||framerate>30||bitrate>1200000)return []
 let timer
 try{
  const caps=(isHost?RTCRtpSender:RTCRtpReceiver).getCapabilities('video').codecs
  const candidates=names.filter(n=>choices.includes(n)&&caps.some(c=>family(c)===n))
  const tasks=candidates.map(async n=>{
   try{
    const info=await api[method]({type:'webrtc',video:{contentType:'video/'+n,width,height,framerate,bitrate}})
    return info.supported&&info.smooth&&info.powerEfficient?n:null
   }catch{return null}
  })
  return (await Promise.race([Promise.all(tasks),new Promise(r=>timer=setTimeout(()=>r([]),350))])).filter(Boolean)
 }catch{return []}finally{clearTimeout(timer)}
}
export async function planOffer(pc,choice,settings){
 if(names.includes(choice)){apply(pc,choice,true);return {choice}}
 if(choice!=='auto')return
 const candidates=await efficient(true,settings,names)
 return candidates.length?{choice,settings,candidates}:undefined
}
export async function planAnswer(pc,plan){
 if(!plan)return
 if(names.includes(plan.choice))return apply(pc,plan.choice,false)
 if(plan.choice!=='auto'||!Array.isArray(plan.candidates)||!plan.settings)return
 const both=await efficient(false,plan.settings,plan.candidates)
 if(!both.length)return
 // Prefer the first common efficient family in local browser order.
 try{
  const first=RTCRtpReceiver.getCapabilities('video').codecs.map(family).find(n=>both.includes(n))
  apply(pc,first,false)
 }catch{}
}
export function frameCost(current,previous){
 if(!previous||current.codec!==previous.codec||current.frames<=previous.frames||current.seconds<previous.seconds)return
 const ms=1000*(current.seconds-previous.seconds)/(current.frames-previous.frames)
 if(Number.isFinite(ms))return ms
}
