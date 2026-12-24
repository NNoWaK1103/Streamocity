import {Fail} from './errors.js'
// Token buckets held in memory. A restart resets them, which is acceptable for one process.
export function limiter(now=Date.now){
 const buckets=new Map()
 function take(key,count,seconds,explain){
  const t=now(),b=buckets.get(key)??{tokens:count,at:t,full:0}
  b.tokens=Math.min(count,b.tokens+(t-b.at)/1000*count/seconds);b.at=t;b.full=t+seconds*1000
  buckets.set(key,b)
  if(b.tokens<1)throw new Fail(429,explain?explain(Math.ceil((1-b.tokens)*seconds/count)):'Too many requests. Try again in a moment.')
  b.tokens--
 }
 const sweep=setInterval(()=>{const t=now();for(const [k,b] of buckets)if(b.full<t)buckets.delete(k)},60000)
 sweep.unref()
 return {take,stop:()=>clearInterval(sweep)}
}
