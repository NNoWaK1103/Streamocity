import test from 'node:test'
import assert from 'node:assert/strict'
import {start} from './helpers.js'
test('what a closed phone is told about',async()=>{
 const s=await start()
 try{
  const w=await s.world(),ann=await s.user('ann',w.code),bob=await s.user('bob',w.code),say=async(u,c,content)=>(await u.call('POST',`/channels/${c}/messages`,{content})).body.message.id,ask=async after=>{const r=await ann.call('GET','/waiting'+(after===undefined?'':'?after='+after));assert.equal(r.status,200);return r.body},titles=d=>d.items.map(i=>i.title+': '+i.body)
  await say(bob,w.general,'old @ann');const first=await ask();assert.deepEqual(first.items,[]);assert.ok(first.at>0)
  await say(bob,w.general,'just talking');await say(bob,w.general,'hey @ann, ||secret||');await say(ann,w.general,'mine @ann');assert.deepEqual(titles(await ask(first.at)),[],'writing in a channel means it was read')
  let from=(await ask()).at;await say(bob,w.general,'just talking');assert.deepEqual((await ask(from)).items,[]);await say(bob,w.general,'one @ann');await say(bob,w.general,'two @ann ||secret||')
  const d=await ask(from);assert.deepEqual(titles(d),['bob in #general: two @ann [spoiler] (and 1 more)']);assert.equal(d.items[0].channel,w.general);assert.deepEqual((await ask(d.at)).items,[],'nothing twice')
  await ann.call('PUT','/notify/'+w.general,{level:'all'});await say(bob,w.general,'now this too');assert.equal((await ask(d.at)).items.length,1);await ann.call('PUT','/notify/'+w.general,{level:'none'});assert.deepEqual((await ask(d.at)).items,[]);await ann.call('PUT','/notify/'+w.general,{level:'default'})
  await say(bob,w.general,'again @ann');await ann.call('PATCH','/me',{status:'dnd'});const quiet=(await ask(d.at)).items;await ann.call('PATCH','/me',{status:'online'});const loud=(await ask(d.at)).items;assert.equal(loud.length,1);assert.deepEqual(quiet,[],'do not disturb')
  await ann.call('PUT','/blocks/'+bob.id,{});assert.deepEqual((await ask(d.at)).items,[]);await ann.call('DELETE','/blocks/'+bob.id)
  const staff=(await w.owner.call('POST',`/servers/${w.server}/channels`,{name:'staff',kind:'text'})).body.id,all=s.app.db.get('select id from roles where server_id=? order by position limit 1',w.server).id;await say(w.owner,staff,'hidden @ann');s.app.db.run('insert into channel_overrides values(?,?,0,1)',staff,all);s.app.ctx.perms?.clear()
  assert.ok(!titles(await ask(d.at)).some(t=>t.includes('hidden')));await w.owner.call('DELETE',`/servers/${w.server}/members/${ann.id}`);assert.deepEqual((await ask(d.at)).items,[])
  for(const bad of ['x','1.5','','1e99'])assert.equal((await ann.call('GET','/waiting?after='+bad)).status,bad===''?200:400,bad);assert.equal((await fetch(s.base+'/api/waiting')).status,401);assert.deepEqual(s.errors,[])
 }finally{await s.stop()}
})
