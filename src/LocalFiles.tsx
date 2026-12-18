import {useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Download,FolderOpen,Upload} from 'lucide-react';
import type {State} from './storage';
import {MAX_CODE,MAX_PROGRAMS,createProgram,fileSuffix,normalizeFilename,uniqueFilename} from './programs';
import {saveLocalCopy} from './exportFile';
export default function LocalFiles({data,update,makeCopy=false}:{data:State;update:(p:Partial<State>)=>void;makeCopy?:boolean}) {
 const nav=useNavigate(), single=useRef<HTMLInputElement>(null);
 const desktop=location.protocol==='cpplab:'&&location.hostname==='app';
 const [picked,setPicked]=useState<File[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const active=data.programs.find(p=>p.id===data.activeProgramId);
 async function open(file:File){
  if(busy)return;
  if(data.programs.length>=MAX_PROGRAMS){setMessage(`This device can store up to ${MAX_PROGRAMS} programs.`);return;}
  const name=normalizeFilename(file.name);if(!name||!fileSuffix.test(file.name)||file.size>MAX_CODE*4){setMessage('Choose a supported C++ source, header or .txt file under 800 KB.');return;}
  setBusy(true);setMessage('');
  try{
   const code=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
   if(code.length>MAX_CODE||code.includes('\0')){setMessage('The file must be UTF-8 text, up to 200,000 characters.');return;}
   const folder=file.webkitRelativePath.split('/').slice(0,-1).join('/');
   const copy=createProgram(uniqueFilename(data.programs,name),code,folder);
   update({programs:[...data.programs,copy],activeProgramId:copy.id});setPicked([]);nav('/editor');
  }catch{setMessage('Could not read that file as UTF-8 text.');}finally{setBusy(false);}
 }
 return <div className="local-files"><div className="local-file-actions">
 <button className="secondary" disabled={busy} onClick={()=>single.current?.click()}><Upload size={15}/> Open file</button>
 <input ref={single} type="file" accept=".cpp,.cc,.cxx,.c,.h,.hh,.hpp,.hxx,.txt,text/plain" hidden onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void open(file);}}/>
 {desktop&&<><button className="secondary" disabled={busy} onClick={e=>{const input=e.currentTarget.nextElementSibling as HTMLInputElement|null;input?.click();}}><FolderOpen size={15}/> Open folder</button><input type="file" multiple hidden ref={el=>el?.setAttribute('webkitdirectory','')} onChange={e=>{const files=Array.from(e.currentTarget.files??[]).filter(f=>fileSuffix.test(f.name));e.currentTarget.value='';setPicked(files.slice(0,500));setMessage(files.length===0?'No supported source or text files in this folder.':files.length>500?'Showing the first 500 matching files.':'');}}/></>}
 {makeCopy&&active&&<button className="secondary" disabled={busy} onClick={async()=>{setBusy(true);setMessage('');try{if(await saveLocalCopy(active.name,active.code))setMessage('Saved a copy.');}catch{setMessage('Could not save a copy.');}finally{setBusy(false);}}}><Download size={15}/> Save as</button>}
 </div>{picked.length>0&&<section className="folder-picks" aria-label="Files in selected folder"><div><strong>Files in folder</strong><button className="bare" onClick={()=>setPicked([])}>Close</button></div><ul>{picked.map(f=><li key={f.webkitRelativePath}><button className="bare" disabled={busy} title={f.webkitRelativePath} onClick={()=>void open(f)}>{f.webkitRelativePath}</button></li>)}</ul></section>}
 {message&&<p role="status">{message}</p>}</div>;
}
