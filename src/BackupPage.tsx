import {useEffect,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {ArchiveRestore,Download,History,Upload} from 'lucide-react';
import {autoBackups,backupText,createAutoBackup,parseBackup} from './backup';
import {exportFile} from './exportFile';
import {localDay,type State} from './storage';

type Snapshot=ReturnType<typeof parseBackup>;
type Preview={backup:Snapshot;label:string};

export default function BackupPage({data,update}:{data:State;update:(patch:Partial<State>)=>void}){
 const input=useRef<HTMLInputElement>(null),selection=useRef(0),restoring=useRef(false),navigate=useNavigate();
 const [saved,setSaved]=useState<Awaited<ReturnType<typeof autoBackups>>>([]);
 const [preview,setPreview]=useState<Preview>(),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const sync=()=>void autoBackups().then(setSaved);
 useEffect(sync,[]);
 const clearPreview=()=>{selection.current++;setPreview(undefined);setMessage('');};
 const chooseSnapshot=(backup:Snapshot)=>{if(!restoring.current){clearPreview();setPreview({backup,label:'Local snapshot'});}};
 const upload=async(file:File)=>{
  if(restoring.current)return;
  clearPreview();
  const id=selection.current;
  if(file.size>8_000_000){setMessage('That backup is too large.');return;}
  try{
   const backup=parseBackup(await file.text());
   if(id===selection.current)setPreview({backup,label:file.name});
  }catch(err){
   if(id===selection.current)setMessage(err instanceof Error?err.message:'Could not read this file.');
  }
 };
 const restore=async()=>{
  if(!preview||restoring.current)return;
  restoring.current=true;setBusy(true);
  try{
   await createAutoBackup(data,true);
   update(preview.backup.data);
   clearPreview();navigate('/profile');
  }catch{setMessage('Your current data could not be backed up, so nothing was restored.');}
  finally{restoring.current=false;setBusy(false);}
 };
 const candidate=preview?.backup;
 const noteCount=candidate?Object.values(candidate.data.notes).filter(note=>note.trim()).length+candidate.data.freeNotes.length:0;
 return <>
  <div className="page-heading"><div><h1>Backup & restore</h1><p>Keep a copy of your work on your terms.</p></div></div>
  <div className="panel"><h2>Move a copy</h2><p>The backup includes programs, lab drafts, notes, bookmarks, flashcards, settings and progress. It is an unencrypted JSON file. Keep it somewhere private.</p>
   <div className="diagram-buttons">
    <button className="primary" disabled={busy} onClick={async()=>{let text:string;try{text=backupText(data);}catch(error){setMessage(error instanceof Error?error.message:'Could not create the backup file.');return;}try{await exportFile(`cpp-lab-backup-${localDay()}.json`,text,'application/json');}catch{setMessage('Could not save the backup file.');}}}><Download size={17}/> Export backup</button>
    <button className="secondary" disabled={busy} onClick={()=>input.current?.click()}><Upload size={17}/> Open backup</button>
    <input ref={input} type="file" accept=".json,application/json" hidden disabled={busy} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void upload(file);}}/>
   </div>
  </div>
  <div className="panel"><h2>On this device</h2><p>Cpp Lab keeps up to three automatic backups. They stay on this device unless you export them.</p>
   <button className="secondary" disabled={busy} onClick={()=>void createAutoBackup(data,true).then(()=>{setMessage('Snapshot saved.');sync();}).catch(()=>setMessage('Could not save a local snapshot.'))}><History size={17}/> Save a snapshot now</button>
   {saved.map(entry=><button className="option" key={entry.slot} disabled={busy} onClick={()=>chooseSnapshot(entry.backup)}>{new Date(entry.backup.exportedAt).toLocaleString()} · {entry.backup.data.programs.length} programs</button>)}
  </div>
  {preview&&candidate&&<div className="panel backup-preview"><h2>Confirm restore</h2>
   <p>This replaces all current Cpp Lab data with the backup from {new Date(candidate.exportedAt).toLocaleString()}.</p>
   <p style={{overflowWrap:'anywhere'}}><strong>{preview.label}</strong></p>
   <ul><li>{candidate.data.programs.length} programs</li><li>{noteCount} {noteCount===1?'note':'notes'}</li><li>{candidate.data.done.length} lessons complete</li></ul>
   <div className="diagram-buttons"><button className="primary" disabled={busy} onClick={()=>void restore()}><ArchiveRestore size={17}/> Restore this backup</button><button className="secondary" disabled={busy} onClick={clearPreview}>Cancel</button></div>
  </div>}
  {message&&<p role="status">{message}</p>}
 </>;
}
