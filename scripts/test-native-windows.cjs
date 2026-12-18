'use strict';
/* Run with Windows Node against the staged resources. Uses fixed, benign programs. */
const assert=require('node:assert/strict');
const path=require('node:path');
const os=require('node:os');
const {mkdtemp,rm}=require('node:fs/promises');
const {createNativeRunner}=require('../desktop/native-runner.cjs');
const fixtures={sum:'#include <iostream>\nusing namespace std;\nint main(){int n=0;cin>>n;cout<<"Sum = "<<n+5<<"\\n";}',err:'int main(){return nope;}',timeout:'#include <windows.h>\nint main(){Sleep(10000);}',loud:'#include <cstdio>\nint main(){for(int i=0;i<70000;++i)putchar(65);}',nonzero:'int main(){return 124;}'};
(async()=>{
 if(process.platform!=='win32')throw new Error('Requires Windows Node or Wine.');
 const temp=await mkdtemp(path.join(os.tmpdir(),'cpp-lab-native-tests-'));
 try {
  const runner=createNativeRunner(path.resolve(process.argv[2]),temp);
  assert.equal(await runner.available(),true);
  const run=(key,input='',standard='c++17',start=()=>{})=>runner.run(fixtures[key],input,standard,start);
  for(const standard of ['c++17','c++20','c++23']){
   const r=await run('sum','10\n',standard);console.log(standard,r.status,Math.round(r.compileMs??0),Math.round(r.runMs??0));assert.equal(r.status,'finished');assert.equal(r.output,'Sum = 15\n');
  }
  const reused=await run('sum','20\n','c++23');assert.equal(reused.cached,true);assert.equal(reused.output,'Sum = 25\n');
  const bad=await run('err');assert.equal(bad.status,'compile-error');assert.match(bad.diagnostics,/^main\.cpp:1:19: error:/);
  const loud=await run('loud');assert.equal(loud.status,'finished');assert.equal(loud.output.split('\n')[0].length,32768);assert.match(loud.output,/Output truncated/);
  const stopped=await run('timeout','','c++17',()=>setTimeout(()=>runner.cancel(),120));assert.equal(stopped.status,'stopped');
  const timeout=await run('timeout');assert.equal(timeout.status,'timed-out');assert.match(timeout.output,/5-second/);
  const failed=await run('nonzero');assert.equal(failed.status,'runtime-error');assert.equal(failed.exitCode,124);
  console.log('Native runner: three standards, stdin, exact-output reuse, diagnostics, output cap, stop, timeout and nonzero route passed.');
 } finally {await rm(temp,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
})().catch(error=>{console.error(error);process.exitCode=1;});
