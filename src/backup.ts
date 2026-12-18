import {Capacitor} from '@capacitor/core';
import {normalizeState,type State} from './storage';
const MAX_BACKUP=8_000_000;
type Snapshot={appName:'Cpp Lab';version:1;exportedAt:string;data:State};
const serializeBackup=(data:State,exportedAt:string)=>{const {draft:_draft,input:_input,...snapshot}=data;return JSON.stringify({appName:'Cpp Lab',version:1,exportedAt,data:snapshot},null,2);};
export function backupText(data:State){const text=serializeBackup(data,new Date().toISOString());if(new TextEncoder().encode(text).length>MAX_BACKUP)throw new Error('This workspace is too large for one backup. Export important source files individually.');return text;}
export function parseBackup(text:string):Snapshot{
 if(text.length>MAX_BACKUP||new TextEncoder().encode(text).length>MAX_BACKUP)throw new Error('This backup is too large.');
 let raw;try{raw=JSON.parse(text);}catch{throw new Error('This file is not valid JSON.');}
 if(raw?.appName!=='Cpp Lab'||raw.version!==1||typeof raw.exportedAt!=='string'||!Number.isFinite(new Date(raw.exportedAt).getTime()))throw new Error('Choose a Cpp Lab backup made from Backup & restore.');
 const data=normalizeState(raw.data);
 if(!Array.isArray(raw.data.programs)||raw.data.programs.length!==data.programs.length||data.programs.some((p,i)=>p.code!==raw.data.programs[i].code||p.input!==raw.data.programs[i].input))throw new Error('Some program content in this backup is missing or larger than Cpp Lab supports. Nothing was restored.');
 if(raw.data.projectFolders!==undefined&&(!Array.isArray(raw.data.projectFolders)||JSON.stringify(raw.data.projectFolders.map((f:unknown)=>{if(!f||typeof f!=='object')return null;const n=f as Record<string,unknown>;return {id:n.id,name:n.name,parentId:n.parentId};}))!==JSON.stringify(data.projectFolders)||data.programs.some((p,i)=>(p.folderId??null)!==(raw.data.programs[i].folderId??null))))throw new Error('The project folder structure is invalid. Nothing was restored.');
 return {...raw,data};
}
const dbName='cpp-lab-backups', storeName='snapshots', autoPrefix='auto:';
function database(){return new Promise<IDBDatabase>((resolve,reject)=>{const op=indexedDB.open(dbName,1);op.onerror=()=>reject(op.error);op.onupgradeneeded=()=>op.result.createObjectStore(storeName);op.onsuccess=()=>resolve(op.result);});}
async function browserTxn<T>(mode:IDBTransactionMode,apply:(os:IDBObjectStore)=>IDBRequest<T>):Promise<T>{const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction(storeName,mode),op=apply(tx.objectStore(storeName));tx.oncomplete=()=>resolve(op.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}}
async function slotGet(index:number){if(Capacitor.isNativePlatform()){const {Filesystem,Directory,Encoding}=await import('@capacitor/filesystem');const r=await Filesystem.readFile({path:`backups/auto-${index}.json`,directory:Directory.Data,encoding:Encoding.UTF8});return String(r.data);}return await browserTxn('readonly',os=>os.get(autoPrefix+index)) as string|undefined;}
async function slotPut(index:number,text:string){if(Capacitor.isNativePlatform()){const {Filesystem,Directory,Encoding}=await import('@capacitor/filesystem');await Filesystem.writeFile({path:`backups/auto-${index}.json`,directory:Directory.Data,encoding:Encoding.UTF8,data:text,recursive:true});return;}await browserTxn('readwrite',os=>os.put(text,autoPrefix+index));}
export async function autoBackups(){const rows=await Promise.all(Array.from({length:3},async(_,i)=>{try{const raw=await slotGet(i);if(!raw)return null;const backup=parseBackup(raw);const old=JSON.parse(raw).data;if(Object.hasOwn(old,'goal')||Object.hasOwn(old.stats??{},'days'))await slotPut(i,serializeBackup(backup.data,backup.exportedAt)).catch(()=>{});return {slot:i,backup};}catch{return null;}}));return rows.filter((x):x is NonNullable<typeof x>=>x!==null).sort((a,b)=>Date.parse(b.backup.exportedAt)-Date.parse(a.backup.exportedAt));}
let pending:Promise<unknown>=Promise.resolve();
export function createAutoBackup(data:State,force=false){
 const job=pending.catch(()=>{}).then(async()=>{if(!data.setup)return false;const existing=await autoBackups();if(!force&&existing[0]&&Date.now()-Date.parse(existing[0].backup.exportedAt)<15*60*1000)return false;
 const occupied=new Set(existing.map(r=>r.slot));let slot=existing.length<3?[0,1,2].find(i=>!occupied.has(i))!:existing[2].slot;
 const raw=backupText(data);await slotPut(slot,raw);return true;});
 pending=job;return job;
}
