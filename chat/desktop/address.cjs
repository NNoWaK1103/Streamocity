// Accepts a server address or a whole invite link. Plain HTTP is allowed only on this computer.
module.exports=value=>{
 let s=String(value??'').trim()
 if(!s)throw Error('Enter a server address')
 const local=/^(localhost|127[.]0[.]0[.]1)(:|\/|$)/i
 if(!/^[a-z][a-z0-9+.-]*:\/\//i.test(s))s=(local.test(s)?'http://':'https://')+s
 let u;try{u=new URL(s)}catch{throw Error('That address is not valid')}
 if(u.username||u.password)throw Error('That address is not valid')
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)))throw Error('The server must use HTTPS')
 return {origin:u.origin,path:/^\/invite\/[\w-]+$/.test(u.pathname)?u.pathname:'/'}
}
