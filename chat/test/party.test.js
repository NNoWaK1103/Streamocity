import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from './helpers.js'
import {clock,correct,matches,stamp,target} from '../client/sync.js'
test('shared position, drift correction and clock choice',()=>{
 const p={position:10,playing:true,at:1000,duration:60};assert.equal(target(p,6000),15);assert.equal(target({...p,playing:false},6000),10);assert.equal(target(p,1e9),60)
 assert.equal(correct(.03).rate,1);assert.ok(correct(.3).rate<1);assert.ok(correct(-.3).rate>1);assert.ok(correct(5).seek);assert.ok(correct(-.9).rate<=1.08)
 const c=clock();c.add(0,1000,5500);c.add(0,20,1010);assert.equal(c.offset(),1000)
 assert.equal(matches({duration:60,size:5},{duration:60.5,size:5}),'same');assert.equal(matches({duration:60,size:5},{duration:70,size:5}),'different');assert.equal(stamp(3725),'1:02:05')
})
test('the server shares one position and refuses outsiders and bad values',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),[a,b,c]=await Promise.all([w.owner.socket(),ann.socket(),bob.socket()]),say=(x,type,data)=>x.ws.send(JSON.stringify({type,data}))
  for(const x of [a,b]){say(x,'voice:join',{channel:w.lounge});await x.next('voice:ready')}
  say(a,'party:start',{name:'x',size:1,duration:-5});say(c,'party:start',{name:'x',size:1,duration:5})
  say(a,'party:start',{name:'Movie.mp4',size:1,duration:100});const {party}=await b.next('party');assert.equal(party.name,'Movie.mp4')
  say(b,'party:move',{id:party.id,position:1e9,playing:true});const moved=(await a.next('party',d=>d.party.playing)).party;assert.equal(moved.position,100)
  say(b,'party:move',{id:'old',position:1,playing:false});say(b,'party:move',{id:party.id,position:42,playing:false});assert.equal((await a.next('party',d=>!d.party.playing&&d.party.position>0)).party.position,42)
  say(c,'voice:join',{channel:w.lounge});assert.equal((await c.next('voice:ready')).party.position,42)
  for(const x of [a,b,c])x.ws.close();await new Promise(r=>setTimeout(r,100))
  const again=await ann.socket();say(again,'voice:join',{channel:w.lounge});assert.equal((await again.next('voice:ready')).party,null);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
