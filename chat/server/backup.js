import {constants,copyFileSync,existsSync,linkSync,mkdirSync,readdirSync,renameSync,rmSync} from 'node:fs'
import {DatabaseSync,backup as copyDatabase} from 'node:sqlite'
import {spawn} from 'node:child_process'
import {join} from 'node:path'
// Only folders with exactly these names are ever replaced or removed.
const NAME=/^openstream-(auto|manual)-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d$/,PART=/^openstream-(auto|manual)-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.part$/
export const backups=(dir,kind)=>existsSync(dir)?readdirSync(dir).filter(n=>NAME.test(n)&&(!kind||n.startsWith(`openstream-${kind}-`))).sort((a,b)=>a.slice(-19)<b.slice(-19)?-1:1):[]
export const age=(name,now=Date.now())=>now-Date.parse(name.slice(-19).replace(/T(\d\d)-(\d\d)-(\d\d)$/,'T$1:$2:$3Z'))
// Safe while the server is running. The result is a complete DATA folder.
export async function backup(data,dir,{kind='manual',keep,now=new Date()}={}){
 const live=join(data,'chat.db');if(!existsSync(live))throw Error('No database found in '+data)
 const name=`openstream-${kind}-${now.toISOString().slice(0,19).replaceAll(':','-')}`,final=join(dir,name),part=final+'.part'
 mkdirSync(dir,{recursive:true,mode:0o700});if(existsSync(final))throw Error('A backup from this second already exists')
 for(const n of readdirSync(dir))if(PART.test(n)&&n.startsWith(`openstream-${kind}-`))rmSync(join(dir,n),{recursive:true})
 mkdirSync(join(part,'files'),{recursive:true,mode:0o700})
 let missing=0,files=0
 const source=new DatabaseSync(live,{readOnly:true,timeout:5000})
 // One big step takes a single consistent snapshot, so a busy server cannot keep restarting it.
 try{await copyDatabase(source,join(part,'chat.db'),{rate:2**31-1})}finally{source.close()}
 const copy=new DatabaseSync(join(part,'chat.db'))
 try{
  copy.exec('pragma journal_mode=delete')
  const check=copy.prepare('pragma quick_check').get();if(Object.values(check)[0]!=='ok')throw Error('The copied database is damaged: '+Object.values(check)[0])
  // Uploads never change once stored, so an earlier backup's copy can be shared instead of stored twice.
  const last=backups(dir).at(-1)
  for(const {id} of copy.prepare('select id from files').iterate()){
   const to=join(part,'files',id)
   try{if(!last)throw 0;linkSync(join(dir,last,'files',id),to);files++;continue}catch{}
   try{copyFileSync(join(data,'files',id),to,constants.COPYFILE_FICLONE);files++}catch(e){if(e.code!=='ENOENT')throw e;missing++}
  }
 }finally{copy.close()}
 renameSync(part,final)
 if(keep)for(const n of backups(dir,kind).slice(0,-keep))rmSync(join(dir,n),{recursive:true})
 return {path:final,files,missing}
}
// Runs in its own process, so a large copy never delays messages.
export function daily(dir,run=()=>spawn(process.execPath,[process.argv[1],'backup','--auto'],{stdio:'inherit',windowsHide:true})){
 let busy=false
 const check=()=>{
  const last=backups(dir,'auto').at(-1);if(busy||last&&age(last)<86400000)return
  busy=true;const p=run();p.on('error',e=>{busy=false;console.error('Backup failed: '+e.message)});p.on('exit',code=>{busy=false;if(code)console.error('Backup failed. The next try is in one hour.')})
 }
 check();const timer=setInterval(check,3600000);timer.unref();return ()=>clearInterval(timer)
}
