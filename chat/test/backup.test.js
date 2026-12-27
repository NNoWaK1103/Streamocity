import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {EventEmitter} from 'node:events'
import {cpSync,existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {start} from './helpers.js'
import {backup,backups,daily} from '../server/backup.js'
test('a backup of a busy server restores messages, files and sign-ins',async()=>{
 const root=mkdtempSync(join(tmpdir(),'openstream-backup-')),data=join(root,'data'),out=join(root,'out');mkdirSync(data);let s
 try{
  s=await start({database:join(data,'chat.db'),filesDir:join(data,'files')});const w=await s.world()
  const f=(await (await fetch(`${s.base}/api/channels/${w.general}/files`,{method:'POST',body:'hello file',headers:{origin:s.base,cookie:w.owner.cookie(),'x-file-name':'a.txt'}})).json()).file
  await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'keep me',files:[f.id]})
  // Messages keep arriving while the copy is made.
  let going=true;const noise=(async()=>{let n=0;while(going&&n<200)await w.owner.call('POST',`/channels/${w.general}/messages`,{content:'n'+n++})})()
  const {stdout:said}=await promisify(execFile)(process.execPath,['chat/host.cjs','backup',out],{env:{...process.env,DATA:data}});assert.match(said,/with 1 files\n/);going=false;await noise
  const second=await backup(data,out,{now:new Date(Date.now()+5000)}),[a,b]=backups(out)
  if(process.platform!=='win32')assert.equal(statSync(join(out,a,'files',f.id)).ino,statSync(join(out,b,'files',f.id)).ino,'unchanged files are stored once')
  assert.equal(second.missing,0);await s.stop();s=null
  const back=join(root,'back');cpSync(join(out,a),back,{recursive:true});s=await start({database:join(back,'chat.db'),filesDir:join(back,'files')})
  const c=s.client();assert.equal((await c.call('POST','/login',{username:'owner',password:'correct horse owner'})).status,200)
  assert.ok((await c.call('GET',`/channels/${w.general}/messages`)).body.messages.some(m=>m.content==='keep me'))
  assert.equal(await (await fetch(`${s.base}/api/files/${f.id}`,{headers:{cookie:c.cookie()}})).text(),'hello file')
 }finally{await s?.stop();rmSync(root,{recursive:true})}
})
test('old daily backups are removed and nothing else is',async()=>{
 const root=mkdtempSync(join(tmpdir(),'openstream-backup-')),data=join(root,'data'),out=join(root,'out');mkdirSync(data);mkdirSync(join(out,'holiday'),{recursive:true});writeFileSync(join(out,'openstream-auto-notes.txt'),'mine')
 const s=await start({database:join(data,'chat.db'),filesDir:join(data,'files')})
 try{
  await backup(data,out,{now:new Date('2026-01-01')});for(let d=1;d<=5;d++)await backup(data,out,{kind:'auto',keep:3,now:new Date(Date.UTC(2026,1,d))})
  assert.deepEqual(readdirSync(out).sort(),['holiday','openstream-auto-2026-02-03T00-00-00','openstream-auto-2026-02-04T00-00-00','openstream-auto-2026-02-05T00-00-00','openstream-auto-notes.txt','openstream-manual-2026-01-01T00-00-00'])
  let runs=0;const run=()=>{runs++;return new EventEmitter()};daily(out,run)();assert.equal(runs,1);await backup(data,out,{kind:'auto'});daily(out,run)();assert.equal(runs,1)
  await assert.rejects(backup(join(root,'nothing'),out),/No database/);assert.ok(!existsSync(join(root,'nothing')))
 }finally{await s.stop();rmSync(root,{recursive:true})}
})
