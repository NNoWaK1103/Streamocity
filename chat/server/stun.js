import {createSocket} from 'node:dgram'
const COOKIE=0x2112a442
// Answers only STUN binding requests, telling a client its own public address and port.
export function reply(msg,address,port){
 if(msg.length<20||msg.length>548||msg.readUInt16BE(0)!==1||msg.readUInt32BE(4)!==COOKIE||msg.readUInt16BE(2)!==msg.length-20)return
 const v6=address.includes(':')&&!address.startsWith('::ffff:'),ip=v6?bytes6(address):Buffer.from(address.replace('::ffff:','').split('.').map(Number))
 const out=Buffer.alloc(28+ip.length)
 out.writeUInt16BE(0x0101,0);out.writeUInt16BE(8+ip.length,2);msg.copy(out,4,4,20)
 out.writeUInt16BE(0x0020,20);out.writeUInt16BE(4+ip.length,22);out[25]=v6?2:1;out.writeUInt16BE(port^(COOKIE>>>16),26)
 for(let i=0;i<ip.length;i++)out[28+i]=ip[i]^msg[4+i]
 return out
}
function bytes6(address){
 const [a,b='']=address.split('%')[0].split('::'),left=a?a.split(':'):[],right=b?b.split(':'):[]
 const parts=address.includes('::')?[...left,...Array(8-left.length-right.length).fill('0'),...right]:left
 return Buffer.concat(parts.map(p=>{const x=Buffer.alloc(2);x.writeUInt16BE(parseInt(p,16));return x}))
}
export function stunServer(port,host){
 const s=createSocket(host?.includes(':')?'udp6':'udp4')
 s.on('message',(m,from)=>{const r=reply(m,from.address,from.port);if(r)s.send(r,from.port,from.address,()=>{})})
 return new Promise((ok,no)=>{s.once('error',no);s.bind(port,host,()=>{s.off('error',no);s.on('error',()=>{});ok(s)})})
}
