import type {DebugTrace} from './debugIr';
import type {CompileReply,CompileRequest,ExecutionReply,ExecutionRequest,Standard,SymbolQuery} from './protocol';
type RunStatus='compiling'|'running'|'waiting-input'|'finished'|'compile-error'|'runtime-error'|'unavailable'|'timed-out'|'stopped';
type TerminalLine={kind:'output'|'input';text:string};
export type RunResult={engine?:'windows-console';cpuMs?:number;transcript?:TerminalLine[];status:RunStatus;output:string;diagnostics:string;compileMs?:number;preparing?:boolean;setupMs?:number;runMs?:number;exitCode?:number;cached?:boolean;fastHeaders?:boolean;trace?:DebugTrace};
const toolchainUrl=()=>new URL('toolchain/bundle.js',document.baseURI).href;
const newCompiler=()=>new Worker(new URL('./compile.worker.ts',import.meta.url),{type:'module'});
const prefetch=(worker:Worker)=>worker.postMessage({id:0,mode:'warm',toolchain:toolchainUrl()} satisfies CompileRequest);
let standby:Worker|undefined, standbyTimeout:number|undefined;
function takeStandby(){const worker=standby;standby=undefined;window.clearTimeout(standbyTimeout);if(worker){worker.onmessage=null;worker.onerror=null;}return worker;}
function park(worker:Worker){
  takeStandby()?.terminate();standby=worker;
  worker.onerror=()=>{if(standby===worker)takeStandby()?.terminate();};
  worker.onmessage=(e:MessageEvent<CompileReply>)=>{if(e.data.kind==='unavailable'&&standby===worker)takeStandby()?.terminate();};
  standbyTimeout=window.setTimeout(()=>{if(standby===worker)takeStandby()?.terminate();},60000);
}
export function prewarmCompiler(){
  if(standby||document.hidden)return;
  try{const worker=newCompiler();park(worker);prefetch(worker);}catch{ /* Run will report any lasting startup error. */ }
}
export function createRunner(){
  let compiler:Worker|undefined, execution:Worker|undefined, timer:number|undefined;
  let current:RunResult={status:'stopped',output:'',diagnostics:''};let listener:((result:RunResult)=>void)|undefined;
  let serial=0;const checks=new Map<number,(r:CompileReply|undefined)=>void>();
  const flushChecks=()=>{for(const resolve of checks.values())resolve(undefined);checks.clear();};
  const prepare=()=>compiler??=takeStandby()??newCompiler();
  const prewarm=()=>{if(compiler||document.hidden)return;try{prefetch(prepare());}catch{stopCompiler();}};
  const routeCheck=(r:CompileReply)=>{const done=checks.get(r.id);if(done){checks.delete(r.id);done(r);return true;}return false;};
  const update=(p:Partial<RunResult>)=>{current={...current,...p};listener?.(current);};
  const append=(kind:TerminalLine['kind'],text:string)=>{const rows=current.transcript;if(!rows||!text)return rows;const tail=rows.at(-1);return tail?.kind===kind?[...rows.slice(0,-1),{kind,text:tail.text+text}]:[...rows,{kind,text}];};
  const clear=()=>{window.clearTimeout(timer);timer=undefined;};
  const stopExecution=()=>{execution?.terminate();execution=undefined;};
  const stopCompiler=()=>{compiler?.terminate();compiler=undefined;flushChecks();};
  const cancel=()=>{clear();stopExecution();if(current.status==='compiling')stopCompiler();if(current.status==='compiling'||current.status==='running'||current.status==='waiting-input')update({status:'stopped'});};
  const dispose=()=>{listener=undefined;clear();stopExecution();if(compiler&&checks.size===0&&current.status!=='compiling'){park(compiler);compiler=undefined;}else stopCompiler();};
  const run=(source:string,input:string,standard:Standard,notify:(r:RunResult)=>void,debug=false,interactive=false)=>{
    cancel();listener=notify;
    current={status:'compiling',output:'',diagnostics:'',preparing:true,transcript:interactive?[]:undefined};update({});
    if(!source.trim()||source.length>200000||input.length>200000){update({status:'compile-error',diagnostics:!source.trim()?'Add C++ source code before running.':'Code and input are each limited to 200,000 characters.'});return;}
    const requested=performance.now(),id=++serial;let worker:Worker;try{worker=prepare();}catch{update({status:'unavailable',diagnostics:'Could not start the offline compiler worker.'});return;}
    timer=window.setTimeout(()=>{stopCompiler();update({status:'timed-out',diagnostics:'Compilation ran out of time.'});},65000);
    worker.onerror=()=>{clear();stopCompiler();update({status:'unavailable',diagnostics:'The offline compiler could not start or stopped unexpectedly.'});};
    worker.onmessage=(event:MessageEvent<CompileReply>)=>{
      const r=event.data;if(routeCheck(r)||r.id!==id||current.status!=='compiling')return;
      if(r.kind==='compile-start'){update({preparing:false,setupMs:Math.max(r.setupMs??0,performance.now()-requested)});return;}
      if(r.kind==='analysis'||r.kind==='symbol'||r.kind==='warm')return;clear();
      if(r.kind!=='compiled'){update({status:r.kind,diagnostics:r.diagnostics,compileMs:performance.now()-requested});return;}
      update({status:'running',diagnostics:r.diagnostics,compileMs:Math.max(0,performance.now()-requested-(current.setupMs??0)),cached:r.cached,fastHeaders:r.fastHeaders});
      try{execution=new Worker(new URL('./execute.worker.ts',import.meta.url),{type:'module'});}catch{update({status:'unavailable',diagnostics:'Could not start the program runner.'});return;}
      const timeOut=()=>{stopExecution();update({status:'timed-out',output:`${current.output}\n[Program exceeded the 5-second time limit]`,transcript:append('output','\n[Program exceeded the 5-second time limit]')});};
      let remaining=5000,activeSince=performance.now();
      const arm=()=>{activeSince=performance.now();timer=window.setTimeout(timeOut,Math.max(0,remaining));};
      arm();
      execution.onerror=()=>{clear();stopExecution();update({status:'runtime-error',output:`${current.output}\n[The program runner stopped unexpectedly]`,transcript:append('output','\n[The program runner stopped unexpectedly]')});};
      execution.onmessage=(ev:MessageEvent<ExecutionReply>)=>{const msg=ev.data;if(msg.kind==='output')update({output:current.output+msg.text,transcript:append('output',msg.text)});else if(msg.kind==='input-request'){clear();remaining-=performance.now()-activeSince;update({status:'waiting-input'});timer=window.setTimeout(()=>{stopExecution();update({status:'timed-out',output:`${current.output}\n[Program stopped after waiting three minutes for input]`,transcript:append('output','\n[Program stopped after waiting three minutes for input]')});},180000);}else if(msg.kind==='input-resume'){clear();update({status:'running'});arm();}else if(msg.kind==='exit'){clear();stopExecution();const tail=(msg.trap?`\n[${msg.trap}]`:'')+(msg.truncated?'\n[Output truncated after 32 KiB]':'');update({status:msg.exitCode===0?'finished':'runtime-error',runMs:msg.ms,exitCode:msg.exitCode,trace:msg.trace,output:current.output+tail,transcript:append('output',tail)});}};
      execution.postMessage({bytes:r.bytes,input,debug:r.debug,interactive} satisfies ExecutionRequest,[r.bytes]);
    };
    worker.postMessage({id,mode:debug?'debug':'compile',source,standard,toolchain:toolchainUrl()} satisfies CompileRequest);
  };
  const inspect=(source:string,standard:Standard,completion?:{line:number;column:number;prefix:string},symbol?:SymbolQuery)=>{
    if(current.status==='compiling'||current.status==='running'||current.status==='waiting-input'||source.length>200000||!source.trim())return Promise.resolve(undefined);
    return new Promise<CompileReply|undefined>(resolve=>{
      let worker:Worker;try{worker=prepare();}catch{resolve(undefined);return;}
      const id=++serial;
      const expiry=window.setTimeout(()=>{checks.delete(id);resolve(undefined);},30000);
      checks.set(id,r=>{window.clearTimeout(expiry);resolve(r);});
      worker.onmessage=(e:MessageEvent<CompileReply>)=>routeCheck(e.data);
      worker.onerror=()=>stopCompiler();
      const job={id,source,standard,toolchain:toolchainUrl()};
      worker.postMessage(symbol?{...job,mode:'symbol',query:symbol}:completion?{...job,mode:'complete',...completion}:{...job,mode:'diagnose'} satisfies CompileRequest);
    });
  };
  const provideInput=(text:string,close=false)=>{if(current.status!=='waiting-input'||text.length>20000)return;update({status:'running',transcript:close?current.transcript:append('input',text+'\n')});execution?.postMessage({kind:'stdin',text,close} satisfies ExecutionRequest);};
  return {run,cancel,dispose,inspect,provideInput,prewarm};
}
