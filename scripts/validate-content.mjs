import {build} from 'esbuild';
import {commands} from '../public/toolchain/bundle.js';
import {WASI} from 'node:wasi';
import {mkdtempSync,writeFileSync,openSync,closeSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const bundle=async(p)=>{const b=await build({entryPoints:[p],write:false,bundle:true,platform:'node',format:'esm'});return import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].text).toString('base64'));};
const {lessons}=await bundle('src/content.ts');const {labs}=await bundle('src/labBank.ts');
const args=['-std=c++17','-fwasm-exceptions','-mllvm','-wasm-use-legacy-eh=false','-nostdinc++','-isystem','/usr/include/wasm32-wasip1/eh/c++/v1','-L/usr/lib/wasm32-wasip1/eh','-Wl,--max-memory=67108864','-Wl,--strip-debug','main.cpp','-lunwind','-o','main.wasm'];
const onlyLessons=process.argv.includes('--only-lessons'),onlyGuide=process.argv.includes('--only-guidebook');
if(onlyLessons&&onlyGuide)throw Error('Choose one content group.');
const {guidebook}=onlyGuide?await bundle('src/guidebook.ts'):{guidebook:[]};
const selected=onlyGuide?guidebook.map(item=>({id:item.id,source:item.source,cases:[{input:item.input??'',output:item.output}]})):[...lessons.map(l=>({id:l.id,source:l.example,cases:[{input:'',output:l.output}]})),...(onlyLessons?[]:labs.map(l=>({id:l.id,source:l.solution,cases:l.cases})))];
if(new Set(selected.map(x=>x.id)).size!==selected.length)throw Error('Duplicate content id');
const [shard=0,count=1]=process.argv.slice(2).filter(x=>x!=='--only-lessons'&&x!=='--only-guidebook').map(Number);if(shard<0||shard>=count)throw Error('Invalid shard');
const completed=[];let runs=0;
for(const [i,check] of selected.entries()){
 if(i%count!==shard)continue;
 let diagnostic=''; const decoder=new TextDecoder();let bytes;
 try{bytes=(await commands['clang++'](args,{'main.cpp':check.source},{stderr:b=>{if(b)diagnostic+=decoder.decode(b,{stream:true});}}))['main.wasm'];}catch(err){throw Error(`${check.id} did not compile. ${diagnostic}`,{cause:err});}
 const module=await WebAssembly.compile(bytes);
 for(const test of check.cases){
  const dir=mkdtempSync(join(tmpdir(),'cpplab-case-'));const input=join(dir,'in'),out=join(dir,'out');writeFileSync(input,test.input+'\n');const stdin=openSync(input,'r'),stdout=openSync(out,'w');
  try{const wasi=new WASI({version:'preview1',stdin,stdout,stderr:2});const instance=await WebAssembly.instantiate(module,{wasi_snapshot_preview1:wasi.wasiImport});const exit=wasi.start(instance);if(exit!==0)throw Error(`${check.id} returned ${exit}`);const actual=readFileSync(out,'utf8');if(actual.trim()!==test.output.trim())throw Error(`${check.id} expected ${JSON.stringify(test.output)} got ${JSON.stringify(actual)}`);runs++;}finally{closeSync(stdin);closeSync(stdout);rmSync(dir,{recursive:true,force:true});}
 }
 completed.push(check.id);
}
console.log(`Verified ${completed.length} ${onlyGuide?'guidebook examples':'examples and lab solutions'} (${runs} runs), shard ${shard+1}/${count}: ${completed.join(', ')}.`);
