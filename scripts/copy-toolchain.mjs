import {copyFile,mkdir,readFile,writeFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=new URL('../',import.meta.url);
const dest=new URL('public/toolchain/',root);
const src=new URL('node_modules/@yowasp/clang/gen/',root);
await mkdir(dest,{recursive:true});
const archive=new URL('llvm-resources.tar',dest);
const marker=new URL('.toolchain-cache/sysroot-source.txt',root);
const fingerprint=await readFile(new URL('scripts/pack-wasi.py',root),'utf8')+await readFile(new URL('node_modules/@yowasp/clang/package.json',root),'utf8');
await mkdir(new URL('.toolchain-cache/',root),{recursive:true});
let unchanged=false;
try{unchanged=(await stat(archive)).size>0&&await readFile(marker,'utf8')===fingerprint;}catch{ /* fresh checkout */ }
if(!unchanged){const r=spawnSync('python3',[...['scripts/pack-wasi.py','node_modules/@yowasp/clang/gen/llvm-resources.tar','public/toolchain/llvm-resources.tar','.toolchain-cache/wasi-sysroot.tar.gz'].map(p=>fileURLToPath(new URL(p,root)))],{stdio:'inherit'});if(r.status!==0)throw new Error('Could not package the pinned WASI sysroot');await writeFile(marker,fingerprint);}
const wasm=['llvm.core.wasm','llvm.core2.wasm','llvm.core3.wasm','llvm.core4.wasm'];
let size=(await stat(archive)).size;
for(const item of wasm){const from=new URL(item,src);size+=(await stat(from)).size;await copyFile(from,new URL(item,dest));}
const bundle=await readFile(new URL('bundle.js',src),'utf8');
const unpackEnd="  return root;\n}\nvar modules =";
if(!bundle.includes(unpackEnd))throw new Error('The pinned compiler archive loader changed.');
const aliases=`  const aliasKey = ".cpplab-header-aliases.json";
  if (root[aliasKey]) {
    const aliases = JSON.parse(new TextDecoder().decode(root[aliasKey]));
    delete root[aliasKey];
    for (const [alias, canonical] of Object.entries(aliases)) {
      const parts = alias.split("/");
      const file = parts.pop();
      const parent = parts.reduce((dir,key) => dir[key], root);
      parent[file] = canonical.split("/").reduce((dir,key) => dir[key], root);
    }
  }
`;
await writeFile(new URL('bundle.js',dest),bundle.replace(/var totalSize = \d+;/,`var totalSize = ${size};`).replace(unpackEnd,aliases+unpackEnd));

// Generate against the bundled compiler and sysroot, never on a student's device.
const header='#include <iostream>\n';
const modes=[['c++17',true],['c++20',true],['c++23',true],['c++17',false]];
let compiler;
for(const [standard,exceptions] of modes){
  const name=`iostream-${standard.replace('++','pp')}${exceptions?'':'-noeh'}.pch`;
  const args=[`-std=${standard}`,'-Wall','-fno-color-diagnostics','-ferror-limit=15',...(exceptions?['-fwasm-exceptions','-mllvm','-wasm-use-legacy-eh=false','-nostdinc++','-isystem','/usr/include/wasm32-wasip1/eh/c++/v1']:['-fno-exceptions']),'-O0','-x','c++-header','lab-prefix.hpp','-o',name];
  const pch=new URL(name,dest),pchMarker=new URL(`.toolchain-cache/${name}.txt`,root);
  const pchKey=createHash('sha256').update(fingerprint+JSON.stringify(args)+header).digest('hex');
  let ready=false;
  try{ready=(await stat(pch)).size>0&&await readFile(pchMarker,'utf8')===pchKey;}catch{ /* first build */ }
  if(ready)continue;
  if(!compiler){compiler=await import(new URL('bundle.js',dest));await compiler.commands['clang++'](null,{}, {fetchProgress:()=>{}});}
  const out=await compiler.commands['clang++'](args,{'lab-prefix.hpp':header},{decodeASCII:false});
  const bytes=out?.[name];if(!(bytes instanceof Uint8Array)||bytes.byteLength<1024||bytes.byteLength>35*1024*1024)throw new Error(`Could not build ${name}.`);
  await writeFile(pch,bytes);await writeFile(pchMarker,pchKey);
}
