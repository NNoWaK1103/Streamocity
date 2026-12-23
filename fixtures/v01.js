export function renderer(v,c,mode,split,label){
 let gl,program,level=2,slow=0,good=0,last=0,dropped=0,failed=false
 const native=()=>{c.hidden=true;label.textContent='Native playback'+(failed?' · GPU filter unavailable':'')}
 function init(){
  gl=c.getContext('webgl2',{alpha:false,antialias:false,depth:false})
  program=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,`out vec2 uv;
  void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0.,1.);}`],
  [gl.FRAGMENT_SHADER,`precision highp float;
  uniform sampler2D frame;uniform bool compare;in vec2 uv;out vec4 color;
  void main(){
   vec2 d=1./vec2(textureSize(frame,0));
   vec3 a=texture(frame,uv).rgb;
   vec3 b=texture(frame,uv+vec2(d.x,0)).rgb;
   vec3 e=texture(frame,uv-vec2(d.x,0)).rgb;
   vec3 f=texture(frame,uv+vec2(0,d.y)).rgb;
   vec3 g=texture(frame,uv-vec2(0,d.y)).rgb;
   vec3 delta=a-(b+e+f+g)*.25;
   vec3 sharp=a+clamp(delta*.62,vec3(-.045),vec3(.045));
   color=vec4(compare&&uv.x<.5?a:sharp,1.);
   if(compare&&abs(uv.x-.5)<.001)color=vec4(.45,.92,.78,1.);
  }`]]){
   const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s)
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
   gl.attachShader(program,s)
  }
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link')
  gl.useProgram(program);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.compare=gl.getUniformLocation(program,'compare')
 }
 c.onwebglcontextlost=()=>{failed=true;native()}
 mode.onchange=()=>{level=2;slow=good=0}
 function draw(now){
  v.requestVideoFrameCallback(draw)
  if(failed||document.hidden||!v.videoWidth)return
  const q=v.getVideoPlaybackQuality()
  if(mode.value==='Auto'&&last){
   const late=now-last>52||q.droppedVideoFrames>dropped
   slow=late?slow+2:Math.max(0,slow-1);good=late?0:good+1
   if(slow>=10&&level){level--;slow=good=0}
   if(good>=300&&level<2){level++;good=0}
  }
  last=now;dropped=q.droppedVideoFrames
  const h=mode.value==='Auto'?[0,720,1080][level]:parseInt(mode.value)
  if(!h){if(!c.hidden||label.textContent!=='Native playback')native();return}
  try{
   if(!gl)init()
   const ratio=v.videoWidth/v.videoHeight,w=Math.round(Math.min(h*16/9,h*ratio)),height=Math.abs(ratio-16/9)<.005?h:Math.round(w/ratio)
   if(c.height!==height||c.width!==w){c.width=w;c.height=height;gl.viewport(0,0,w,height)}
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,v)
   gl.uniform1i(gl.compare,split.checked);gl.drawArrays(gl.TRIANGLES,0,3);c.hidden=false
   const text=w+' × '+height+(split.checked?' · Left original / right sharpened':' · GPU sharpening')
   if(label.textContent!==text)label.textContent=text
  }catch(e){console.warn(e);failed=true;native()}
 }
 if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(draw);else{failed=true;native()}
}
