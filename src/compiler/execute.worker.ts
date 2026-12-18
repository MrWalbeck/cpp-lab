import {recordExecution,TraceLimit} from './executionTrace';
import {WASI,WASIProcExit,File,OpenFile,ConsoleStdout} from '@bjorn3/browser_wasi_shim';
import type {ExecutionRequest,ExecutionReply} from './protocol';
const maxOutput=32*1024,maxInput=200_000;
const wasmJSPI=WebAssembly as typeof WebAssembly&{Suspending?:new(f:(...args:number[])=>Promise<unknown>)=>WebAssembly.ImportValue;promising?:(f:()=>unknown)=>()=>Promise<unknown>};
let writeInput:((text:string,close:boolean)=>void)|undefined;
self.onmessage=async(e:MessageEvent<ExecutionRequest>)=>{
  if('kind' in e.data){writeInput?.(e.data.text,e.data.close===true);return;}
  const send=(m:ExecutionReply)=>self.postMessage(m);
  let used=0,truncated=false,outputLength=0,wasmMemory:WebAssembly.Memory|undefined;const queues={stdout:'',stderr:''};
  const streams={stdout:new TextDecoder(),stderr:new TextDecoder()};
  const flush=()=>{for(const stream of ['stdout','stderr'] as const){if(queues[stream]){outputLength+=queues[stream].length;send({kind:'output',stream,text:queues[stream]});}queues[stream]='';}};
  let previousStream:'stdout'|'stderr'|undefined;
  const collect=(stream:'stdout'|'stderr')=>(bytes:Uint8Array)=>{if(previousStream&&previousStream!==stream)flush();previousStream=stream;const allotted=Math.min(maxOutput-used,bytes.length);if(allotted<bytes.length)truncated=true;if(allotted>0){used+=allotted;queues[stream]+=streams[stream].decode(bytes.subarray(0,allotted),{stream:true});if(queues[stream].length>=2048)flush();}};
  const enc=new TextEncoder(),stdin=new File(enc.encode(e.data.input),{readonly:true}),reader=new OpenFile(stdin);
  const wasi=new WASI(['main'],[],[reader,new ConsoleStdout(collect('stdout')),new ConsoleStdout(collect('stderr'))]);
  const recorder=e.data.debug?recordExecution(e.data.debug,()=>wasmMemory,()=>{flush();return outputLength;}):undefined;
  let closed=false,totalInput=stdin.data.length;
  const interactive=e.data.interactive&&!recorder&&wasmJSPI.Suspending!==undefined&&wasmJSPI.promising!==undefined;
  const startedAt=performance.now();let waitMs=0;let exitCode=1,trap:string|undefined;
  try{
    const wasiImport={...wasi.wasiImport};
    if(e.data.interactive&&!interactive)throw new Error('Live input needs a newer WebView. Enter values before running.');
    if(interactive){
      const original=wasi.wasiImport.fd_read;
      wasiImport.fd_read=new wasmJSPI.Suspending!(async(fd:number,...args:number[])=>{
        if(fd===0&&!closed&&reader.file_pos>=stdin.size&&args[1]>0){
          flush();const at=performance.now();send({kind:'input-request'});
          await new Promise<void>(resolve=>{writeInput=(text,close)=>{const more=enc.encode(text+(close?'':'\n'));if(!close&&totalInput+more.length>maxInput){closed=true;queues.stderr+='\n[Input exceeded 200 KB]';}else if(close)closed=true;else{stdin.data=more;reader.file_pos=0n;totalInput+=more.length;}writeInput=undefined;resolve();};});
          waitMs+=performance.now()-at;send({kind:'input-resume'});
        }
        return original(fd,...args);
      }) as unknown as typeof original;
    }
    send({kind:'started'});const {instance}=await WebAssembly.instantiate(e.data.bytes,{wasi_snapshot_preview1:wasiImport,...(recorder?{cpp_lab_debug:recorder.imports}:{})});wasmMemory=instance.exports.memory as WebAssembly.Memory;
    const entry=instance as Parameters<WASI['start']>[0];
    if(interactive){wasi.inst=entry;try{await wasmJSPI.promising!(entry.exports._start)();exitCode=0;}catch(err){if(err instanceof WASIProcExit)exitCode=err.code;else throw err;}}
    else exitCode=wasi.start(entry);
  }catch(err){if(err instanceof TraceLimit)trap='The trace reached its step limit. You can replay the part that was recorded.';else trap=err instanceof Error?err.message:'The program stopped unexpectedly.';}
  writeInput=undefined;for(const stream of ['stdout','stderr'] as const)queues[stream]+=streams[stream].decode();flush();
  send({kind:'exit',exitCode,ms:Math.max(0,performance.now()-startedAt-waitMs),trap,truncated,trace:recorder?.getTrace()});
};
