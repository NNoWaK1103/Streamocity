// Changes the stream for one viewer when frames go missing, one step at a time, and climbs back later.
export const steps=[1,.75,.5,.34]
// AV1 looks best for its size but drops frames in fast scenes, where VP9 keeps up. So the codec changes before the picture shrinks.
export function ladder(best,shrinks){
 const sizes=(shrinks?steps:[1]).map(scale=>({scale,codec:best?'VP9':undefined}))
 return best?[{scale:1,codec:'AV1'},...sizes]:sizes
}
export function adapter(rungs=ladder(false,true)){
 let level=0,bad=0,good=0,patience=8,raised=Infinity
 return {
  get level(){return level},get scale(){return rungs[level].scale},get codec(){return rungs[level].codec},
  // One call per measurement. Returns true when the size should change.
  update({fps,target,reason,available,bitrate,slow}){
   raised++
   const starved=slow||['bandwidth','cpu'].includes(reason)&&fps<target*.7
   const roomy=!slow&&reason!=='cpu'&&fps>=target*.85&&(!available||available>bitrate*(level?.9:1))
   bad=starved?bad+1:0;good=roomy?good+1:0
   if(bad>=2&&level<rungs.length-1){
    // Failing soon after a rise means it was too early, so wait longer next time.
    if(raised<10)patience=Math.min(64,patience*2)
    level++;bad=good=0;return true
   }
   if(level&&good>=patience){level--;bad=good=0;raised=0;return true}
   return false
  }
 }
}
