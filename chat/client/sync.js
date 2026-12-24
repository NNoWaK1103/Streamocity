// Shared playback maths, kept free of the page so it can be tested directly.
export const target=(p,now)=>Math.min(p.duration,Math.max(0,p.position+(p.playing?(now-p.at)/1000:0)))
// Small drift is closed by playing slightly faster or slower. Large drift jumps.
export function correct(drift){
 const size=Math.abs(drift)
 if(size>1)return {seek:true,rate:1}
 if(size>.06)return {seek:false,rate:1-Math.sign(drift)*Math.min(.08,Math.max(.02,size*.15))}
 return {seek:false,rate:1}
}
// Trust the quickest round trip: it has the least queueing in it.
export function clock(){
 let best=[]
 return {
  add(sent,received,server){best.push({trip:received-sent,offset:server-(sent+received)/2});best=best.sort((a,b)=>a.trip-b.trip).slice(0,5)},
  offset:()=>best[0]?.offset??0,ready:()=>best.length>0,reset(){best=[]}
 }
}
export function matches(p,file){
 if(Math.abs(p.duration-file.duration)<=1.5)return p.size===file.size?'same':'similar'
 return 'different'
}
export const stamp=s=>{s=Math.max(0,Math.floor(s||0));const h=Math.floor(s/3600),m=Math.floor(s/60)%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0')}
