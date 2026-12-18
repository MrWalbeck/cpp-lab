import type {CompileRequest,CompileReply,Suggestion} from './protocol';
import {debugImports,instrumentDebugIR} from './debugIr';
import {createAstLookup} from './clangAst';
const lookup=createAstLookup();
type Clang = typeof import('@yowasp/clang');
let clang: Promise<Clang>|undefined;
let ready:Promise<Clang>|undefined;
const starterHeaders=new Map<string,Promise<Uint8Array|undefined>>();
const starterSource='#include <iostream>\n';
const pchName=(standard:string)=>`iostream-${standard.replace('++','pp')}${exceptions?'':'-noeh'}.pch`;
function loadStarterHeader(toolchain:string,name:string){
 const current=starterHeaders.get(name);if(current)return current;
 const pending=(async()=>{try{const response=await fetch(new URL(name,toolchain));if(!response.ok)return;const buffer=await response.arrayBuffer();if(buffer.byteLength>=1024&&buffer.byteLength<=35*1024*1024)return new Uint8Array(buffer);}catch{ /* keep the full compiler fallback */ }})();
 starterHeaders.clear();starterHeaders.set(name,pending);return pending;
}

const cache=new Map<string,{bytes:Uint8Array;diagnostics:string}>();
let cacheBytes=0;
const maxCacheBytes=8*1024*1024;
function remember(key:string,value:{bytes:Uint8Array;diagnostics:string}){
  if(value.bytes.byteLength>maxCacheBytes)return;
  cache.set(key,value);cacheBytes+=value.bytes.byteLength;
  while(cache.size>6||cacheBytes>maxCacheBytes){const oldest=cache.keys().next().value!;cacheBytes-=cache.get(oldest)!.bytes.byteLength;cache.delete(oldest);}
}
function prefetch(toolchain:string){
  return ready??=(async()=>{const lib=await (clang??=import(/* @vite-ignore */ toolchain));await lib.commands['clang++'](null,{}, {fetchProgress:()=>{}});return lib;})().catch(error=>{ready=undefined;clang=undefined;throw error;});
}
let queued:CompileRequest|undefined, busy=false;
const maxDiagnosticBytes=24*1024;
// A minimal WebAssembly try_table instruction. Check the actual engine, not its user agent.
const exceptions=WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 7, 9, 1, 5, 112, 114, 111, 98, 101, 0, 0, 10, 14, 1, 12, 0, 2, 64, 31, 64, 1, 2, 0, 1, 11, 11, 11]));
function suggestions(raw:string,prefix:string):Suggestion[]{
  const found=new Map<string,Suggestion>();
  for(const line of raw.split('\n')){
    const match=/^COMPLETION: ([A-Za-z_][\w]*)(?: : (.*))?$/.exec(line);
    if(!match||!match[1].startsWith(prefix)||found.has(match[1]))continue;
    found.set(match[1],{label:match[1],detail:(match[2]??'').replace(/\[#(.*?)#\]/g,'$1 ').replace(/<#(.*?)#>/g,'$1').replace(/[{}]/g,'').trim().slice(0,130)});
  }
  return [...found.values()].slice(0,75);
}
async function handle(job:CompileRequest){
  const start=performance.now();
  const report=(r:CompileReply)=>self.postMessage(r,r.kind==='compiled'?{transfer:[r.bytes]}:undefined);
  const {id,toolchain,mode}=job;
  if(mode==='warm'){try{await Promise.all([prefetch(toolchain),loadStarterHeader(toolchain,pchName('c++17'))]);report({id,kind:'warm'});}catch{report({id,kind:'unavailable',diagnostics:'Could not load the local Clang toolchain.',ms:performance.now()-start});}return;}
  const {source,standard}=job;
  const wantsPch=mode==='compile'&&(exceptions||standard==='c++17')&&source.startsWith(starterSource);
  const headerFile=pchName(standard);
  let lib:Clang,header:Uint8Array|undefined;
  try{[lib,header]=await Promise.all([prefetch(toolchain),wantsPch?loadStarterHeader(toolchain,headerFile):undefined]);}catch{report({id,kind:'unavailable',diagnostics:'Could not load the local Clang toolchain. Try restarting Cpp Lab and check that Android System WebView is updated.',ms:performance.now()-start});return;}
  if(mode==='compile'||mode==='debug')report({id,kind:'compile-start',setupMs:performance.now()-start});
  const key=standard+'\0'+source;
  const cached=mode==='compile'?cache.get(key):undefined;
  if(cached){cache.delete(key);cache.set(key,cached);report({id,kind:'compiled',bytes:cached.bytes.slice().buffer,diagnostics:cached.diagnostics,cached:true,ms:performance.now()-start});return;}
  const decoder=new TextDecoder();let diagnostics='', size=0;
  const append=(data:Uint8Array|null)=>{if(!data||size>=maxDiagnosticBytes)return;const chunk=data.subarray(0,maxDiagnosticBytes-size);size+=chunk.byteLength;diagnostics+=decoder.decode(chunk,{stream:true});};
  const args=[`-std=${standard}`,'-Wall','-fno-color-diagnostics','-ferror-limit=15'];
  if(exceptions)args.push('-fwasm-exceptions','-mllvm','-wasm-use-legacy-eh=false','-nostdinc++','-isystem','/usr/include/wasm32-wasip1/eh/c++/v1');
  else args.push('-fno-exceptions');
  if(mode==='debug'){
    try{
      const ir=await lib.commands['clang++']([...args,'-g','-gcolumn-info','-fno-discard-value-names','-O0','-S','-emit-llvm','main.cpp','-o','lab.ll'],{'main.cpp':source},{stdout:append,stderr:append});
      const content=ir?.['lab.ll'];if(typeof content!=='string'&&!(content instanceof Uint8Array))throw Error('Clang did not return a traceable program.');
      const {code,meta}=instrumentDebugIR(typeof content==='string'?content:new TextDecoder().decode(content));
      const linked=await lib.commands['clang++']([...args,'-Wl,--allow-undefined-file=allowed.txt','-Wl,--max-memory=67108864','-Wl,--strip-debug',...(exceptions?['-L/usr/lib/wasm32-wasip1/eh']:[]),'lab.ll',...(exceptions?['-lunwind']:[]),'-o','lab.wasm'],{'lab.ll':code,'allowed.txt':debugImports.join('\n')},{stdout:append,stderr:append});
      const binary=linked?.['lab.wasm'];if(!(binary instanceof Uint8Array))throw Error('Clang could not link this traceable program.');
      diagnostics+=decoder.decode();report({id,kind:'compiled',bytes:binary.slice().buffer,cached:false,debug:meta,ms:performance.now()-start,diagnostics});
    }catch(error){diagnostics+=decoder.decode();report({id,kind:'compile-error',ms:performance.now()-start,diagnostics:diagnostics.trim()|| (error instanceof Error?error.message:'This draft could not be traced.')});}
    return;
  }
  if(mode!=='compile')args.push('-fsyntax-only');
  if(mode==='symbol'){const symbol=await lookup(lib,args,source,job.query);report({id,kind:'symbol',symbol});return;}
  if(mode==='complete')args.push('-Xclang',`-code-completion-at=main.cpp:${job.line}:${job.column}`);
  if(mode==='compile'){args.push('-O0','-Wl,--max-memory=67108864','-Wl,--strip-debug');if(exceptions)args.push('-L/usr/lib/wasm32-wasip1/eh');}
  args.push('main.cpp');if(mode==='compile'){if(exceptions)args.push('-lunwind');args.push('-o','main.wasm');}
  const finishText=()=>{diagnostics+=decoder.decode();if(size>=maxDiagnosticBytes)diagnostics+='\n[Diagnostics truncated]';};
  try{
    // Keep the user's include and every line intact. The headers' include guards skip
    // already parsed content. Re-run normally on warnings or unsupported PCH settings.
    let fast:Uint8Array|undefined;
    if(wantsPch){
      const precompiled=header;
      if(precompiled){
        let messages=false;
        const check=(part:Uint8Array|null)=>{if(part?.length)messages=true;};
        try{const attempt=await lib.commands['clang++'](['-include-pch',headerFile,...args],{'main.cpp':source,'lab-prefix.hpp':starterSource,[headerFile]:precompiled},{stdout:check,stderr:check,decodeASCII:false});const bytes=attempt?.['main.wasm'];if(!messages&&bytes instanceof Uint8Array)fast=bytes;}catch{ /* Run normally to preserve line diagnostics. */ }
      }
    }
    if(fast){remember(key,{bytes:fast,diagnostics:''});report({id,kind:'compiled',bytes:fast.slice().buffer,diagnostics:'',cached:false,fastHeaders:true,ms:performance.now()-start});return;}
    const result=await lib.commands['clang++'](args,{'main.cpp':source},{stdout:append,stderr:append,decodeASCII:false});
    if(mode==='compile'){
      const bytes=result?.['main.wasm'];if(!(bytes instanceof Uint8Array))throw new Error('Clang did not return an executable.');finishText();
      remember(key,{bytes,diagnostics});report({id,kind:'compiled',bytes:bytes.slice().buffer,diagnostics,cached:false,ms:performance.now()-start});
    }else{finishText();report({id,kind:'analysis',diagnostics,suggestions:mode==='complete'?suggestions(diagnostics,job.prefix):[]});}
  }catch(err){
    finishText();
    if(!exceptions&&diagnostics.includes('exceptions disabled'))diagnostics+='\nC++ exceptions need a newer Android System WebView.';
    if(mode!=='compile'&&diagnostics.trim())report({id,kind:'analysis',diagnostics,suggestions:mode==='complete'?suggestions(diagnostics,job.prefix):[]});
    else if(diagnostics.trim())report({id,kind:'compile-error',diagnostics,ms:performance.now()-start});
    else report({id,kind:'unavailable',diagnostics:err instanceof WebAssembly.CompileError?'This Android System WebView does not support the local toolchain. Update Android System WebView and try again.':err instanceof Error?err.message:'Clang could not finish.',ms:performance.now()-start});
  }
}
self.onmessage=(e:MessageEvent<CompileRequest>)=>{
  if(busy){if(e.data.mode==='warm')return;if(queued&&queued.mode!=='diagnose'&&e.data.mode==='diagnose'){self.postMessage({id:e.data.id,kind:'analysis',diagnostics:'',suggestions:[]} satisfies CompileReply);return;}if((queued?.mode==='compile'||queued?.mode==='debug')&&e.data.mode!=='compile'&&e.data.mode!=='debug'){self.postMessage({id:e.data.id,kind:'analysis',diagnostics:'',suggestions:[]} satisfies CompileReply);return;}const old=queued;queued=e.data;if(old)self.postMessage({id:old.id,kind:'analysis',diagnostics:'',suggestions:[]} satisfies CompileReply);return;}
  busy=true;
  void (async()=>{let job:CompileRequest|undefined=e.data;while(job){await handle(job);job=queued;queued=undefined;}busy=false;})();
};
