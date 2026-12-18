'use strict';
const { spawn } = require('node:child_process');
const { access, mkdtemp, readFile, rm, stat, writeFile } = require('node:fs/promises');
const { performance } = require('node:perf_hooks');
const path = require('node:path');
const limit = 32768;
const standards = new Set(['c++17', 'c++20', 'c++23']);
const missing = () => ({status:'unavailable', output:'', diagnostics:''});
const normalize = text => text.replace(/\r\n/g, '\n');

function createNativeRunner(resources, temp) {
  const kit = path.join(resources, 'cpp-native');
  const guard = path.join(kit, 'job-runner.exe');
  const consoleGuard=path.join(kit,'cpp-lab-console.exe');
  const compiler = path.join(kit, 'llvm', 'bin', 'x86_64-w64-mingw32-clang++.exe');
  let active, last;
  const available = () => Promise.all([access(guard), access(compiler)]).then(()=>true,()=>false);
  const consoleAvailable = () => Promise.all([available(),access(consoleGuard)]).then(([ok])=>ok,()=>false);
  const cancel = () => { if (active) { active.canceled=true; active.child?.kill(); } };
  const envFor = cwd => {
    const systemRoot = process.env.SystemRoot || 'C:\\Windows';
    return { SystemRoot:systemRoot, WINDIR:systemRoot, PATH:`${path.dirname(compiler)};${path.join(systemRoot,'System32')}`, TEMP:cwd, TMP:cwd };
  };
  function launch(job, exe, args, stdin, cwd, resultFile, ms) {
    return new Promise(resolve => {
      if (job.canceled) return resolve({state:'stopped', code:0, output:'', error:''});
      const started = performance.now();
      const child = spawn(guard, [String(ms),resultFile,exe,...args], { cwd, env:envFor(cwd), windowsHide:true, stdio:['pipe','pipe','pipe'], shell:false });
      job.child=child;
      let counted=0, truncated=false;
      const output=[], errors=[];
      const collect=(chunks,batch)=>{
        const keep=limit-counted;
        if (keep>0) { const piece=batch.subarray(0,keep); chunks.push(piece); counted+=piece.length; }
        if (batch.length>keep) truncated=true;
      };
      child.stdout.on('data',chunk=>collect(output,chunk));
      child.stderr.on('data',chunk=>collect(errors,chunk));
      child.stdin.on('error',()=>{});
      child.on('error',()=>{});
      child.stdin.end(stdin,'utf8');
      const watchdog=setTimeout(()=>child.kill(),ms+2000);
      child.on('close',async()=>{
        clearTimeout(watchdog); if(job.child===child)job.child=undefined;
        const record=await readFile(path.join(cwd,resultFile),'ascii').catch(()=> '');
        const match=/^(exited|timed-out|runtime-error|unavailable) (\d+)\r?\n$/.exec(record);
        resolve({state:job.canceled?'stopped':match?.[1]??'unknown',code:Number(match?.[2]??0),output:normalize(Buffer.concat(output).toString('utf8')),error:normalize(Buffer.concat(errors).toString('utf8')),truncated,ms:performance.now()-started});
      });
    });
  }
  function launchConsole(job,binary,cwd){
    return new Promise(resolve=>{
      if(job.canceled)return resolve({state:'stopped',code:0});
      const statusFile=path.join(cwd,'console-status.txt');
      const child=spawn(consoleGuard,['180000',statusFile,binary],{cwd,env:envFor(cwd),windowsHide:false,stdio:'ignore',shell:false});
      job.child=child;let spawnFailed=false;
      child.once('error',()=>{spawnFailed=true;});
      const watchdog=setTimeout(()=>child.kill(),302000);
      child.once('close',async()=>{
        clearTimeout(watchdog);if(job.child===child)job.child=undefined;
        const record=await readFile(statusFile,'ascii').catch(()=> '');
        const match=/^(exited|timed-out|unavailable|started) (\d+)(?: (\d+) ([01]) (\d+))?\r?\n$/.exec(record);
        resolve({state:job.canceled?'stopped':spawnFailed?'unavailable':match?.[1]??'unknown',code:Number(match?.[2]??0),cpuMs:match?.[5]===undefined?undefined:Number(match[5])});
      });
    });
  }
  async function run(source, input, standard, onRunning,mode='batch') {
    if ((mode!=='batch'&&mode!=='console') || active || !standards.has(standard) || typeof source!=='string' || !source.trim() || source.length>200000 || typeof input!=='string' || input.length>200000) return missing();
    const job={canceled:false,child:undefined}; active=job;
    let cwd, startedRun=false;
    const stopped=()=>({status:'stopped',output:'',diagnostics:''});
    try {
      if (!(await (mode==='console'?consoleAvailable():available()))) return missing();
      cwd=await mkdtemp(path.join(temp,'cpp-lab-'));
      const binary=path.join(cwd,'program.exe');
      const cached=last?.source===source && last?.standard===standard;
      let compileMs=0, diagnostics='';
      if (cached) { await writeFile(binary,last.bytes,{flag:'wx'}); diagnostics=last.diagnostics; }
      else {
        await writeFile(path.join(cwd,'main.cpp'),source,{encoding:'utf8',flag:'wx'});
        const c=await launch(job,compiler,[`-std=${standard}`,'-static','-O0','-Wl,--threads=1','-fno-color-diagnostics','-ferror-limit=10','main.cpp','-o','program.exe'],'',cwd,'compile-status.txt',45000);
        compileMs=c.ms;
        if (job.canceled) return stopped();
        diagnostics=(c.error||c.output)+(c.truncated?'\n[Compiler output truncated after 32 KiB]':'');
        if (c.state==='timed-out') return {status:'timed-out',output:'',diagnostics:'Compilation ran out of time.',compileMs};
        if (c.state!=='exited') return missing();
        if (c.code!==0) return {status:'compile-error',output:'',diagnostics:diagnostics||'Clang could not compile this program.',compileMs};
        if ((await stat(binary)).size<=8*1024*1024) last={source,standard,bytes:await readFile(binary),diagnostics};
      }
      if (job.canceled) return stopped();
      const consoleMode=mode==='console';
      onRunning({status:'running',output:'',diagnostics,compileMs,cached,...(consoleMode?{engine:'windows-console'}:{})});
      startedRun=true;
      if(consoleMode){
        const r=await launchConsole(job,binary,cwd);
        if(job.canceled)return stopped();
        if(r.state==='unavailable')return missing(); // guard's positive pre-start status or spawn error
        const status=r.state==='timed-out'?'timed-out':r.state==='exited'&&r.code===0?'finished':'runtime-error';
        return {status,output:'',diagnostics:r.state==='started'||r.state==='unknown'?'The Windows console closed before it reported an exit code.':diagnostics,compileMs,cached,engine:'windows-console',cpuMs:r.cpuMs,...(r.state==='exited'?{exitCode:r.code}:{})};
      }
      const r=await launch(job,binary,[],input,cwd,'program-status.txt',5000);
      if (job.canceled) return stopped();
      if (r.state==='unavailable') return missing(); // Guard confirmed the process never resumed.
      const tail=r.state==='timed-out'?'\n[Program exceeded the 5-second time limit]':r.state!=='exited'?'\n[The native program stopped unexpectedly]':'';
      return {status:r.state==='timed-out'?'timed-out':r.state==='exited'&&r.code===0?'finished':'runtime-error',output:r.output+r.error+(r.truncated?'\n[Output truncated after 32 KiB]':'')+tail,diagnostics,compileMs,cached,runMs:r.ms,...(r.state==='exited'?{exitCode:r.code}:{})};
    } catch {
      return job.canceled?stopped():startedRun?{status:'runtime-error',output:'',diagnostics:'The native runner stopped unexpectedly.'}:missing();
    } finally {
      if(cwd) await rm(cwd,{recursive:true,force:true,maxRetries:4,retryDelay:60}).catch(()=>{});
      if(active===job)active=undefined;
    }
  }
  return {run,cancel,available,consoleAvailable};
}
module.exports={createNativeRunner};
