import {MAX_PROGRAMS,createProgram,normalizeFilename,type Program} from './programs';
export type Folder={id:string;name:string;parentId:string|null};
export type Workspace={folders:Folder[];programs:Program[]};
export const MAX_FOLDERS=150;
const ID=/^[A-Za-z0-9-]{1,48}$/;
const FORBIDDEN=/[/\\<>:"|?*\u0000-\u001f\u007f]/;
const RESERVED=/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;
const fold=(name:string)=>name.normalize('NFC').toLowerCase();
const parent=(p:Program)=>p.folderId??null;
export function folderName(text:string){
 const name=text.trim().normalize('NFC');
 return !name||name.length>80||name.startsWith('.')||name.endsWith('.')||FORBIDDEN.test(name)||RESERVED.test(name)?null:name;
}
function index(folders:Folder[]){return new Map(folders.map(f=>[f.id,f]));}
function pathIn(id:string|null,byId:Map<string,Folder>){
 const seen=new Set<string>(),parts:string[]=[];
 for(let n=id;n;){const f=byId.get(n);if(!f||seen.has(n))return null;seen.add(n);parts.unshift(f.name);n=f.parentId;}
 const value=parts.join('/');return parts.length<=12&&value.length<=200?value:null;
}
export function workspacePath(folders:Folder[],id:string|null){return pathIn(id,index(folders))??'';}
export function isInside(id:string|null,ancestor:string,folders:Folder[]){
 const byId=index(folders),seen=new Set<string>();
 for(let n=id;n&&!seen.has(n);n=byId.get(n)?.parentId??null){if(n===ancestor)return true;seen.add(n);}
 return false;
}
function distinct(w:Workspace,id:string|null,name:string,exclude?:string){return !w.folders.some(f=>f.id!==exclude&&f.parentId===id&&fold(f.name)===fold(name))&&!w.programs.some(p=>p.id!==exclude&&parent(p)===id&&fold(p.name)===fold(name));}
function validateLayout(w:Workspace){
 const byId=index(w.folders);if(byId.size!==w.folders.length||w.folders.length>MAX_FOLDERS||w.programs.some(p=>byId.has(p.id)))return false;
 return w.folders.every(f=>ID.test(f.id)&&folderName(f.name)===f.name&&pathIn(f.id,byId)!==null&&distinct(w,f.parentId,f.name,f.id))&&w.programs.every(p=>!p.folderId||byId.has(p.folderId)&&distinct(w,p.folderId,p.name,p.id));
}
export function openWorkspace(raw:unknown,programs:Program[]):Workspace{
 // V1 stored an optional flat label. Preserve labels we cannot safely interpret as a single folder name.
 if(raw===undefined){
  const w:Workspace={folders:[],programs:[]};const roots=new Map<string,Folder>();
  const rootFiles=new Set(programs.filter(p=>!p.folder||!folderName(p.folder)).map(p=>fold(p.name)));
  for(const p of programs){
   const name=folderName(p.folder);
   if(!name||rootFiles.has(fold(name))){w.programs.push({...p,folderId:undefined});continue;}
   const k=fold(name);let f=roots.get(k);
   if(!f){let n=roots.size+1;while(programs.some(p=>p.id===`old-folder-${n}`)||w.folders.some(f=>f.id===`old-folder-${n}`))n++;f={id:`old-folder-${n}`,name,parentId:null};w.folders.push(f);roots.set(k,f);}
   w.programs.push({...p,folderId:distinct(w,f.id,p.name)?f.id:undefined});
  }
  return w;
 }
 const folders=Array.isArray(raw)?raw.slice(0,MAX_FOLDERS).flatMap((f):Folder[]=>f&&typeof f.id==='string'&&typeof f.name==='string'&&(f.parentId===null||typeof f.parentId==='string')?[{id:f.id,name:f.name,parentId:f.parentId}]:[]):[];
 const byId=index(folders);
 const w:Workspace={folders,programs:programs.map(p=>(!p.folderId||byId.has(p.folderId))?p:{...p,folderId:undefined})};
 // If malformed metadata is encountered, keep the original programs and legacy labels rather than losing their code.
 return validateLayout(w)?w:{folders:[],programs:programs.map(p=>({...p,folderId:undefined}))};
}
function target(w:Workspace,id:string|null){if(id!==null&&!w.folders.some(f=>f.id===id))throw Error('That folder is no longer available.');}
function updateLegacy(w:Workspace){const byId=index(w.folders);return {...w,programs:w.programs.map(p=>({...p,folder:p.folderId?pathIn(p.folderId,byId)??p.folder:p.folder}))};}
export function addWorkspaceFolder(w:Workspace,location:string|null,text:string):Workspace{
 target(w,location);const name=folderName(text);if(!name)throw Error('Use a valid folder name.');
 if(w.folders.length>=MAX_FOLDERS)throw Error('This workspace has reached its folder limit.');
 if(!distinct(w,location,name))throw Error('That name is already in this folder.');
 const folders=[...w.folders,{id:crypto.randomUUID(),name,parentId:location}];
 if(!validateLayout({...w,folders}))throw Error('That folder path is too long or too deeply nested.');return {...w,folders};
}
export function addWorkspaceFile(w:Workspace,location:string|null,text:string,source=''):{workspace:Workspace;file:Program}{
 target(w,location);const name=normalizeFilename(text);if(!name||name.endsWith('.')||RESERVED.test(name))throw Error('Use a valid source filename, such as main.cpp.');
 if(w.programs.length>=MAX_PROGRAMS)throw Error(`This device can store up to ${MAX_PROGRAMS} files.`);
 if(!distinct(w,location,name))throw Error('That name is already in this folder.');
 const file={...createProgram(name,source),folder:workspacePath(w.folders,location),folderId:location??undefined};return {workspace:{...w,programs:[...w.programs,file]},file};
}
export function changeWorkspaceEntry(w:Workspace,id:string,location:string|null,text:string):Workspace{
 target(w,location);const f=w.folders.find(x=>x.id===id),p=w.programs.find(x=>x.id===id);if(!f&&!p)throw Error('That item is no longer available.');
 const name=f?folderName(text):normalizeFilename(text);if(!name||RESERVED.test(name))throw Error(`Use a valid ${f?'folder':'file'} name.`);
 if(f&&isInside(location,id,w.folders))throw Error('A folder cannot be moved inside itself.');
 if(!distinct(w,location,name,id))throw Error('That name is already in this folder.');
 if(f){const next={...w,folders:w.folders.map(x=>x.id===id?{...x,name,parentId:location}:x)};if(!validateLayout(next))throw Error('That folder path is too long or too deeply nested.');return updateLegacy(next);}
 return {...w,programs:w.programs.map(x=>x.id===id?{...x,name,folderId:location??undefined,folder:workspacePath(w.folders,location)}:x)};
}


// Older surfaces still supply a plain folder label. Attach those edits to the tree
// if an unambiguous target is known; keep the old label on unresolved root files.
export function reconcileLegacyFolders(existing:Workspace,programs:Program[]):Workspace{
 const folders=[...existing.folders],byFile=new Map(existing.programs.map(p=>[p.id,p]));
 const completed:Program[]=[];
 for(const p of programs){
  const former=byFile.get(p.id),changed=former&&p.folder!==former.folder;
  if((former&&!changed)||(!changed&&p.folderId)){completed.push(p);continue;}
  if(!p.folder){completed.push({...p,folderId:undefined});continue;}
  const existingTarget=folders.find(f=>fold(workspacePath(folders,f.id))===fold(p.folder));
  let id=existingTarget?.id;
  const unambiguous=folderName(p.folder);
  if(!id&&unambiguous&&folders.length<MAX_FOLDERS&&distinct({folders,programs},null,unambiguous)){
   id=crypto.randomUUID();folders.push({id,name:unambiguous,parentId:null});
  }
  const other=programs.some(f=>f.id!==p.id&&id!==undefined&&(f.folderId===id||(!f.folderId&&fold(f.folder)===fold(p.folder)))&&fold(f.name)===fold(p.name));
  completed.push({...p,folderId:!other?id:undefined});
 }
 return {folders,programs:completed};
}
