import {spawn} from 'node:child_process';
import {copyFile,mkdtemp,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
const desktop=process.env.CPP_BENCH_DESKTOP==='1';
const dist=process.env.CPP_BENCH_DIST??'dist';
const profile=desktop?await mkdtemp(join(tmpdir(),'cpplab-compiler-bench-')):undefined;
const origin=desktop?'cpplab://app':'http://127.0.0.1:4176';
const packaged='.desktop-cache/Cpp-Lab-linux-x64/resources/app/web';
const web=desktop?packaged:dist;
const bench='compiler-benchmark-only.html';
const probe=desktop?'http://127.0.0.1:9231/json/version':origin;
const workerFile=(await readdir(join(dist,'assets'))).find(n=>/^compile\.worker-.*\.js$/.test(n));
if(!workerFile)throw new Error('Build Cpp Lab before running this benchmark.');
await writeFile(join(web,bench),'<!doctype html><title>Cpp Lab compiler measurement</title>',{flag:'wx'});
let copied=false;
if(desktop&&!(await readdir(join(web,'assets'))).includes(workerFile)){await copyFile(join(dist,'assets',workerFile),join(web,'assets',workerFile));copied=true;}
const server=desktop?spawn('xvfb-run',['-a','.desktop-cache/Cpp-Lab-linux-x64/electron','--no-sandbox','--remote-debugging-port=9231',`--user-data-dir=${profile}`],{detached:true,stdio:'ignore'}):spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4176','--strictPort','--outDir',dist],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<80;i++){try{if((await fetch(probe)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=desktop?await chromium.connectOverCDP('http://127.0.0.1:9231'):await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
 console.log(`${desktop?'Linux Electron':'Phone-size Chromium'} ${browser.version()}`);
 for(const prewarm of [false,true])for(let i=0;i<Number(process.env.CPP_BENCHMARK_RUNS??3);i++){
  const page=desktop?browser.contexts()[0].pages()[0]:await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});await page.goto(origin+'/'+bench);
  const result=await page.evaluate(async({prewarm,workerFile,pchForModern})=>{
   const worker=new Worker('/assets/'+workerFile,{type:'module'});let id=0;
   const toolchain=new URL('/toolchain/bundle.js',location.href).href;
   const job=async options=>{const jobId=++id,t=performance.now();let setup;const r=await new Promise((resolve,reject)=>{worker.onmessage=e=>{if(e.data.id!==jobId)return;if(e.data.kind==='compile-start'){setup=Math.round(performance.now()-t);return;}resolve(e.data);};worker.onerror=e=>reject(Error(e.message));worker.postMessage({id:jobId,toolchain,...options});});return {kind:r.kind,ms:Math.round(performance.now()-t),setup,cached:r.cached??false,fastHeaders:r.fastHeaders??false,diagnostics:r.diagnostics??''};};
   try{
    const source=n=>`#include <iostream>\nusing namespace std;\nint main() { cout << ${n} << endl; }`;
    const c=(source,standard='c++17')=>job({mode:'compile',source,standard});
    const warm=prewarm?await job({mode:'warm'}):undefined;
    const first=await c(source(1)),repeat=await c(source(1)),edited=await c(source(2)),secondEdit=await c(source(3)),revisit=await c(source(1));
    const general=await c(source(1),'c++20'),cpp23=await c(source(1),'c++23'),error=await c(source(1).replace('cout','missing_name'));

    if(!first.fastHeaders||!edited.fastHeaders||!secondEdit.fastHeaders||!repeat.cached||!revisit.cached||general.kind!=='compiled'||general.fastHeaders!==pchForModern||cpp23.kind!=='compiled'||cpp23.fastHeaders!==pchForModern||!error.diagnostics.includes('main.cpp:3:'))throw Error(JSON.stringify({warm,first,repeat,edited,secondEdit,revisit,general,error}));
    return {prewarm,warm:warm?.ms,first:first.ms,firstSetup:first.setup,edited:edited.ms,secondEdit:secondEdit.ms,repeat:repeat.ms,revisit:revisit.ms,general:general.ms,generalUsedPch:general.fastHeaders,cpp23Ms:cpp23.ms,cpp23UsedPch:cpp23.fastHeaders};
   }finally{worker.terminate();}
  },{prewarm,workerFile,pchForModern:process.env.CPP_BENCH_MODERN_PCH==='1'});
  console.log(JSON.stringify(result));if(!desktop)await page.close();
 }
}finally{await browser?.close();await rm(join(web,bench),{force:true});if(copied)await rm(join(web,'assets',workerFile),{force:true});if(desktop){try{process.kill(-server.pid,'SIGTERM');}catch{}await new Promise(r=>setTimeout(r,500));await rm(profile,{force:true,recursive:true,maxRetries:2});}else server.kill();}
