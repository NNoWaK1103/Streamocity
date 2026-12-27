// The arithmetic of sending a film, kept free of the page so it can be tested directly.
const MB=1<<20
// sw.js works out the same size.
export const piece=size=>Math.max(1,Math.ceil(size/256/MB))*MB
// The end goes first, because many files keep their index there. The rest follows in playing order.
export function order(size){
 const step=piece(size),count=Math.ceil(size/step),split=Math.max(0,count-2)*step,tail=size-split
 return {tail,pieces:Array.from({length:count},(_,i)=>i<count-split/step?split/step+i:i-(count-split/step)),place:at=>at<tail?split+at:at-tail,
  // How much film, from the start, has arrived after this many bytes.
  head:at=>at>=size?size:Math.max(0,at-tail)}
}
// Whether playing from here can go on without running dry, with some room for scenes that need more data.
export const enough=(size,duration,done,speed,from)=>order(size).head(done)/size*duration>=from+Math.min(10,(duration-from)*.2)&&(size-done)/speed*1.25<duration-from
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
