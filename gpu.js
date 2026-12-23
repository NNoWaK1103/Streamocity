// Sampling an external video texture avoids an explicit WebGL video upload.
// The browser decides whether its decoder surface can be shared without a copy.
export async function createGPU(lost){
 const failed=(stage,cause)=>Object.assign(new Error(stage,{cause}),{stage})
 let stage='API unavailable'
 try{
 if(!navigator.gpu)throw Error()
 stage='adapter unavailable'
 const adapter=await navigator.gpu?.requestAdapter({powerPreference:'low-power'})
 if(!adapter)throw Error('WebGPU adapter unavailable')
 stage='device request failed'
 const device=await adapter.requestDevice()
 const canvas=document.createElement('canvas')
 stage='canvas setup failed'
 const context=canvas.getContext('webgpu')
 const format=navigator.gpu.getPreferredCanvasFormat()
 context.configure({device,format,alphaMode:'opaque'})
 stage='shader or pipeline setup failed'
 const module=device.createShaderModule({code:`
 @group(0) @binding(0) var video:texture_external;
 @group(0) @binding(1) var linearSampler:sampler;
 @group(0) @binding(2) var<uniform> config:vec4f;
 @vertex fn vs(@builtin(vertex_index) id:u32)->@builtin(position) vec4f{
  let p=array<vec2f,3>(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));
  return vec4f(p[id],0,1);
 }
 @fragment fn fs(@builtin(position) point:vec4f)->@location(0) vec4f{
  let uv=point.xy/config.xy;
  let dim=vec2f(textureDimensions(video));
  let t=fract(uv*dim-0.5);
  let bias=t*(1.-t)*(2.*t-1.)*.85;
  let coord=select(uv+bias/dim,uv,config.z>0.&&uv.x<.5);
  let c=textureSampleBaseClampToEdge(video,linearSampler,coord);
  return select(c,vec4f(.45,.92,.78,1.),config.z>0.&&abs(uv.x-.5)<.001);
 }`})
 const pipeline=await device.createRenderPipelineAsync({layout:'auto',vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint:'fs',targets:[{format}]}})
 const layout=pipeline.getBindGroupLayout(0)
 const sampler=device.createSampler({magFilter:'linear',minFilter:'linear'})
 const buffer=device.createBuffer({size:16,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})
 let oldSplit,useFrame=false
 device.lost.then(e=>lost(failed('device lost',e)))
 device.addEventListener('uncapturederror',e=>lost(failed('GPU validation error',e)),{once:true})
 return {canvas,draw(v,w,h,split){
  stage='draw setup failed'
  try{
  if(canvas.width!==w||canvas.height!==h||oldSplit!==split){
  if(canvas.width!==w)canvas.width=w
   if(canvas.height!==h)canvas.height=h
   oldSplit=split
   device.queue.writeBuffer(buffer,0,new Float32Array([w,h,+split,0]))
  }
  stage='video texture import failed'
  let texture,frame
  if(!useFrame){
   try{texture=device.importExternalTexture({source:v})}catch{useFrame=true}
  }
  if(useFrame){
   frame=new VideoFrame(v)
   try{texture=device.importExternalTexture({source:frame})}catch(e){frame.close();throw e}
  }
  try{
  stage='draw submission failed'
  const group=device.createBindGroup({layout,entries:[
   {binding:0,resource:texture},
   {binding:1,resource:sampler},{binding:2,resource:{buffer}}]})
  const encoder=device.createCommandEncoder()
  const pass=encoder.beginRenderPass({colorAttachments:[{view:context.getCurrentTexture().createView(),loadOp:'clear',storeOp:'store',clearValue:[0,0,0,1]}]})
  pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.draw(3);pass.end()
  device.queue.submit([encoder.finish()])
  }finally{frame?.close()}
  }catch(e){throw failed(stage,e)}
 }}
 }catch(e){throw failed(stage,e)}
}
