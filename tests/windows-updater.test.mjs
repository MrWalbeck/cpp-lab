import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import runtime from '../desktop/update-runtime.cjs';
const {createUpdateRuntime}=runtime;
const k=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const pub=k.publicKey.export({format:'der',type:'spki'}).toString('base64');
const repo='FixtureOwner/cpp-lab',tag='v0.1.6',api=`https://api.github.com/repos/${repo}/releases/latest`,root=`https://github.com/${repo}/releases/download/${tag}/`;
const signed='cpp-lab-manifest.json',setup='cpp-lab-windows-x64-setup.exe',content='cpp-lab-content.json';
const cdn='https://release-assets.githubusercontent.com/fixture/download?token=TEST';
const installer=Buffer.from('Inert fixture bytes; no executable code.\n');const notes='New practice labs.\nMore examples.';
const data=Buffer.from(JSON.stringify({schema:1,version:3,notes:[],questions:[]}));
const info=b=>({bytes:b.length,sha256:createHash('sha256').update(b).digest('hex')});
const spec={schema:1,repo,tag,appVersion:'0.1.6',minAppVersion:'0.1.5',windows:info(installer),content:{...info(data),version:3}};
const envelope=value=>{const p=Buffer.from(JSON.stringify(value));return {payload:p.toString('base64url'),signature:sign('sha256',p,{key:k.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')};};
const listing={tag_name:tag,draft:false,prerelease:false,body:notes,assets:[signed,setup,content].map(name=>({name,browser_download_url:root+name}))};
const redirect=url=>new Response(null,{status:302,headers:{location:url}});
async function fixture(t,{installedVersion='0.1.5',list=listing,manifest=envelope(spec),target=cdn,body=installer}={}){
 const calls=[];const d=await mkdtemp(path.join(tmpdir(),'cpplab-test-update-'));t.after(()=>rm(d,{force:true,recursive:true}));
 const fetchImpl=async(url,o)=>{calls.push(url);assert.equal(o.credentials,'omit');assert.equal(o.redirect,'manual');assert.equal(o.cache,'no-store');assert.ok(o.signal instanceof AbortSignal);
  if(url===api)return list instanceof Response?list:Response.json(list);
  if(url===root+signed)return Response.json(manifest);
  if(url===root+content)return new Response(data);
  if(url===root+setup)return redirect(target);
  if(url===cdn)return new Response(body);
  throw Error('Unexpected request: '+url);};
 return {d,calls,update:createUpdateRuntime({repo,installedVersion,publicKey:pub},{workRoot:d,fetchImpl})};
}
test('signed Windows check shows notes, validates content, streams a file, and only launches after explicit consent',async t=>{
 const {calls,update}=await fixture(t);assert.equal(await update.launch(async()=>true,async()=>assert.fail()),'missing');
 const candidate=await update.check();assert.equal(candidate.notes,notes);assert.equal(candidate.windowsUrl,root+setup);assert.deepEqual(calls,[api,root+signed]);
 assert.deepEqual(await update.download(),{version:'0.1.6'});assert.deepEqual(calls,[api,root+signed,root+setup,cdn]);
 assert.equal(await update.launch(async()=>false,async()=>assert.fail()),'cancelled');
 let invoked=false;assert.equal(await update.launch(async v=>{assert.equal(v,'0.1.6');return true;},async file=>{assert.equal(path.basename(file),'Cpp-Lab-Setup.exe');assert.deepEqual(await readFile(file),installer);invoked=true;}),'opened');assert.ok(invoked);
 assert.equal(await update.launch(async()=>true,async()=>assert.fail()),'missing');assert.equal(await update.content(),data.toString());
});
test('Windows denies wrong key payloads, prereleases, missing assets, and unsigned future releases',async t=>{
 for(const [opts,err] of [
  [{manifest:{...envelope(spec),payload:Buffer.from(JSON.stringify({...spec,repo:'changed/repo'})).toString('base64url')}},/signature/],
  [{manifest:envelope({...spec,tag:'v0.1.7'})},/does not match/],
  [{list:{...listing,prerelease:true}},/stable/],
  [{list:{...listing,assets:[listing.assets[0]]}},/missing/],
  [{list:{...listing,assets:listing.assets.slice(1)}},/trusted update manifest/],
  [{list:redirect(cdn)},/expected update file/],
 ]){const {update,calls}=await fixture(t,opts);await assert.rejects(update.check(),err);assert.ok(calls.length<=2);await assert.rejects(update.download(),/No newer/);}
});
test('Windows rejects unsafe redirects, altered downloads, and altered files after a valid download',async t=>{
 for(const [opts,err] of [
  [{target:'https://attacker.example/setup.exe'},/allowed source/],
  [{target:'https://github.com/OtherOwner/repo/releases/download/v1.0.0/setup.exe'},/allowed source/],
  [{body:Buffer.alloc(installer.length,44)},/did not match/],
  [{body:Buffer.alloc(installer.length+1,44)},/larger/],
 ]){const {update,calls,d}=await fixture(t,opts);await update.check();await assert.rejects(update.download(),err);assert.deepEqual(await readdir(d),[]);assert.ok(calls.every(url=>url.startsWith('https://api.github.com/')||url.startsWith(root)||url===cdn));}
 const {update,d}=await fixture(t);await update.check();await update.download();const [folder]=await readdir(d);await writeFile(path.join(d,folder,'Cpp-Lab-Setup.exe'),Buffer.alloc(installer.length,1));
 await assert.rejects(update.launch(async()=>true,async()=>assert.fail()),/has changed/);assert.deepEqual(await readdir(d),[]);
});
test('a missing or unsigned older release is normal, and downgrade is never offered',async t=>{
 const old=await fixture(t,{installedVersion:'0.1.6',list:{...listing,assets:[]}});assert.equal(await old.update.check(),null);assert.deepEqual(old.calls,[api]);
 const absent=await fixture(t,{list:new Response(null,{status:404})});assert.equal(await absent.update.check(),null);
 const downgrade=await fixture(t,{installedVersion:'0.1.7'});assert.equal(await downgrade.update.check(),null);await assert.rejects(downgrade.update.download(),/No newer/);
});
