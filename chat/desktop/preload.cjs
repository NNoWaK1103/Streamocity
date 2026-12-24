const {contextBridge,ipcRenderer}=require('electron')
// Only the app's own local pages get a bridge. The chat page gets nothing.
if(location.protocol==='file:')contextBridge.exposeInMainWorld('desktop',{connect:v=>ipcRenderer.invoke('connect',v),sources:again=>ipcRenderer.invoke('sources',!!again),pick:(id,audio)=>ipcRenderer.invoke('pick',id,audio)})
