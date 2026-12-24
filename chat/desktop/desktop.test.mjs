// Needs a display. On a headless machine run it with xvfb-run.
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'
import {_electron} from 'playwright'
const here=dirname(fileURLToPath(import.meta.url)),require=createRequire(import.meta.url),address=require('./address.cjs')
assert.deepEqual(address('chat.example.com/invite/abc_1'),{origin:'https://chat.example.com',path:'/invite/abc_1'});assert.equal(address('127.0.0.1:4790').origin,'http://127.0.0.1:4790')
for(const bad of ['','http://chat.example.com','file:///etc/passwd','javascript:alert(1)','https://a:b@c.com','http://localhost.evil.com'])assert.throws(()=>address(bad),undefined,bad)
process.chdir(join(here,'../..'))
const {start}=await import('../test/helpers.js'),s=await start({publicDir:'chat/public'}),profile=mkdtempSync(join(tmpdir(),'openstream-desktop-'))
let app
try{
 const w=await s.world();await s.user('ann',w.code)
 app=await _electron.launch({executablePath:require('electron'),args:[here,'--user-data-dir='+profile,'--use-fake-device-for-media-stream',...(process.env.CI?['--no-sandbox']:[])],env:{...process.env,OPENSTREAM_TEST:'1'}})
 const p=await app.firstWindow();p.setDefaultTimeout(15000)
 await p.getByLabel('Server or invite link').fill('http://example.com');await p.getByRole('button',{name:'Connect'}).click();await p.getByText('must use HTTPS').waitFor()
 await p.getByLabel('Server or invite link').fill(s.base);await p.getByRole('button',{name:'Connect'}).click()
 await p.getByLabel('Username').fill('ann');await p.getByLabel('Password').fill('correct horse ann');await p.getByRole('button',{name:'Sign in'}).click()
 await p.getByRole('button',{name:'Lounge',exact:true}).click();await p.getByText('Voice connected').waitFor()
 assert.deepEqual(await p.evaluate(()=>[typeof require,typeof process,typeof desktop]),['undefined','undefined','undefined'])
 const url=p.url();await p.evaluate(()=>{location.href='file:///etc/hostname'}).catch(()=>{});await p.waitForTimeout(300);assert.equal(p.url(),url)
 await p.getByRole('button',{name:'Share screen'}).click();const opened=app.waitForEvent('window',{timeout:10000}).catch(async()=>{throw Error('No picker. Page says: '+await p.locator('dialog').innerText().catch(()=>'nothing'))});await p.getByRole('button',{name:'Choose what to share'}).click()
 const picker=await opened;await picker.locator('#list button').first().waitFor({timeout:45000}).catch(async()=>{throw Error('Empty picker. It says: '+await picker.locator('main').innerText().catch(()=>'nothing'))});await picker.locator('#list button').first().click().catch(()=>{})
 await p.getByText('You · 0 watching').waitFor();await p.waitForFunction(()=>document.querySelector('.stream video')?.videoWidth>0)
 const size=await p.evaluate(()=>{const v=document.querySelector('.stream video');return [v.videoWidth,v.videoHeight]});assert.ok(size[0]<=854&&size[1]<=480,size.join('x'))
 assert.deepEqual(s.errors,[]);console.log('Desktop app: setup, sign in, voice, isolation and screen picker passed. Captured '+size.join('x'))
}finally{await app?.close();await s.stop();rmSync(profile,{recursive:true,force:true})}
