'use strict';
const {createHash}=require('node:crypto');
const {createReadStream}=require('node:fs');
const {lstat,readdir,readFile,rmdir,unlink}=require('node:fs/promises');
const path=require('node:path');
const cleanDir=/^setup-[A-Za-z0-9]{6}$/;
const knownStage=new Set(['setup.part','Cpp-Lab-Setup.exe','release-version.json']);
const stable=/^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/;
const safeAsset=/^[A-Za-z0-9_-]{1,100}\.(?:js|css|woff2?|wasm|png|svg|webp|jpg)$/;
const digest=/^[a-f0-9]{64}$/;
function newer(a,b){if(!stable.test(a)||!stable.test(b))return false;const left=a.split('.').map(Number),right=b.split('.').map(Number);const i=left.findIndex((n,k)=>n!==right[k]);return i>=0&&left[i]>right[i];}
async function directory(file){return (await lstat(file).catch(()=>null))?.isDirectory()===true;}
async function pruneUpdateStages(workRoot,installedVersion,{forDownload=false}={}){
 if(!await directory(workRoot))return {remaining:false};
 let remaining=false;
 for(const ent of await readdir(workRoot,{withFileTypes:true})){
  if(!ent.isDirectory()||!cleanDir.test(ent.name))continue;
  const dir=path.join(workRoot,ent.name);if(!await directory(dir))continue;
  const names=await readdir(dir,{withFileTypes:true}).catch(()=>[]);
  if(names.some(x=>!x.isFile()||!knownStage.has(x.name)))continue;
  const mark=path.join(dir,'release-version.json');const ms=await lstat(mark).catch(()=>null);
  const marker=ms?.isFile()&&ms.size<=150?await readFile(mark,'utf8').then(x=>JSON.parse(x)).catch(()=>null):null;
  // After launch normally keep a verified newer offer if Windows Setup is still pending.
  // Starting another download replaces any old staging copy instead of accumulating copies.
  if(!forDownload&&marker&&stable.test(marker.version)&&newer(marker.version,installedVersion))continue;
  const binaries=names.filter(x=>x.name!=='release-version.json');let blocked=false;
  for(const x of binaries){try{await unlink(path.join(dir,x.name));}catch(e){if(e.code!=='ENOENT')blocked=true;}}
  if(blocked){remaining=true;continue;}
  if(ms?.isFile())await unlink(mark).catch(()=>{});
  await rmdir(dir).catch(()=>{});
 }
 return {remaining};
}
async function pruneInstalledAssets(webAssets,inventory){
 if(!await directory(webAssets))return 0;
 const data=JSON.parse(await readFile(inventory,'utf8'));if(!Array.isArray(data.current)||!data.previous||typeof data.previous!=='object')return 0;
 const current=new Set(data.current);let count=0;
 for(const [name,hashes] of Object.entries(data.previous)){
  if(!safeAsset.test(name)||current.has(name)||!Array.isArray(hashes)||!hashes.every(h=>digest.test(h)))continue;
  const file=path.join(webAssets,name);if(!(await lstat(file).catch(()=>null))?.isFile())continue;
  try{const h=createHash('sha256');for await(const chunk of createReadStream(file))h.update(chunk);if(!hashes.includes(h.digest('hex')))continue;await unlink(file);count++;}catch{ /* retry on a later launch if Windows is still using it */ }
 }
 return count;
}
module.exports={pruneUpdateStages,pruneInstalledAssets};
