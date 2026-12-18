'use strict';
const {createHash,createPublicKey,verify,timingSafeEqual}=require('node:crypto');
const {mkdir,mkdtemp,open,rename,rm,stat,writeFile}=require('node:fs/promises');
const {createReadStream}=require('node:fs');
const path=require('node:path');
const {pruneUpdateStages}=require('./windows-maintenance.cjs');
const repoPattern=/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/;
const versionPattern=/^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/;
const digestPattern=/^[a-f0-9]{64}$/;
const signedName='cpp-lab-manifest.json',windowsName='cpp-lab-windows-x64-setup.exe',contentName='cpp-lab-content.json';
const assetHosts=new Set(['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']);
const trusted=(value,hosts)=>value instanceof URL&&value.protocol==='https:'&&hosts.has(value.hostname)&&!value.port&&!value.username&&!value.password&&!value.hash;
const spec=(x,max)=>x!==null&&typeof x==='object'&&digestPattern.test(x.sha256)&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=max;
const version=v=>typeof v==='string'&&versionPattern.test(v)?v.split('.').map(Number):null;
const newer=(n,c)=>{const a=version(n),b=version(c);if(!a||!b)return false;const i=a.findIndex((x,k)=>x!==b[k]);return i!==-1&&a[i]>b[i];};
const notesFor=x=>typeof x==='string'?x.slice(0,6000).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim():'';
const decodeJson=b=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
const verifyBytes=(bytes,expected)=>bytes.length===32&&timingSafeEqual(bytes,Buffer.from(expected,'hex'));
function createUpdateRuntime(settings,{fetchImpl=globalThis.fetch,workRoot}={}){
 const {repo,installedVersion,publicKey}=settings;
 if(!repoPattern.test(repo)||!version(installedVersion)||typeof workRoot!=='string')throw Error('Updates are not configured.');
 const key=createPublicKey({key:Buffer.from(publicKey,'base64'),format:'der',type:'spki'});
 if(key.asymmetricKeyType!=='ec'||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw Error('Invalid release trust key.');
 const root=`https://github.com/${repo}/releases/download/`,latest=new URL(`https://api.github.com/repos/${repo}/releases/latest`);
 const src=(tag,name)=>root+tag+'/'+name;
 let candidate,prepared;
 async function response(value,cap,ms,kind){
  const signal=AbortSignal.timeout(ms);let url=new URL(value);
  for(let i=0;i<=4;i++){
   if(kind==='api'?url.href!==latest.href:!trusted(url,assetHosts)||url.hostname==='github.com'&&(i>0||!url.href.startsWith(root)||url.search))throw Error('Update request left the allowed source.');
   const res=await fetchImpl(url.href,{redirect:'manual',credentials:'omit',cache:'no-store',signal,headers:{'User-Agent':'CppLab-Updater','Accept':kind==='api'?'application/vnd.github+json':'application/octet-stream'}});
   if(kind==='api'&&res.status===404){await res.body?.cancel();return null;}
   if([301,302,303,307,308].includes(res.status)&&kind!=='api'){
    const dest=res.headers.get('location');await res.body?.cancel();if(!dest)break;url=new URL(dest,url);continue;
   }
   if(res.status!==200||!res.body||Number(res.headers.get('content-length'))>cap){await res.body?.cancel();throw Error('GitHub did not return the expected update file.');}
   return res;
  }
  throw Error('GitHub redirected the update unexpectedly.');
 }
 async function read(value,cap,kind='asset'){
  const res=await response(value,cap,18000,kind);if(!res)return null;
  const reader=res.body.getReader();let n=0;const items=[];
  try{while(true){const item=await reader.read();if(item.done)break;n+=item.value.byteLength;if(n>cap)throw Error('Update metadata is too large.');items.push(item.value);}return Buffer.concat(items,n);}finally{await reader.cancel().catch(()=>{});}
 }
 async function check(){
  candidate=undefined;
  const info=await read(latest.href,700000,'api');if(!info)return null;
  const r=decodeJson(info);if(!r||r.draft!==false||r.prerelease!==false||typeof r.tag_name!=='string'||!/^v[0-9.]+$/.test(r.tag_name)||!version(r.tag_name.slice(1)))throw Error('No stable Cpp Lab release was returned.');
  const tag=r.tag_name;const available=(name)=>Array.isArray(r.assets)&&r.assets.filter(x=>x?.name===name&&x.browser_download_url===src(tag,name)).length===1;
  if(!available(signedName)){if(newer(tag.slice(1),installedVersion))throw Error('The new release does not have a trusted update manifest.');return null;}
  const rawEnvelope=await read(src(tag,signedName),24000);const e=decodeJson(rawEnvelope);
  if(!e||typeof e.payload!=='string'||typeof e.signature!=='string'||!/^[\w-]{1,22000}$/.test(e.payload)||!/^[\w-]{86}$/.test(e.signature))throw Error('Invalid update manifest.');
  const payload=Buffer.from(e.payload,'base64url'),sig=Buffer.from(e.signature,'base64url');
  if(sig.length!==64||!verify('sha256',payload,{key,dsaEncoding:'ieee-p1363'},sig))throw Error('The release signature did not match.');
  const m=decodeJson(payload);
  if(!m||m.schema!==1||m.repo!==repo||m.tag!==tag||tag!==`v${m.appVersion}`||!version(m.minAppVersion)||newer(m.minAppVersion,m.appVersion))throw Error('The signed manifest does not match this release.');
  if(m.windows!==undefined&&(!spec(m.windows,600000000)||!available(windowsName)))throw Error('This release is missing its signed Windows Setup.');
  if(m.content!==undefined&&(!spec(m.content,700000)||!Number.isInteger(m.content.version)||m.content.version<1||m.content.version>1000000||!available(contentName)))throw Error('This release is missing its signed course bundle.');
  if(newer(installedVersion,m.appVersion))return null;
  candidate={manifest:{schema:1,repo,tag,appVersion:m.appVersion,minAppVersion:m.minAppVersion,windows:m.windows,content:m.content},notes:notesFor(r.body),windowsUrl:m.windows&&src(tag,windowsName),contentUrl:m.content&&src(tag,contentName)};
  return candidate;
 }
 async function content(){
  const c=candidate;if(!c?.contentUrl||newer(c.manifest.minAppVersion,installedVersion))throw Error('No compatible signed course update.');
  const meta=c.manifest.content,b=await read(c.contentUrl,meta.bytes);if(b.length!==meta.bytes||!verifyBytes(createHash('sha256').update(b).digest(),meta.sha256))throw Error('The course bundle did not match the signed version.');
  return new TextDecoder('utf-8',{fatal:true}).decode(b);
 }
 async function fileIntegrity(file,meta){
  if((await stat(file)).size!==meta.bytes)return false;
  const h=createHash('sha256');for await(const chunk of createReadStream(file)){h.update(chunk);}return verifyBytes(h.digest(),meta.sha256);
 }
 async function download(){
  const c=candidate,meta=c?.manifest.windows;
  if(!c?.windowsUrl||!meta||!newer(c.manifest.appVersion,installedVersion))throw Error('No newer signed Windows Setup is available.');
  if(prepared){const old=prepared;prepared=undefined;await rm(old.d,{recursive:true,force:true}).catch(()=>{});}
  if((await pruneUpdateStages(workRoot,installedVersion,{forDownload:true})).remaining)throw Error('Close the other Windows Setup window before downloading again.');
  await mkdir(workRoot,{recursive:true,mode:0o700});const d=await mkdtemp(path.join(workRoot,'setup-'));
  const partial=path.join(d,'setup.part'),file=path.join(d,'Cpp-Lab-Setup.exe');
  try{
   const res=await response(c.windowsUrl,meta.bytes,1800000,'asset');const h=createHash('sha256'),reader=res.body.getReader();let n=0,f;
   try{f=await open(partial,'wx',0o600);while(true){const item=await reader.read();if(item.done)break;n+=item.value.byteLength;if(n>meta.bytes)throw Error('The installer is larger than expected.');h.update(item.value);await f.writeFile(item.value);}if(n!==meta.bytes||!verifyBytes(h.digest(),meta.sha256))throw Error('The installer did not match the signed release.');await f.sync();}finally{await reader.cancel().catch(()=>{});if(f)await f.close();}
   await rename(partial,file);await writeFile(path.join(d,'release-version.json'),JSON.stringify({version:c.manifest.appVersion}),{flag:'wx',mode:0o600});prepared={d,file,meta,c};return {version:c.manifest.appVersion};
  }catch(err){await rm(d,{recursive:true,force:true}).catch(()=>{});throw err;}
 }
 async function launch(ask,run){
  if(!prepared)return 'missing';const item=prepared;
  if(item.c!==candidate)throw Error('Check for updates again before opening Setup.');
  if(!await ask(item.c.manifest.appVersion))return 'cancelled';
  if(!await fileIntegrity(item.file,item.meta)){prepared=undefined;await rm(item.d,{recursive:true,force:true}).catch(()=>{});throw Error('The verified Setup file has changed.');}
  if(item!==prepared||item.c!==candidate)throw Error('This update offer is no longer current.');
  await run(item.file);prepared=undefined;return 'opened';
 }
 return {check,content,download,launch};
}
module.exports={createUpdateRuntime};
