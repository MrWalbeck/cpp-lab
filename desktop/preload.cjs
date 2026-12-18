'use strict';
const { contextBridge, ipcRenderer } = require('electron');
if (process.isMainFrame) window.addEventListener('DOMContentLoaded', () => {
 const root=document.documentElement;
 const update=()=>ipcRenderer.send('cpplab:window-theme',root.dataset.theme==='light'?'light':'dark');
 new MutationObserver(update).observe(root,{attributes:true,attributeFilter:['data-theme']});
 update();
});

if (process.isMainFrame) contextBridge.exposeInMainWorld('cppLabFiles',{saveCopy:(name,code)=>ipcRenderer.invoke('cpplab:save-source-copy',name,code),saveArchive:(name,base64)=>ipcRenderer.invoke('cpplab:save-project-archive',name,base64)});

if (process.isMainFrame && process.platform==='win32') contextBridge.exposeInMainWorld('cppLabNative',{
 status:()=>ipcRenderer.invoke('cpplab:native-status'),
 prepare:()=>ipcRenderer.invoke('cpplab:native-prepare'),
 setting:enabled=>ipcRenderer.invoke('cpplab:native-setting',enabled),
 run:(id,code,input,standard)=>ipcRenderer.invoke('cpplab:native-run',id,code,input,standard),
 stop:id=>ipcRenderer.send('cpplab:native-stop',id),
 onRunning:callback=>{const handler=(_event,id,result)=>callback(id,result);ipcRenderer.on('cpplab:native-running',handler);return ()=>ipcRenderer.removeListener('cpplab:native-running',handler);}
});

if (process.isMainFrame && process.platform==='win32') contextBridge.exposeInMainWorld('cppLabUpdates',{
 check:()=>ipcRenderer.invoke('cpplab:update-check'),
 content:()=>ipcRenderer.invoke('cpplab:update-content'),
 download:()=>ipcRenderer.invoke('cpplab:update-download'),
 open:()=>ipcRenderer.invoke('cpplab:update-open')
});
