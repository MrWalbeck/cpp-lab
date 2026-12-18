import {MAX_CODE} from './programs';
import {allowsTextChange} from './textLimits';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,Square,Terminal} from 'lucide-react';
import type {RunResult} from './compiler/runner';
const labels={compiling:'Compiling…',running:'Running…','waiting-input':'Waiting for input',finished:'Run complete','compile-error':'Compilation failed','runtime-error':'Program stopped','timed-out':'Timed out',unavailable:'Runner unavailable',stopped:'Stopped'};
export const isRunActive=(result?:RunResult)=>result?.status==='compiling'||result?.status==='running'||result?.status==='waiting-input';
export const supportsLiveInput=()=>typeof (WebAssembly as unknown as {promising?:unknown}).promising==='function'&&typeof (WebAssembly as unknown as {Suspending?:unknown}).Suspending==='function';
type Props={result?:RunResult;modal:boolean;usePreset:boolean;preset:string;onPreset:(text:string)=>void;onRunPreset:()=>void;onSend:(text:string,close?:boolean)=>void;onStop:()=>void;onClose:()=>void;onError:()=>void};
export default function TerminalConsole({result,modal,usePreset,preset,onPreset,onRunPreset,onSend,onStop,onClose,onError}:Props){
 const [line,setLine]=useState(''),[presetRejected,setPresetRejected]=useState(false);const input=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null),scroll=useRef<HTMLDivElement>(null),returnButton=useRef<HTMLButtonElement>(null);
 const windows=result?.engine==='windows-console';
 const waiting=result?.status==='waiting-input',active=isRunActive(result),ended=!!result&&!active;
 useEffect(()=>{const d=dialog.current;if(!modal||!d)return;d.showModal();const viewport=window.visualViewport;const resize=()=>{d.style.setProperty('--terminal-viewport',`${Math.floor(viewport?.height??innerHeight)}px`);d.style.setProperty('--terminal-top',`${Math.floor(viewport?.offsetTop??0)}px`);};resize();viewport?.addEventListener('resize',resize);viewport?.addEventListener('scroll',resize);return()=>{viewport?.removeEventListener('resize',resize);viewport?.removeEventListener('scroll',resize);if(d.open)d.close();};},[modal]);
 useEffect(()=>{if(waiting){setLine('');input.current?.focus({preventScroll:true});}},[waiting]);
 useEffect(()=>{const out=scroll.current;if(out)out.scrollTop=out.scrollHeight;},[result?.output,result?.transcript?.length,waiting]);
 useEffect(()=>{if(ended&&modal)returnButton.current?.focus({preventScroll:true});},[ended,modal]);
 const stats=[result?.exitCode!==undefined?`Exit code ${result.exitCode}`:'',result?.setupMs!==undefined&&result.setupMs>500?`Prepared in ${(result.setupMs/1000).toFixed(2)} s`:'',result?.compileMs!==undefined?(result.cached?'Reused compilation':`Compiled in ${(result.compileMs/1000).toFixed(2)} s`):'',result?.runMs!==undefined?`Ran in ${Math.round(result.runMs)} ms`:'',result?.cpuMs!==undefined?`CPU ${Math.round(result.cpuMs)} ms`:''].filter(Boolean);
 const panel=<section className="program-terminal" aria-label="Program terminal">
  <header className="terminal-header"><strong><Terminal size={17} aria-hidden="true"/> Terminal</strong>{modal&&<button type="button" className="terminal-action" onClick={onClose}><ArrowLeft size={15}/> Back to editor</button>}</header>
  <div className="terminal-scroll" ref={scroll} onClick={e=>{if(waiting&&(e.target===e.currentTarget||e.target instanceof HTMLElement&&!!e.target.closest('.run-output'))&&!window.getSelection()?.toString())input.current?.focus({preventScroll:true});}}>
   {usePreset&&!result?<div className="terminal-preset"><p>This WebView takes input before the program starts. Enter all values here, then run.</p><label htmlFor="terminal-preset">Program input</label><textarea id="terminal-preset" value={preset} onChange={e=>{const next=e.target.value;if(!allowsTextChange(preset.length,next.length,MAX_CODE)){setPresetRejected(true);return;}setPresetRejected(false);onPreset(next);}} spellCheck={false} autoCapitalize="off" autoCorrect="off"/>{(presetRejected||preset.length>MAX_CODE)&&<p role="status">{presetRejected?'That change would exceed the 200,000-character input limit. Your existing input was kept.':'The full input was kept, but it cannot be made longer.'}</p>}<button type="button" className="terminal-action" onClick={onRunPreset}>Run with this input <ArrowRight size={15}/></button></div>:
   <form className="terminal-line" onSubmit={e=>{e.preventDefault();if(waiting)onSend(line);}}>
    <span role="log" aria-label="Terminal transcript" className="run-output">{result?.transcript?.length?result.transcript.map((item,i)=><span key={i} className={item.kind==='input'?'terminal-typed':undefined}>{item.text}</span>):result?.output||''}</span>
    {waiting&&<input ref={input} className="terminal-inline-input" aria-label="Program input" value={line} onChange={e=>setLine(e.target.value)} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" inputMode="text" enterKeyHint="send" maxLength={20000} style={{width:`${Math.min(40,Math.max(5,Array.from(line).length+2))}ch`}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();onSend(line);}}}/>}
   </form>}
   {!result&&!usePreset&&<p className="terminal-note">Run your code. Program output and the values you enter appear here together.</p>}
   {result?.status==='compile-error'&&<button type="button" className="terminal-action" onClick={onError}>View compile errors</button>}
   {windows&&result?.status==='running'&&<p className="terminal-note">Input and output are in the separate Windows console. Press any key there when the program ends.</p>}
   {windows&&result?.status==='finished'&&<p className="terminal-note">The program finished in the Windows console.</p>}
   {windows&&result?.status==='timed-out'&&<p className="terminal-note">The Windows console reached its program time limit.</p>}
   {windows&&result?.status==='runtime-error'&&result.diagnostics&&<p className="terminal-note">{result.diagnostics}</p>}
   {!windows&&result?.status==='finished'&&!result.output&&<p className="terminal-note">The program did not print anything.</p>}
   {result?.status==='unavailable'&&result.diagnostics&&<p className="terminal-note">{result.diagnostics}</p>}
  </div>
  <footer className="terminal-footer"><div className="terminal-status"><strong role="status">{result?(result.status==='compiling'&&result.preparing?(windows?'Preparing Windows console…':'Preparing compiler…'):(windows&&result.status==='running'?'Windows console':labels[result.status])):'Ready'}</strong>{stats.length>0&&<small className="terminal-metrics">{stats.map(value=><span key={value}>{value}</span>)}</small>}{ended&&modal&&<small className="terminal-key-hint">Press any key to continue…</small>}</div><div className="terminal-actions">{waiting&&<button type="button" className="terminal-action" onClick={()=>onSend('',true)}>End input</button>}{active&&<button type="button" className="terminal-action" onClick={onStop}><Square size={14}/> Stop</button>}{ended&&modal&&<button type="button" className="terminal-action terminal-return" ref={returnButton} onClick={onClose}>Return to editor <ArrowRight size={15}/></button>}</div></footer>
 </section>;
 return modal?<dialog ref={dialog} className="terminal-dialog" aria-label="Program terminal" onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{if(ended&&e.key!=='Tab'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&!['Shift','Control','Alt','Meta','CapsLock','NumLock'].includes(e.key)){e.preventDefault();onClose();}}}>{panel}</dialog>:panel;
}
