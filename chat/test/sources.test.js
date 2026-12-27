import test from 'node:test'
import assert from 'node:assert/strict'
import look from '../desktop/sources.cjs'
const never=()=>new Promise(()=>{}),fast={wait:60,grace:20}
// Behaves like Electron: a request equal to a running one gets that one's answer.
function electron(answer){const running=new Map(),asked=[];return {asked,get(o){const k=JSON.stringify(o);if(!running.has(k)){asked.push(o);const p=Promise.resolve(answer(o,asked.length));running.set(k,p);p.then(()=>running.delete(k),()=>running.delete(k))}return running.get(k)}}}
test('a stuck request for screens does not block the next try',async()=>{
 const e=electron((o,n)=>n<=2?never():o.types[0]==='screen'?[{id:'s'}]:[{id:'w'}])
 assert.deepEqual((await look(e.get,fast)).map(x=>x.id),['s','w']);assert.equal(e.asked.length,4)
})
test('stuck or failing windows do not hide the screens, or the other way round',async()=>{
 assert.deepEqual((await look(electron(o=>o.types[0]==='screen'?[{id:'s'}]:never()).get,fast)).map(x=>x.id),['s'])
 assert.deepEqual((await look(electron(o=>o.types[0]==='window'?[{id:'w'}]:Promise.reject(Error('no'))).get,fast)).map(x=>x.id),['w'])
})
test('giving up is an empty list, and a system picker is asked only once',async()=>{
 const none=electron(()=>[]);assert.deepEqual(await look(none.get,{...fast,tries:2}),[]);assert.equal(none.asked.length,4)
 const s=electron(()=>new Promise(r=>setTimeout(r,150,[{id:'chosen'}])));assert.equal((await look(s.get,{...fast,system:true}))[0].id,'chosen');assert.equal(s.asked.length,1);assert.deepEqual(s.asked[0].types,['screen','window'])
})
