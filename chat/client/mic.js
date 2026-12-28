// Runs next to the microphone, in the browser's audio thread, so it also works while the window is in the background.
// Quiet input is closed off, and what passes is made louder or softer.
registerProcessor('mic',class extends AudioWorkletProcessor{
 static get parameterDescriptors(){return [{name:'gate',defaultValue:0,automationRate:'k-rate'},{name:'gain',defaultValue:1,automationRate:'k-rate'}]}
 constructor(){super();this.left=0;this.now=0}
 process([input],[output],{gate,gain}){
  const a=input[0],b=output[0];if(!a)return true
  let sum=0;for(const x of a)sum+=x*x
  // Stays open for a moment, so the ends of words are kept.
  this.left=!gate[0]||Math.sqrt(sum/a.length)>=gate[0]?sampleRate*.35:this.left-a.length
  const want=this.left>0?gain[0]:0,step=1/(sampleRate*(want>this.now?.003:.05))
  for(let i=0;i<a.length;i++){this.now=want>this.now?Math.min(want,this.now+step*2):Math.max(want,this.now-step*2);b[i]=Math.max(-1,Math.min(1,a[i]*this.now))}
  return true
 }
})
