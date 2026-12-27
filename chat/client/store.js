import {useEffect,useReducer} from 'preact/hooks'
export const state={phase:'loading',leaving:'',setup:null,me:0,servers:[],notify:{},push:null,channels:new Map(),users:new Map(),online:new Set(),server:0,channel:0,messages:new Map(),typing:new Map(),connected:false,modal:null,toast:null,drawer:'',reply:null,editing:0}
const listeners=new Set()
let queued=false
export function changed(){
 if(queued)return
 queued=true
 queueMicrotask(()=>{queued=false;for(const f of [...listeners])f()})
}
export function useStore(){
 const [,tick]=useReducer(n=>n+1,0)
 useEffect(()=>{listeners.add(tick);tick();return ()=>listeners.delete(tick)},[])
 return state
}
export const set=patch=>{Object.assign(state,patch);changed()}
let toastTimer
export function toast(text,kind='error'){
 clearTimeout(toastTimer);set({toast:{text,kind}})
 toastTimer=setTimeout(()=>set({toast:null}),5000)
}
// Handlers other features add for gateway events and fresh snapshots.
export const hooks={event:{},sync:[],message:[]}
export const pref={
 get(key,fallback){try{return JSON.parse(localStorage.getItem('chat.'+key))??fallback}catch{return fallback}},
 set(key,value){try{localStorage.setItem('chat.'+key,JSON.stringify(value))}catch{/* Private windows may refuse storage. */}}
}
