// The arithmetic of sending a film, kept free of the page so it can be tested directly.
const MB=1<<20
export const piece=size=>Math.max(1,Math.ceil(size/256/MB))*MB
// Sends faster while replies come back quickly, and slower as soon as they are held up. A call shares the same connection.
export function pace(rate=1e5){
 let base=Infinity,cut=-Infinity,first=true
 return {
  get rate(){return rate},
  reply(ms,busy,now){
   base=Math.min(base+.02,ms)
   if(ms>base+40){
    // Replies to questions asked before the last change say nothing about the new speed.
    if(now-ms<cut)return
    rate=Math.max(30000,rate*(first?.5:.75));cut=now;first=false
   }else if(busy)rate=Math.min(2e8,rate*(first?1.5:1.07))
  },
  silent(){rate=Math.max(30000,rate*.5);first=false}
 }
}
