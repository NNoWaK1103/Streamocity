export class Fail extends Error{constructor(status,message){super(message);this.status=status}}
export const need=(ok,status,message)=>{if(!ok)throw new Fail(status,message)}
export function text(value,name,{min=1,max}){
 need(typeof value==='string',400,name+' must be text')
 const s=value.trim()
 need(s.length>=min,400,min>1?`${name} needs at least ${min} characters`:name+' is required')
 need(s.length<=max,400,`${name} can have at most ${max} characters`)
 return s
}
export function int(value,name,{min=0,max=Number.MAX_SAFE_INTEGER}={}){
 need(Number.isSafeInteger(value)&&value>=min&&value<=max,400,name+' is not valid')
 return value
}
