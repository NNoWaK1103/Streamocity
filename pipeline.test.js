import assert from 'node:assert/strict'
import {configureVideo,profiles,bufferCost,opusAnswer} from './pipeline.js'
const conf={width:854,height:480,bitrate:600000,fps:24}
for(const method of ['support','reject','ignore']){
 let settings={encodings:[{}]}
 const s={getParameters:()=>structuredClone(settings),async setParameters(p){
  if(p.encodings[0].scaleResolutionDownTo&&method==='reject')throw Error('unsupported')
  if(method==='ignore')delete p.encodings[0].scaleResolutionDownTo
  settings=p
 }}
 for(const [w,h] of [[1920,1080],[1080,1920],[640,360],[2560,1080]]){
  await configureVideo(s,w,h,conf)
  const e=settings.encodings[0]
  if(method==='support')assert.deepEqual(e.scaleResolutionDownTo,{maxWidth:w<h?480:854,maxHeight:480})
  else assert.equal(e.scaleResolutionDownBy,Math.max(1,w/854,h/480))
  assert.equal(e.maxBitrate,600000)
 }
}
assert.equal(Object.keys(profiles).length,5)
assert.equal(bufferCost({jitterBufferDelay:.8,jitterBufferEmittedCount:20},{delay:.4,emitted:10}),40)
assert.equal(bufferCost({jitterBufferDelay:.8,jitterBufferEmittedCount:20},{delay:.4,emitted:20}),null)
const offer={type:'answer',sdp:'m=audio 9 RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;stereo=0\r\nm=video 9 RTP/SAVPF 111\r\na=fmtp:111 keep\r\n'}
assert.equal(opusAnswer(offer,48000),offer)
const ans=opusAnswer(offer,64000)
assert(ans.sdp.includes('minptime=10;stereo=1;useinbandfec=1;usedtx=0;maxaveragebitrate=64000'))
assert(ans.sdp.endsWith('111 keep\r\n'))
assert.equal(opusAnswer(ans,64000).sdp,ans.sdp)
console.log('PASS scaling, resize, Opus and buffering')
