// Lists the screens and windows that can be shared.
// Electron answers a request that matches a running one with that same request, so a stuck one would also hold up
// every retry. A slightly different picture height makes each try a new request.
let turn=0
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
module.exports=async(get,{system=false,wait=8000,grace=1500,tries=5}={})=>{
 const size=()=>({width:320,height:180+turn++%20})
 // Here the system shows its own picker for each request. Ask once, and give the person time to choose.
 if(system){let timer;return Promise.race([get({types:['screen','window'],thumbnailSize:size()}).catch(()=>[]),new Promise(r=>{timer=setTimeout(r,120000,[])})]).finally(()=>clearTimeout(timer))}
 for(let i=0;i<tries;i++){
  if(i)await sleep(300)
  const found={},thumbnailSize=size(),ask=type=>get({types:[type],thumbnailSize}).then(l=>{found[type]=l},()=>{}),screens=ask('screen'),windows=ask('window')
  // One slow list must not hide the other.
  await Promise.race([Promise.all([screens,windows]),sleep(wait),screens.then(()=>found.screen?.length?sleep(grace):sleep(wait))])
  const list=[...found.screen??[],...found.window??[]];if(list.length)return list
 }
 return []
}
