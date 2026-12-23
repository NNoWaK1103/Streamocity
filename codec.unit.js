import assert from 'node:assert/strict'
import {ordered,frameCost,planAnswer,planOffer} from './codecs.js'
const codecs=['VP8','rtx','H264','H264','VP9','AV1','red','ulpfec'].map(name=>({mimeType:'video/'+name}))
assert.deepEqual(ordered(codecs,'H264'),[codecs[2],codecs[3],codecs[0],codecs[1],...codecs.slice(4)])
assert.equal(ordered(codecs,'unknown'),codecs)
assert.equal(frameCost({codec:'a',frames:20,seconds:.060},{codec:'a',frames:10,seconds:.030}),3)
assert.equal(frameCost({codec:'a',frames:20,seconds:.060},{codec:'b',frames:10,seconds:.030}),undefined)
assert.equal(frameCost({frames:10},{frames:10}),undefined)
globalThis.RTCRtpReceiver=globalThis.RTCRtpSender={getCapabilities:()=>({codecs})}
const profile={width:854,height:480,bitrate:600000,framerate:24}
let chosen
const video={track:{kind:'video'}}
const pc={getTransceivers:()=>[{sender:video,receiver:video,setCodecPreferences:list=>{chosen=list[0].mimeType}}]}
const caps=(allowed)=>async({video})=>({supported:true,smooth:true,powerEfficient:allowed.includes(video.contentType)})
const api={encodingInfo:caps(['video/H264','video/VP9']),decodingInfo:caps(['video/VP9','video/AV1'])}
Object.defineProperty(globalThis,'navigator',{value:{mediaCapabilities:api},configurable:true})
const plan=await planOffer(pc,'auto',profile)
assert.deepEqual(plan.candidates,['H264','VP9'])
await planAnswer(pc,plan);assert.equal(chosen,'video/VP9')
chosen=undefined
api.decodingInfo=caps(['video/AV1'])
await planAnswer(pc,plan);assert.equal(chosen,undefined)
api.decodingInfo=async()=>{throw Error('unsupported')}
await planAnswer(pc,plan);assert.equal(chosen,undefined)
api.encodingInfo=()=>new Promise(()=>{})
assert.equal(await planOffer(pc,'auto',profile),undefined)
assert.equal(await planOffer(pc,'browser',profile),undefined)
console.log('PASS codec policy, fallback, repair formats and cost accounting')
