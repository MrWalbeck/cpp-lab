import {Capacitor} from '@capacitor/core';
function downloadBlob(name:string,content:Blob){
 const url=URL.createObjectURL(content);const link=document.createElement('a');link.href=url;link.download=name;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1200);
}
export async function exportFile(name:string,content:string,type='text/plain'){
 if(Capacitor.isNativePlatform()){
  const {Filesystem,Directory,Encoding}=await import('@capacitor/filesystem');const {Share}=await import('@capacitor/share');
  const result=await Filesystem.writeFile({path:`exports/${name}`,data:content,directory:Directory.Cache,encoding:Encoding.UTF8,recursive:true});
  await Share.share({files:[result.uri],dialogTitle:'Save or share '+name});return;
 }
 downloadBlob(name,new Blob([content],{type}));
}
export async function exportImage(name:string,content:Blob){
 if(Capacitor.isNativePlatform()){
  const [{Filesystem,Directory},{Share}]=await Promise.all([import('@capacitor/filesystem'),import('@capacitor/share')]);
  const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(reader.error);reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(content);});
  const result=await Filesystem.writeFile({path:`exports/${name}`,data:base64,directory:Directory.Cache,recursive:true});
  await Share.share({files:[result.uri],dialogTitle:'Save or share image'});return;
 }
 downloadBlob(name,content);
}
export async function shareCodeText(title:string,text:string){
 if(Capacitor.isNativePlatform()){const {Share}=await import('@capacitor/share');await Share.share({title,text,dialogTitle:'Share code as text'});return 'Share opened.';}
 if(navigator.clipboard){await navigator.clipboard.writeText(text);return 'Code copied.';}
 throw new Error('Clipboard unavailable');
}

export async function saveLocalCopy(name:string,code:string){
 if(Capacitor.getPlatform()==='android'){
  const {registerPlugin}=await import('@capacitor/core');
  const files=registerPlugin<{saveCopy(options:{name:string;code:string}):Promise<{saved:boolean}>}>('LocalCodeFiles');
  return (await files.saveCopy({name,code})).saved;
 }
 const desktop=(window as Window&{cppLabFiles?:{saveCopy(name:string,code:string):Promise<boolean>}}).cppLabFiles;
 if(location.protocol==='cpplab:'&&location.hostname==='app'){
  if(!desktop)throw new Error('Save As unavailable');
  return desktop.saveCopy(name,code);
 }
 await exportFile(name,code);return false;
}

export async function exportProjectArchive(name:string,parts:BlobPart[]){
 const body=new Blob(parts,{type:'application/zip'});
 if(!/^[^./\\<>:"|?*\u0000-\u001f][^/\\<>:"|?*\u0000-\u001f]{0,79}\.zip$/i.test(name)||body.size>8*1024*1024)throw Error('This project cannot be exported as one ZIP.');
 const desktop=(window as Window&{cppLabFiles?:{saveArchive?(name:string,base64:string):Promise<boolean>}}).cppLabFiles;
 if(Capacitor.isNativePlatform()||desktop?.saveArchive){
  const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(reader.error);reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(body);});
  if(Capacitor.getPlatform()==='android'){
   const {registerPlugin}=await import('@capacitor/core');
   const files=registerPlugin<{saveArchive(options:{name:string;base64:string}):Promise<{saved:boolean}>}>('LocalCodeFiles');
   return (await files.saveArchive({name,base64})).saved;
  }
  if(!desktop?.saveArchive)throw Error('Save ZIP is not available on this device.');
  return desktop.saveArchive(name,base64);
 }
 downloadBlob(name,body);return true;
}
