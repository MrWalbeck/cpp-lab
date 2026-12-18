import {spawn} from 'node:child_process';
import {chromium} from 'playwright';
const origin='http://127.0.0.1:4176';
const server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4176','--strictPort'],{stdio:'ignore'});
let browser;
try{
 for(let i=0;i<60;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
 const count=Number(process.env.CPP_BENCHMARK_RUNS??3);
 for(let i=0;i<count;i++){
 const page=await browser.newPage();await page.goto(origin);
 const result=await page.evaluate(async()=>{
  const blob=new Blob([`self.onmessage=async ({data:base})=>{try{
   const t0=performance.now();const lib=await import(base+'/toolchain/bundle.js');const imported=performance.now();
   await lib.commands['clang++'](null,{}, {fetchProgress:()=>{}});const ready=performance.now();
   const args=['-std=c++17','-Wall','-fno-color-diagnostics','-ferror-limit=15','-fwasm-exceptions','-mllvm','-wasm-use-legacy-eh=false','-nostdinc++','-isystem','/usr/include/wasm32-wasip1/eh/c++/v1','-O0','-Wl,--max-memory=67108864','-Wl,--strip-debug','-L/usr/lib/wasm32-wasip1/eh','main.cpp','-lunwind','-o','main.wasm'];
   const source=n=>'#include <iostream>\\nusing namespace std;\\nint main(){cout << '+n+' << endl;}';
   const compile=async (n)=>{const t=performance.now(),res=await lib.commands['clang++'](args,{'main.cpp':source(n)},{decodeASCII:false});if(!res['main.wasm'])throw Error('no Wasm');return Math.round(performance.now()-t);};
   const first=await compile(1),edit1=await compile(2),edit2=await compile(3);
   postMessage({import:Math.round(imported-t0),resources:Math.round(ready-imported),first,edit1,edit2});
  }catch(e){postMessage({error:String(e)});}}`],{type:'text/javascript'});
  const url=URL.createObjectURL(blob),worker=new Worker(url,{type:'module'});try{return await new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data);worker.onerror=e=>reject(Error(e.message));worker.postMessage(location.origin);});}finally{worker.terminate();URL.revokeObjectURL(url);}
 });console.log(JSON.stringify(result));await page.close();
 }
}finally{await browser?.close();server.kill();}
