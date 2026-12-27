import assert from 'node:assert/strict'
import {parseNvidia,median,summarizePhases,browserFlags,findBrowser} from './lab.js'
assert.deepEqual(parseNvidia('34.51, 12, 3, 5, 1024'),{watts:34.51,gpuPercent:12,encoderPercent:3,decoderPercent:5,memoryMB:1024})
assert.deepEqual(parseNvidia('[N/A], 12, [Not Supported], 0, 900'),{gpuPercent:12,decoderPercent:0,memoryMB:900})
assert.equal(parseNvidia('No devices were found'),undefined)
assert.equal(median([]),undefined)
assert.equal(median([3,1,2]),2)
assert.equal(median([1,2]),1.5)
const [phase]=summarizePhases([{name:'on',samples:[{ms:1000,watts:90},{ms:6000,watts:20},{ms:7000,watts:22}]}])
assert.deepEqual(phase,{phase:'on',samples:2,watts:21})
assert.equal(summarizePhases([{name:'empty',samples:[]}])[0].samples,0)
assert(browserFlags('win32').some(f=>f.includes('WebRtcAV1HWEncode')))
assert(!browserFlags('win32',true).some(f=>f.includes('enable-features')))
const env={ProgramFiles:'C:\\PF','ProgramFiles(x86)':'C:\\PF86'}
assert.match(findBrowser('win32',env,()=>true),/chrome\.exe$/)
assert.match(findBrowser('win32',env,p=>p.includes('PF86')&&p.includes('Edge')),/PF86.*msedge\.exe$/)
assert.equal(findBrowser('linux',{PATH:'/a:/b'},p=>p==='/b/chromium'),'/b/chromium')
assert.equal(findBrowser('linux',{LAB_BROWSER:'/none'},()=>false),undefined)
console.log('PASS lab readings, phases, browser selection')
