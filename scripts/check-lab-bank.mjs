import {build} from 'esbuild';
import {commands} from '../public/toolchain/bundle.js';
import {format} from '@wasm-fmt/clang-format';
import {WASI} from 'node:wasi';
import {mkdtempSync,openSync,closeSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const js=(await build({stdin:{contents:"export {labs} from './src/labBank';export {normalizeLabOutput} from './src/labs/judge';",resolveDir:process.cwd(),loader:'ts'},format:'esm',bundle:true,write:false})).outputFiles[0].text;
const {labs,normalizeLabOutput}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const ids=new Set();
for(const l of labs){
 if(ids.has(l.id)||!/^[a-z0-9-]{1,80}$/.test(l.id)||l.cases.length<2)throw Error(`Invalid lab identifier or case count: ${l.id}`);ids.add(l.id);
 if(l.cases.some(c=>Buffer.byteLength(c.input)>200000||Buffer.byteLength(c.output)>32768))throw Error(`Case exceeds runner limit: ${l.id}`);
 if(l.track==='challenge'&&(!(l.sampleCount>=2)||l.cases.length-l.sampleCount<3||!l.inputFormat||!l.outputFormat||!l.constraints?.length))throw Error(`Incomplete challenge: ${l.id}`);
}
const style='{BasedOnStyle: LLVM, BreakBeforeBraces: Attach, IndentWidth: 4, ColumnLimit: 85, AllowShortFunctionsOnASingleLine: None, SortIncludes: Never}';
const styled=Object.fromEntries(labs.map(l=>[l.id,format(l.solution,'main.cpp',style)]));
const wrap=Object.values(styled).map(code=>code.replace(/^#include.*$|^using namespace std;$/gm,'').replace('int main()','int solve()'));
const libraries=[...new Set(['iostream','sstream','iomanip','cstdlib',...Object.values(styled).flatMap(code=>[...code.matchAll(/^#include <([^>]+)>$/gm)].map(m=>m[1]))])];
const runs=labs.flatMap((l,i)=>l.cases.map(t=>({id:l.id,i,...t})));
const suite=libraries.map(name=>`#include <${name}>`).join('\n')+'\nusing namespace std;\n'+wrap.map((solution,i)=>`namespace lab${i} {\n${solution}\n}`).join('\n')+`
int main(int argc, char** argv) {
 if (argc != 3) return 2;
 int (*solutions[])() = {${wrap.map((_,i)=>`lab${i}::solve`).join(',')}};
 istringstream input(argv[2]); auto* previous = cin.rdbuf(input.rdbuf());
 const int code=solutions[strtoul(argv[1], nullptr, 10)]();
 cin.rdbuf(previous); cout << '\\x1e'; return code;
}`;
const result=await commands['clang++'](['-std=c++17','-fno-exceptions','-Wl,--max-memory=67108864','-Wl,--strip-debug','main.cpp','-o','labs.wasm'],{'main.cpp':suite},{decodeASCII:false});
const module=await WebAssembly.compile(result['labs.wasm']);
const dir=mkdtempSync(join(tmpdir(),'cpplab-labs-'));const file=join(dir,'out'),fd=openSync(file,'w');
try{
 for(const t of runs){
  const wasi=new WASI({version:'preview1',args:['labs',String(t.i),t.input+'\n'],stdout:fd,returnOnExit:true});
  const instance=await WebAssembly.instantiate(module,{wasi_snapshot_preview1:wasi.wasiImport});
  const code=wasi.start(instance);if(code!==0)throw Error(`${t.id} exited with ${code} for ${JSON.stringify(t.input)}`);
 }
 const output=readFileSync(file,'utf8').split('\x1e');output.pop();if(output.length!==runs.length)throw Error(`Expected ${runs.length} results; got ${output.length}`);
 runs.forEach((t,i)=>{if(normalizeLabOutput(t.output)!==normalizeLabOutput(output[i]))throw Error(`${t.id} read ${JSON.stringify(t.input)}, expected ${JSON.stringify(t.output)}, got ${JSON.stringify(output[i])}`);});
 const bank=JSON.stringify(styled,null,2)+'\n';if(process.argv.includes('--check')){if(readFileSync('src/labSolutions.json','utf8')!==bank)throw Error('Formatted lab solutions are out of date');}else writeFileSync('src/labSolutions.json',bank);
 const challenges=labs.filter(l=>l.track==='challenge');console.log(`Verified ${labs.length-challenges.length} course exercises and ${challenges.length} coding problems (${runs.length} cases) with Clang/WASI using a clean instance per case.`);
}finally{closeSync(fd);rmSync(dir,{recursive:true,force:true});}
