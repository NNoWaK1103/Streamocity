// Allowlisted events only. No URLs, peer IDs, raw errors or connection descriptions.
export function session(){
 const start=performance.now()
 const elapsed=()=>Math.round(performance.now()-start)
 const events=[],audio={}
 let stage='starting',end,reply,firstFrame
 function mark(next){
  if(end||next===stage)return
  stage=next
  events.push({ms:elapsed(),stage})
  if(events.length>100)events.shift()
  if(next==='reply-ready')reply=elapsed()
 }
 function frame(){
  if(!end&&firstFrame===undefined)firstFrame=elapsed()
 }
 function finish(reason){
  end??={reason,ms:elapsed()}
 }
 function report(){
  return {stage,events,end,audio,firstFrameMs:firstFrame,
   replyReadyToFrameMs:reply!==undefined&&firstFrame>=reply?firstFrame-reply:undefined}
 }
 return {mark,frame,finish,report,audio,get ended(){return !!end}}
}

// Use only the selected pair. A gathered relay candidate may never carry traffic.
export function selectedRoute(stats){
 let pair
 for(const row of stats.values()){
  if(row.type==='transport'&&row.selectedCandidatePairId){
   pair=stats.get(row.selectedCandidatePairId)
   if(pair)break
  }
  if(row.type==='candidate-pair'&&row.selected)pair=row
 }
 if(!pair)return
 const types=[pair.localCandidateId,pair.remoteCandidateId].map(id=>stats.get(id)?.candidateType)
 if(types.includes('relay'))return 'relayed'
 if(types.every(t=>['host','srflx','prflx'].includes(t)))return 'direct'
}
