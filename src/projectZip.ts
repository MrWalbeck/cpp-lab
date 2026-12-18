import {isInside,workspacePath,type Workspace} from './workspaceTree';
export const MAX_PROJECT_ZIP=8*1024*1024;
const enc=new TextEncoder();
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let bit=0;bit<8;bit++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc32=(data:Uint8Array)=>{let c=0xffffffff;for(const x of data)c=(c>>>8)^table[(c^x)&255];return (c^0xffffffff)>>>0;};
function allocate(size:number){const data=new Uint8Array(size),view=new DataView(data.buffer);return {data,u16:(offset:number,value:number)=>view.setUint16(offset,value,true),u32:(offset:number,value:number)=>view.setUint32(offset,value,true)};}
export function projectZip(w:Workspace,folderId:string|null){
 const root=folderId===null?undefined:w.folders.find(f=>f.id===folderId);if(folderId!==null&&!root)throw Error('That folder is no longer available.');
 const stem=root?workspacePath(w.folders,root.id):'';const inside=(id:string|null)=>!root||isInside(id,root.id,w.folders);
 const relative=(value:string)=>stem?value.slice(stem.length+1):value;
 const entries=[...w.folders.filter(f=>f.id!==folderId&&inside(f.id)).map(f=>({path:relative(workspacePath(w.folders,f.id))+'/',body:'',directory:true})),...w.programs.filter(f=>inside(f.folderId??null)).map(f=>({path:relative([workspacePath(w.folders,f.folderId??null),f.name].filter(Boolean).join('/')),body:f.code,directory:false}))].sort((a,b)=>a.path.localeCompare(b.path,'en'));
 const names=new Set<string>();const local:Uint8Array<ArrayBuffer>[]=[],central:Uint8Array<ArrayBuffer>[]=[];let localSize=0,centralSize=0;
 for(const f of entries){
  const seg=f.path.replace(/\/$/,'').split('/');const key=seg.join('/').normalize('NFC').toLowerCase();if(seg.some(x=>!x||x==='.'||x==='..'||/[\\:\u0000-\u001f]/.test(x))||names.has(key))throw Error('Some names in this folder cannot be exported safely. Rename the conflicting items first.');names.add(key);
  const name=enc.encode(f.path),body=enc.encode(f.body),crc=crc32(body),a=allocate(30+name.length),b=allocate(46+name.length);
  a.u32(0,0x04034b50);a.u16(4,20);a.u16(6,0x800);a.u16(12,33);a.u32(14,crc);a.u32(18,body.length);a.u32(22,body.length);a.u16(26,name.length);a.data.set(name,30);
  b.u32(0,0x02014b50);b.u16(4,20);b.u16(6,20);b.u16(8,0x800);b.u16(14,33);b.u32(16,crc);b.u32(20,body.length);b.u32(24,body.length);b.u16(28,name.length);b.u32(38,f.directory?0x10:0);b.u32(42,localSize);b.data.set(name,46);
  localSize+=a.data.length+body.length;centralSize+=b.data.length;if(localSize+centralSize+22>MAX_PROJECT_ZIP)throw Error('This project is too large for one export. Choose a smaller folder.');
  local.push(a.data,body);central.push(b.data);
 }
 const e=allocate(22);e.u32(0,0x06054b50);e.u16(8,entries.length);e.u16(10,entries.length);e.u32(12,centralSize);e.u32(16,localSize);
 return {name:(root?.name??'Cpp Lab workspace')+'.zip',parts:[...local,...central,e.data]};
}
