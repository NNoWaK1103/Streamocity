// Picks a smaller picture for one viewer whose connection or computer cannot keep up.
export const steps=[1,.75,.5,.34]
export function adapter(){
 let level=0,bad=0,good=0,patience=8,raised=Infinity
 return {
  get level(){return level},get scale(){return steps[level]},
  // One call per measurement. Returns true when the size should change.
  update({fps,target,reason,available,bitrate,slow}){
   raised++
   const starved=slow||['bandwidth','cpu'].includes(reason)&&fps<target*.7
   const roomy=!slow&&reason!=='cpu'&&fps>=target*.85&&(!available||available>bitrate*(level?.9:1))
   bad=starved?bad+1:0;good=roomy?good+1:0
   if(bad>=2&&level<steps.length-1){
    // Failing soon after a rise means it was too early, so wait longer next time.
    if(raised<10)patience=Math.min(64,patience*2)
    level++;bad=good=0;return true
   }
   if(level&&good>=patience){level--;bad=good=0;raised=0;return true}
   return false
  }
 }
}
