import test from 'node:test'
import assert from 'node:assert/strict'
import {adapter,ladder} from '../client/adapt.js'
const poor={fps:8,target:24,reason:'bandwidth',available:2e5,bitrate:6e5},fine={fps:24,target:24,reason:'none',available:9e5,bitrate:6e5}
test('steps down for lasting trouble, not one bad moment',()=>{const a=adapter();assert.equal(a.update(poor),false);a.update(fine);assert.equal(a.update(poor),false);assert.equal(a.update(poor),true);assert.equal(a.scale,.75)})
test('a still screen is not trouble',()=>{const a=adapter();for(let i=0;i<20;i++)assert.equal(a.update({...fine,fps:1}),false)})
test('recovers slowly and waits longer after a failed rise',()=>{
 const a=adapter();a.update(poor);a.update(poor);let n=0;while(!a.update(fine))n++;assert.equal(n,7);assert.equal(a.level,0)
 a.update(poor);a.update(poor);n=0;while(!a.update(fine))n++;assert.equal(n,15)
})
test('a struggling computer counts, and the smallest step is the floor',()=>{const a=adapter();for(let i=0;i<20;i++)a.update({...fine,slow:true});assert.equal(a.scale,.34)})
test('the codec changes before the picture shrinks, and returns when things calm down',()=>{
 const a=adapter(ladder(true,true)),drop=()=>{a.update(poor);return a.update(poor)};assert.deepEqual([a.codec,a.scale],['AV1',1]);assert.ok(drop());assert.deepEqual([a.codec,a.scale],['VP9',1]);assert.ok(drop());assert.deepEqual([a.codec,a.scale],['VP9',.75])
 for(let i=0;i<200&&a.codec!=='AV1';i++)a.update(fine);assert.deepEqual([a.codec,a.scale],['AV1',1])
 const b=adapter(ladder(true,false));for(let i=0;i<20;i++)b.update(poor);assert.deepEqual([b.codec,b.scale],['VP9',1],'the size stays when shrinking is turned off')
})
