import {build} from 'esbuild';import {commands} from '../public/toolchain/bundle.js';import {WASI} from 'node:wasi';import {mkdtempSync,openSync,closeSync,readFileSync,writeFileSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
const js=(await build({entryPoints:['src/printScenarios.ts'],format:'esm',bundle:true,write:false})).outputFiles[0].text;
const {puzzles}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const groups=puzzles.map((p,i)=>`namespace puzzle_${i} {\n${p.extra??''}\nvoid solve() {\n${p.body}\n}\n}`);
const source='#include <iostream>\nusing namespace std;\n'+groups.join('\n')+'\nint main() {\n'+puzzles.map((p,i)=>`puzzle_${i}::solve(); cout << endl;`).join('\n')+'\n}';
const files=await commands['clang++'](['-std=c++17','-fno-exceptions','-Wl,--max-memory=67108864','-Wl,--strip-debug','main.cpp','-o','puzzles.wasm'],{'main.cpp':source});
const dir=mkdtempSync(join(tmpdir(),'cpplab-puzzles-'));const path=join(dir,'out');const fd=openSync(path,'w');
try{const wasi=new WASI({version:'preview1',stdout:fd});const {instance}=await WebAssembly.instantiate(files['puzzles.wasm'],{wasi_snapshot_preview1:wasi.wasiImport});wasi.start(instance);const lines=readFileSync(path,'utf8').trimEnd().split('\n');if(lines.length!==puzzles.length)throw Error('Trace answer count differs from puzzle count');
const encoded=JSON.stringify(Object.fromEntries(puzzles.map((p,i)=>[p.id,lines[i]])),null,2)+'\n';
if(process.argv.includes('--check')){if(readFileSync('src/traceAnswers.json','utf8')!==encoded)throw Error('Trace answers were changed without revalidating from Clang.');}
else writeFileSync('src/traceAnswers.json',encoded);console.log(`Verified ${lines.length} trace answers from the shipped Clang.`);
}finally{closeSync(fd);rmSync(dir,{recursive:true,force:true});}
