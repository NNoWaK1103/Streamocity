export function renderer(v,c,mode,split,label,filter={value:'Fast'},gpuFactory,metrics){
 let gl,program,detailProgram,source,enhanced,fbo,bufferW,bufferH,level=2,slow=0,good=0,last=0,dropped=0,uploadW=0,uploadH=0,callback=null,failed=false
 // Sample one WebGL draw periodically. Never wait on the GPU for a result.
 let timer,query,queryDisplay,frameIndex=0
 function beginTiming(){
  if(!timer)return false
  if(query){
   const disjoint=gl.getParameter(timer.GPU_DISJOINT_EXT)
   if(!disjoint&&!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))return false
   if(!disjoint){
    metrics.gpuMs=+(gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6).toFixed(3)
    metrics.gpuAt=performance.now()
    metrics.gpuDisplay=queryDisplay
   }
   gl.deleteQuery(query);query=null
  }
  if(frameIndex++%12!==0)return false
  query=gl.createQuery()
  if(!query)return false
  gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
  return true
 }
 let gpu,pending=false,unavailable=false,edgeProgram,cubicProgram,sharpProgram
 function hideGPU(){if(gpu&&!gpu.canvas.hidden)gpu.canvas.hidden=true}
 function failure(e){
  if(metrics&&!metrics.webgpuFailure)metrics.webgpuFailure=e?.stage||'device or validation error'
 }
 function lost(e){failure(e);console.warn('WebGPU unavailable',e?.error?.message||e?.message);unavailable=true;hideGPU();if(filter.value==='GPU')refresh()}
 function prepare(){
  if(pending||gpu||unavailable||!gpuFactory)return
  pending=true
  gpuFactory(lost).then(result=>{
   gpu=result;gpu.canvas.hidden=true;stage.append(gpu.canvas)
   if(filter.value==='GPU')refresh()
  }).catch(lost)
 }
 const native=()=>{hideGPU();c.hidden=true;label.textContent='Native playback'+(failed?' · GPU filter unavailable':'')}
 function build(fragment){
  const program=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,`out vec2 uv;
  void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}`],
  [gl.FRAGMENT_SHADER,fragment]]){
   const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s)
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
   gl.attachShader(program,s)
  }
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link')
  return program
 }
 function texture(){
  const result=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,result)
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  return result
 }
 function init(){
  gl=c.getContext('webgl2',{alpha:false,antialias:false,depth:false})
  if(metrics&&gl){
   timer=gl.getExtension('EXT_disjoint_timer_query_webgl2')
   metrics.timer=timer?'WebGL elapsed':'unavailable'
  }
  program=build(`precision highp float;
  uniform sampler2D frame;uniform sampler2D original;uniform bool compare;uniform bool linearOnly;in vec2 uv;out vec4 color;
  void main(){
   // Move interpolation weights toward the nearest texel without overshooting.
   vec2 size=vec2(textureSize(frame,0));
   vec2 p=uv*size-.5;
   vec2 t=fract(p);
   vec2 bias=(t*(1.-t))*(2.*t-1.)*.85;
   vec2 coord=compare&&uv.x<.5?uv:uv+bias/size;
   color=compare&&uv.x<.5?texture(original,uv):texture(frame,linearOnly?uv:coord);
   if(compare&&abs(uv.x-.5)<.001)color=vec4(.45,.92,.78,1.);
  }`)
  gl.useProgram(program)
  source=texture()
  // Keep the untouched frame available to the left side of Compare.
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D,source)
  gl.activeTexture(gl.TEXTURE0)
  gl.compare=gl.getUniformLocation(program,'compare')
  gl.linearOnly=gl.getUniformLocation(program,'linearOnly')
  gl.uniform1i(gl.getUniformLocation(program,'original'),1)
 }
 function edge(){
  if(!edgeProgram){
   edgeProgram=build(`precision highp float;
   uniform sampler2D frame;uniform bool compare;uniform bool clean;in vec2 uv;out vec4 color;
   float light(vec2 p){
    vec3 rgb=texture(frame,p).rgb;
    return dot(rgb*rgb,vec3(.2126,.7152,.0722));
   }
   void main(){
    vec2 size=vec2(textureSize(frame,0));
    vec2 t=fract(uv*size-.5);
    vec2 bias=t*(1.-t)*(2.*t-1.)*.85;
    vec2 dx=vec2(1./size.x,0.),dy=vec2(0.,1./size.y);
    vec3 rgb=texture(frame,clean?uv:uv+bias/size).rgb;
    if(clean){
     // Suppress small fluctuations without averaging across strong boundaries.
     // A single pass uses the same five sample positions as Edge.
     vec3 L=texture(frame,uv-dx).rgb,R=texture(frame,uv+dx).rgb;
     vec3 U=texture(frame,uv-dy).rgb,D=texture(frame,uv+dy).rgb;
     const vec3 weights=vec3(.2126,.7152,.0722);
     vec4 diff=vec4(dot(L-rgb,weights),dot(R-rgb,weights),dot(U-rgb,weights),dot(D-rgb,weights));
     float span=max(max(abs(diff.x),abs(diff.y)),max(abs(diff.z),abs(diff.w)));
     float smoothArea=1.-smoothstep(.012,.045,span);
     float correction=dot(diff,vec4(.25));
     float sharpen=.13*smoothstep(.10,.32,span);
     float delta=clamp(correction*(.48*smoothArea-sharpen),-.018,.018);
     float lo=min(0.,min(min(diff.x,diff.y),min(diff.z,diff.w)));
     float hi=max(0.,max(max(diff.x,diff.y),max(diff.z,diff.w)));
     color=vec4(rgb+clamp(delta,lo,hi),1.);
    }else{
    float a=dot(rgb*rgb,vec3(.2126,.7152,.0722));
    float l=light(uv-dx),r=light(uv+dx),u=light(uv-dy),b=light(uv+dy);
    float lo=min(a,min(min(l,r),min(u,b))),hi=max(a,max(max(l,r),max(u,b)));
    float gain=.42*smoothstep(.035,.18,hi-lo);
    float y=clamp(a+gain*(a-.25*(l+r+u+b)),lo,hi);
    float shift=clamp(sqrt(y)-sqrt(a),-.075,.075);
    shift=clamp(shift,-min(rgb.r,min(rgb.g,rgb.b)),1.-max(rgb.r,max(rgb.g,rgb.b)));
    color=vec4(rgb+shift,1.);
    }
    if(compare&&uv.x<.5)color=texture(frame,uv);
    if(compare&&abs(uv.x-.5)<.001)color=vec4(.45,.92,.78,1.);
   }`)
   gl.clean=gl.getUniformLocation(edgeProgram,'clean')
   gl.edgeSplit=gl.getUniformLocation(edgeProgram,'compare')
  }
  gl.useProgram(edgeProgram)
  gl.uniform1i(gl.clean,filter.value==='Clean')
  gl.uniform1i(gl.edgeSplit,split.checked)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.useProgram(program)
 }
 // Holds a picture between two passes.
 function buffer(w,h){
  if(!fbo){fbo=gl.createFramebuffer();enhanced=texture()}
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
  if(w!==bufferW||h!==bufferH){
   gl.bindTexture(gl.TEXTURE_2D,enhanced)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
   gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,enhanced,0)
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Filter buffer unavailable')
   bufferW=w;bufferH=h
  }
 }
 // Enlarges with a bicubic curve in five samples, then sharpens at the final size.
 // The sharpening is weakest where contrast is already high, so edges gain no halos.
 function crisp(w,h){
  if(!cubicProgram){
   cubicProgram=build(`precision highp float;
   uniform sampler2D frame;in vec2 uv;out vec4 color;
   void main(){
    vec2 size=vec2(textureSize(frame,0)),p=uv*size,c=floor(p-.5)+.5,f=p-c;
    vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f);
    vec2 w=w1+w2,a=(c-1.)/size,b=(c+w2/w)/size,d=(c+2.)/size;
    float top=w.x*w0.y,left=w0.x*w.y,mid=w.x*w.y,right=w3.x*w.y,low=w.x*w3.y;
    // The four corners weigh almost nothing and are left out.
    vec3 sum=texture(frame,vec2(b.x,a.y)).rgb*top+texture(frame,vec2(a.x,b.y)).rgb*left+texture(frame,b).rgb*mid+texture(frame,vec2(d.x,b.y)).rgb*right+texture(frame,vec2(b.x,d.y)).rgb*low;
    // Staying within the four nearest pixels prevents halos around subtitles.
    ivec2 i=ivec2(c),m=ivec2(size)-1;
    vec3 A=texelFetch(frame,clamp(i,ivec2(0),m),0).rgb,B=texelFetch(frame,clamp(i+ivec2(1,0),ivec2(0),m),0).rgb;
    vec3 C=texelFetch(frame,clamp(i+ivec2(0,1),ivec2(0),m),0).rgb,D=texelFetch(frame,clamp(i+1,ivec2(0),m),0).rgb;
    color=vec4(clamp(sum/(top+left+mid+right+low),min(min(A,B),min(C,D)),max(max(A,B),max(C,D))),1.);
   }`)
   sharpProgram=build(`precision highp float;
   uniform sampler2D frame;uniform sampler2D original;uniform bool compare;in vec2 uv;out vec4 color;
   void main(){
    ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(frame,0)-1;
    vec3 a=texelFetch(frame,p,0).rgb;
    vec3 l=texelFetch(frame,max(p-ivec2(1,0),ivec2(0)),0).rgb;
    vec3 r=texelFetch(frame,min(p+ivec2(1,0),m),0).rgb;
    vec3 u=texelFetch(frame,max(p-ivec2(0,1),ivec2(0)),0).rgb;
    vec3 b=texelFetch(frame,min(p+ivec2(0,1),m),0).rgb;
    vec3 lo=min(a,min(min(l,r),min(u,b))),hi=max(a,max(max(l,r),max(u,b)));
    vec3 w=-.14*sqrt(clamp(min(lo,1.-hi)/max(hi,.001),0.,1.));
    color=vec4(clamp((a+(l+r+u+b)*w)/(1.+4.*w),lo-.02,hi+.02),1.);
    if(compare&&uv.x<.5)color=texture(original,uv);
    if(compare&&abs(uv.x-.5)<.001)color=vec4(.45,.92,.78,1.);
   }`)
   gl.useProgram(sharpProgram)
   gl.uniform1i(gl.getUniformLocation(sharpProgram,'original'),1)
   gl.sharpSplit=gl.getUniformLocation(sharpProgram,'compare')
  }
  buffer(w,h)
  gl.bindTexture(gl.TEXTURE_2D,source)
  gl.useProgram(cubicProgram)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.bindTexture(gl.TEXTURE_2D,enhanced)
  gl.useProgram(sharpProgram)
  gl.uniform1i(gl.sharpSplit,split.checked)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.useProgram(program)
 }
 function detail(w,h){
  if(!detailProgram){
   detailProgram=build(`precision highp float;
   uniform sampler2D frame;out vec4 color;
   void main(){
    ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(frame,0)-1;
    vec3 a=texelFetch(frame,p,0).rgb;
    vec3 l=texelFetch(frame,max(p-ivec2(1,0),ivec2(0)),0).rgb;
    vec3 r=texelFetch(frame,min(p+ivec2(1,0),m),0).rgb;
    vec3 u=texelFetch(frame,max(p-ivec2(0,1),ivec2(0)),0).rgb;
    vec3 b=texelFetch(frame,min(p+ivec2(0,1),m),0).rgb;
    vec3 lo=min(a,min(min(l,r),min(u,b)));
    vec3 hi=max(a,max(max(l,r),max(u,b)));
    float gain=.45*smoothstep(.04,.18,dot(hi-lo,vec3(.2126,.7152,.0722)));
    vec3 delta=(a-(l+r+u+b)*.25)*gain;
    color=vec4(clamp(a+clamp(delta,vec3(-.10),vec3(.10)),lo,hi),1.);
   }`)
  }
  buffer(w,h)
  gl.bindTexture(gl.TEXTURE_2D,source)
  gl.useProgram(detailProgram)
  gl.viewport(0,0,w,h)
  gl.drawArrays(gl.TRIANGLES,0,3)
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  gl.useProgram(program)
  gl.viewport(0,0,c.width,c.height)
  gl.bindTexture(gl.TEXTURE_2D,enhanced)
 }
 const stage=c.parentElement
 let boxW=stage.clientWidth,boxH=stage.clientHeight
 const ceiling=()=>['Detail','Edge','Clean','Crisp'].includes(filter.value)?3:2
 function reset(){last=slow=good=0;level=ceiling()}
 reset()
 function schedule(){
  if(callback===null&&!failed&&mode.value!=='Native'&&!document.hidden)
   callback=v.requestVideoFrameCallback(draw)
 }
 function refresh(){
  if(failed||mode.value==='Native'){native();return}
  if(!document.hidden&&v.readyState>=2&&v.videoWidth)render()
  schedule()
 }
 function cancel(){
  if(callback!==null)v.cancelVideoFrameCallback(callback)
  callback=null
 }
 function fallback(){failed=true;cancel();native()}
 c.onwebglcontextlost=fallback
 mode.onchange=()=>{reset();cancel();refresh()}
 filter.onchange=()=>{
  if(mode.value==='Native')mode.value='Auto'
  mode.onchange()
 }
 split.onchange=refresh
 const seen=()=>{reset();cancel();refresh()},sizes=new ResizeObserver(([entry])=>{
  boxW=entry.contentRect.width;boxH=entry.contentRect.height
  if(mode.value==='Auto')refresh()
 })
 document.addEventListener('visibilitychange',seen);sizes.observe(stage)
 function draw(now,metadata){
  callback=null
  if(failed||document.hidden||mode.value==='Native')return
  if(mode.value==='Auto'){
   // A long interval alone can mean a static screen. Count missed frames instead.
   const drops=v.getVideoPlaybackQuality?.().droppedVideoFrames??0
   if(last){
    const missed=metadata.presentedFrames>last+1||drops>dropped
    slow=missed?slow+2:Math.max(0,slow-1);good=missed?0:good+1
    if(slow>=10&&level){level--;slow=good=0}
    if(good>=300&&level<ceiling()){level++;good=0}
   }
   last=metadata.presentedFrames;dropped=drops
  }
  if(v.videoWidth&&v.readyState>=2)render()
  schedule()
 }
 function render(){
  const auto=mode.value==='Auto'
  const h=auto?[0,720,1080,1080][level]:parseInt(mode.value)
  if(!h){hideGPU();if(!c.hidden||label.textContent!=='Native playback')native();return}
  try{
   const inputW=v.videoWidth,inputH=v.videoHeight
   const ratio=Math.abs(inputW/inputH-16/9)<.005?16/9:inputW/inputH
   const scale=auto?window.devicePixelRatio:1
   const outH=Math.min(h,h*16/9/ratio,auto?Math.max(1,boxH)*scale:Infinity,auto?Math.max(1,boxW)*scale/ratio:Infinity)
   const w=Math.max(1,Math.round(outH*ratio)),height=Math.max(1,Math.round(outH))
   if(auto&&w<inputW*1.05&&height<inputH*1.05){
    hideGPU()
    if(!c.hidden||label.textContent!=='Native · no enlargement needed'){
     c.hidden=true;label.textContent='Native · no enlargement needed'
    }
    return
   }
   if(filter.value==='GPU'&&!unavailable){
    prepare()
    if(gpu){
     try{
      gpu.draw(v,w,height,split.checked)
      c.hidden=true;gpu.canvas.hidden=false
      const text=w+' × '+height+' · WebGPU Fast'+(split.checked?' · Left linear / right filtered':'')
      if(label.textContent!==text)label.textContent=text
      return
     }catch(e){failure(e);console.warn('WebGPU draw failed',e.message);unavailable=true}
    }
   }
   hideGPU()
   if(!gl)init()
   if(c.height!==height||c.width!==w){c.width=w;c.height=height;gl.viewport(0,0,w,height)}
   gl.bindTexture(gl.TEXTURE_2D,source)
   if(uploadW!==inputW||uploadH!==inputH){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v)
    uploadW=inputW;uploadH=inputH
   }else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,v)
   const detailed=filter.value==='Detail'&&(!auto||level===3)
   const single=(filter.value==='Edge'||filter.value==='Clean')&&(!auto||level===3)
   const crisped=filter.value==='Crisp'&&(!auto||level===3)
   const timed=beginTiming()
   try{
   if(single)edge()
   else if(crisped)crisp(w,height)
   else{
   if(detailed)detail(inputW,inputH)
   gl.uniform1i(gl.linearOnly,filter.value==='Linear')
   gl.uniform1i(gl.compare,split.checked);gl.drawArrays(gl.TRIANGLES,0,3)
   }
   }finally{if(timed)gl.endQuery(timer.TIME_ELAPSED_EXT)}
   if(c.hidden)c.hidden=false
   const text=w+' × '+height+' · '+(single||crisped?filter.value:detailed?'Detail':filter.value==='Linear'?'Linear':filter.value==='GPU'?'Fast · WebGL fallback':'Fast')+(split.checked?' · Left linear / right filtered':'')
   if(timed)queryDisplay=text
   if(label.textContent!==text)label.textContent=text
  }catch(e){console.warn(e);fallback()}
 }
 if(v.requestVideoFrameCallback)schedule();else fallback()
 // For pages that show many videos over time. Browsers allow only a few WebGL contexts at once.
 return {refresh,stop(){
  failed=true;cancel();sizes.disconnect();document.removeEventListener('visibilitychange',seen)
  c.onwebglcontextlost=null;gl?.getExtension('WEBGL_lose_context')?.loseContext()
 }}
}
