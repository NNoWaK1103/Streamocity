import assert from 'node:assert/strict'
import {selectedRoute,session} from './session.js'
import {summarize} from './summary.js'

const stats=new Map([
 ['transport',{type:'transport',selectedCandidatePairId:'pair'}],
 ['pair',{type:'candidate-pair',localCandidateId:'l',remoteCandidateId:'r'}],
 ['l',{candidateType:'host'}],['r',{candidateType:'srflx'}],['other',{candidateType:'relay'}]
])
assert.equal(selectedRoute(stats),'direct')
stats.get('r').candidateType='relay'
assert.equal(selectedRoute(stats),'relayed')
stats.delete('r')
assert.equal(selectedRoute(stats),undefined)
const run=session()
run.mark('reply-ready');run.frame();run.finish('left');run.mark('failed');run.finish('failed')
assert.equal(run.report().end.reason,'left')
assert(run.report().replyReadyToFrameMs>=0)
const sample=(fps,dropped,hidden=false)=>({ms:100,video:[{fps,dropped}],hidden})
const log={version:'0.8',role:'viewer',samples:[sample(22,1),sample(1,2,true),sample(24,4)]}
assert.equal(summarize(log)['RTC fps'],23)
assert.equal(summarize(log)['New drops'],3)
assert.equal(summarize(log)['Audio kbps'],'—')
assert.equal(summarize(log)['Shown size'],'—')
const lab={version:'0.9.1',role:'viewer',samples:[{ms:1,shownWidth:1920,shownHeight:1080,fullscreen:true,video:[{codec:'AV1',implementation:'dav1d',frameMs:.7}]}]}
assert.equal(summarize(lab)['Shown size'],'1920 × 1080 · full screen')
assert.equal(summarize(lab)['Encoder / decoder'],'dav1d')
assert.equal(summarize(lab)['Codec ms per frame'],.7)
assert.throws(()=>summarize({format:'OpenStream3'}))
console.log('PASS selected path, event limits, report summary')
