import {useEffect,useRef,useState} from 'react';
import {RotateCcw,X} from 'lucide-react';
import {createAutoBackup} from './backup';
import {defaultState,defaultStats,type State} from './storage';
export default function ResetProgress({data,update}:{data:State;update:(p:Partial<State>)=>void}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[status,setStatus]=useState('');const dialog=useRef<HTMLDialogElement>(null),inFlight=useRef(false);
 useEffect(()=>{const el=dialog.current;if(!el)return;if(open)el.showModal();else if(el.open)el.close();},[open]);
 useEffect(()=>{if(!open)return;const back=(event:Event)=>{event.preventDefault();event.stopImmediatePropagation();if(!inFlight.current)setOpen(false);};window.addEventListener('cpplab:native-back',back,true);return()=>window.removeEventListener('cpplab:native-back',back,true);},[open]);
 const reset=async()=>{if(inFlight.current)return;inFlight.current=true;setBusy(true);setStatus('');try{
  if(!await createAutoBackup(data,true))throw Error('Backup not saved');
  update({done:[],lesson:defaultState.lesson,stats:{...defaultStats},study:{},cardReviews:{}});setOpen(false);setStatus('Progress reset. A recovery snapshot is in Backup and restore.');
 }catch{setStatus('A recovery snapshot could not be saved. Nothing was reset.');}finally{inFlight.current=false;setBusy(false);}};
 return <section className="panel reset-panel" aria-labelledby="reset-title"><h2 id="reset-title">Start over</h2><p>Reset learning progress without deleting your programs, notes or saved cards.</p><button className="secondary" onClick={()=>{setStatus('');setOpen(true);}}><RotateCcw size={16}/> Reset progress</button>{!open&&status&&<p role="status">{status}</p>}
  <dialog ref={dialog} className="reset-dialog" aria-labelledby="confirm-reset-title" onCancel={e=>{e.preventDefault();if(!busy)setOpen(false);}}><header><h2 id="confirm-reset-title">Reset learning progress?</h2><button className="icon-button" aria-label="Close confirmation" disabled={busy} onClick={()=>setOpen(false)}><X size={18}/></button></header><p>This clears lesson completion, lab results, quiz history and flashcard review schedules. Your programs, notes, saved cards, bookmarks and settings stay.</p><p>Cpp Lab saves a local recovery snapshot before resetting.</p>{open&&status&&<p role="status">{status}</p>}<footer><button className="secondary" disabled={busy} onClick={()=>setOpen(false)}>Cancel</button><button className="primary" disabled={busy} onClick={()=>void reset()}>{busy?'Saving snapshot…':'Confirm reset'}</button></footer></dialog>
 </section>;
}
