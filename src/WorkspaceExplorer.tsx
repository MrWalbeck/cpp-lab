import {useEffect,useRef,useState,type FormEvent} from 'react';
import {FileCode2,Folder,FolderOpen,Plus,Upload,Archive,ChevronRight,Pencil} from 'lucide-react';
import type {State} from './storage';
import {MAX_CODE,fileSuffix} from './programs';
import {addWorkspaceFile,addWorkspaceFolder,changeWorkspaceEntry,isInside,workspacePath,type Folder as WorkspaceFolder,type Workspace} from './workspaceTree';
import {exportProjectArchive,saveLocalCopy} from './exportFile';
import {projectZip} from './projectZip';

type EditorFolderAction='new-folder'|'new-file'|'edit';
export default function WorkspaceExplorer({data,update,onOpenFile,initialFolder}:{initialFolder?:string;data:State;update:(p:Partial<State>)=>void;onOpenFile?:()=>void}){
 const chooser=useRef<HTMLInputElement>(null),scroller=useRef<HTMLDivElement>(null);
 const [chosen,setChosen]=useState<string|null>(initialFolder??data.programs.find(f=>f.id===data.activeProgramId)?.folderId??null),[selected,setSelected]=useState<string|null>(initialFolder??data.activeProgramId),[closed,setClosed]=useState<string[]>([]);
 const [mode,setMode]=useState<EditorFolderAction>(),[value,setValue]=useState(''),[destination,setDestination]=useState<string|null>(null),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const w:Workspace={folders:data.projectFolders,programs:data.programs}; const field=useRef<HTMLInputElement>(null);
 const item=w.folders.find(f=>f.id===selected)??w.programs.find(f=>f.id===selected);
 const current=w.programs.find(f=>f.id===data.activeProgramId);
 const folder=(id:string|null)=>w.folders.find(f=>f.id===id);
 const children=(id:string|null)=>w.folders.filter(f=>f.parentId===id).sort((a,b)=>a.name.localeCompare(b.name));
 const files=(id:string|null)=>w.programs.filter(f=>(f.folderId??null)===id).sort((a,b)=>a.name.localeCompare(b.name));
 const sync=(next:Workspace,active?:string)=>update({projectFolders:next.folders,programs:next.programs,...(active?{activeProgramId:active}:{})});
 const open=(fileId:string,under:string|null)=>{setSelected(fileId);setChosen(under);update({activeProgramId:fileId});onOpenFile?.();};
 useEffect(()=>{if(mode)field.current?.focus();},[mode]);
 const start=(kind:EditorFolderAction)=>{setMode(kind);setValue(kind==='edit'?item?.name??'':kind==='new-file'?'untitled.cpp':'');setDestination(kind==='edit'&&item?('parentId' in item?item.parentId:item.folderId??null):chosen);setNotice('');};
 const submit=(e:FormEvent)=>{e.preventDefault();if(!mode)return;try{
  if(mode==='new-folder') {const after=addWorkspaceFolder(w,destination,value);const f=after.folders.at(-1)!;sync(after);setChosen(f.id);setSelected(f.id);setClosed(x=>x.filter(id=>id!==destination));}
  else if(mode==='new-file'){const made=addWorkspaceFile(w,destination,value);sync(made.workspace,made.file.id);setChosen(destination);setSelected(made.file.id);setClosed(x=>x.filter(id=>id!==destination));onOpenFile?.();}
  else if(item){sync(changeWorkspaceEntry(w,item.id,destination,value));setChosen('parentId' in item?item.id:destination);setClosed(x=>x.filter(id=>id!==destination));}
  setMode(undefined);setNotice(mode==='edit'?'Changes saved.':mode==='new-folder'?'Folder created.':'Source file created.');
 }catch(e){setNotice(e instanceof Error?e.message:'Could not change this workspace.');}};
 const importFile=async(file:File)=>{if(busy)return;setBusy(true);setNotice('');try{
  if(!fileSuffix.test(file.name)||file.size>MAX_CODE*4)throw Error('Choose a C++ source, header or text file under 800 KB.');
  const code=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());if(code.length>MAX_CODE||code.includes('\0'))throw Error('Choose UTF-8 text up to 200,000 characters.');
  const made=addWorkspaceFile(w,chosen,file.name,code);sync(made.workspace,made.file.id);setSelected(made.file.id);setClosed(x=>x.filter(id=>id!==chosen));setNotice('Source copy imported.');onOpenFile?.();
 }catch(e){setNotice(e instanceof Error?e.message:'Could not import that file.');}finally{setBusy(false);}};
 const saveCopy=async()=>{if(!current||busy)return;setBusy(true);setNotice('');try{const saved=await saveLocalCopy(current.name,current.code);if(saved)setNotice('Saved a copy.');}catch{setNotice('Could not save a copy.');}finally{setBusy(false);}};
 const exportZip=async()=>{if(busy)return;setBusy(true);setNotice('');try{const zip=projectZip(w,chosen);const saved=await exportProjectArchive(zip.name,zip.parts);if(saved)setNotice('Project ZIP saved.');}catch(e){setNotice(e instanceof Error?e.message:'Could not export this project.');}finally{setBusy(false);}};
 const drawFolder=(f:WorkspaceFolder)=>{const expanded=!closed.includes(f.id);return <li key={f.id}><button type="button" className="explorer-item" aria-expanded={expanded} aria-pressed={selected===f.id} title={workspacePath(w.folders,f.id)} onClick={()=>{setChosen(f.id);setSelected(f.id);setClosed(prev=>expanded?[...prev,f.id]:prev.filter(x=>x!==f.id));}}><ChevronRight size={13} className={expanded?'is-open':''}/>{expanded?<FolderOpen size={15}/>:<Folder size={15}/>}<span>{f.name}</span></button>{expanded&&draw(f.id)}</li>;};
 function draw(id:string|null){const f=children(id),p=files(id);return f.length+p.length>0?<ul className="explorer-tree">{f.map(drawFolder)}{p.map(file=><li key={file.id}><button type="button" className="explorer-item explorer-file" aria-current={data.activeProgramId===file.id?'true':undefined} title={[workspacePath(w.folders,id),file.name].filter(Boolean).join('/')} onClick={()=>open(file.id,id)}><FileCode2 size={15}/><span>{file.name}</span></button></li>)}</ul>:<p className="explorer-empty">Empty folder</p>;}
 return <section className="workspace-explorer" aria-label="Project Explorer">
   <div className="explorer-context"><strong>Project Explorer</strong><button type="button" className="bare" aria-pressed={chosen===null} onClick={()=>{setChosen(null);setSelected(null);}}>Workspace root</button></div>
   <div className="explorer-actions"><button className="secondary" type="button" onClick={()=>start('new-folder')}><Folder size={15}/> New folder</button><button className="secondary" type="button" onClick={()=>start('new-file')}><Plus size={15}/> New file</button><button className="secondary" type="button" disabled={!item||busy} onClick={()=>start('edit')}><Pencil size={15}/> Rename / move</button></div>
   <div className="explorer-path" title={workspacePath(w.folders,chosen)}>{workspacePath(w.folders,chosen)||'Workspace root'}</div>
   {mode&&<form className="explorer-form" onSubmit={submit}><label>Name<input ref={field} value={value} required maxLength={80} onChange={e=>setValue(e.target.value)}/></label><label>Folder<select value={destination??''} onChange={e=>setDestination(e.target.value||null)}><option value="">Workspace root</option>{w.folders.filter(f=>mode!=='edit'||!item||!('parentId' in item)||!isInside(f.id,item.id,w.folders)).map(f=><option key={f.id} value={f.id}>{workspacePath(w.folders,f.id)}</option>)}</select></label><button className="primary" type="submit">{mode==='edit'?'Save changes':mode==='new-file'?'Create file':'Create folder'}</button><button className="bare" type="button" onClick={()=>{setMode(undefined);setNotice('');}}>Cancel</button></form>}
   <div ref={scroller} className="explorer-scroll" aria-label="Workspace tree">{draw(null)}</div>
   <div className="explorer-actions"><button className="secondary" type="button" disabled={busy} onClick={()=>chooser.current?.click()}><Upload size={15}/> Import file</button><input ref={chooser} hidden type="file" accept=".cpp,.cc,.cxx,.c,.h,.hh,.hpp,.hxx,.txt,text/plain" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importFile(file);}}/><button className="secondary" type="button" disabled={!current||busy} onClick={()=>void saveCopy()}>Save as</button><button className="secondary" type="button" disabled={busy} onClick={()=>void exportZip()}><Archive size={15}/> Export ZIP</button></div>
   {notice&&<p className="explorer-notice" role="status">{notice}</p>}
  </section>;
}
