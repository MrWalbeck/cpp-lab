import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const spki=Buffer.from(await crypto.subtle.exportKey('spki',pair.publicKey)).toString('base64');
const repo='example-fixture/cpp-lab',tag='v0.2.0',base=`https://github.com/${repo}/releases/download/${tag}/`;
const variant={schema:1,version:2,notes:[{id:'notes-1',title:'Class fields',chapter:8,body:'Store related values in an object.'}],questions:[{id:'quiz-1',chapter:8,mode:'choice',prompt:'Which code begins a class?',choices:['class','switch','return'],answer:'class',why:'class begins a class declaration.',hints:['The question asks for a keyword.','Look for the keyword used before the type name.'],difficulty:'Easy'}]};
const by=val=>new TextEncoder().encode(val);
const hash=async content=>Buffer.from(await crypto.subtle.digest('SHA-256',by(content))).toString('hex');
let compiled,oldFetch,oldStorage;const keys=new Map();
async function envelope(value){const raw=by(JSON.stringify(value));return {payload:Buffer.from(raw).toString('base64url'),signature:Buffer.from(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pair.privateKey,raw)).toString('base64url')};}
before(async()=>{const out=(await build({entryPoints:['src/updates.ts'],bundle:true,format:'esm',write:false,platform:'browser',define:{'import.meta.env.VITE_CPP_LAB_ENABLE_UPDATES':JSON.stringify('true'),'import.meta.env.VITE_CPP_LAB_GITHUB_REPO':JSON.stringify(repo),'import.meta.env.VITE_CPP_LAB_VERSION':JSON.stringify('0.1.0'),'import.meta.env.VITE_CPP_LAB_UPDATE_KEY':JSON.stringify(spki)}})).outputFiles[0].text;compiled=await import('data:text/javascript;base64,'+Buffer.from(out).toString('base64'));oldFetch=globalThis.fetch;oldStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>keys.get(key)??null,setItem:(key,value)=>keys.set(key,value)}});});
after(()=>{globalThis.fetch=oldFetch;if(oldStorage)Object.defineProperty(globalThis,'localStorage',oldStorage);else delete globalThis.localStorage;});
test('signed GitHub fixture yields separate available versions, saves content offline and rejects a modified payload',async()=>{
 const text=JSON.stringify(variant),manifest={schema:1,repo,tag,appVersion:'0.2.0',minAppVersion:'0.1.0',content:{version:2,sha256:await hash(text),bytes:by(text).length},android:{sha256:'a'.repeat(64),bytes:48000000}};
 const signed=await envelope(manifest);const names=['cpp-lab-manifest.json','cpp-lab-content.json','cpp-lab-android.apk'];const links=[];let data=text;
 globalThis.fetch=async url=>{links.push(url);if(url===`https://api.github.com/repos/${repo}/releases/latest`)return Response.json({tag_name:tag,draft:false,prerelease:false,body:'Course pack and new app',assets:names.map(name=>({name,browser_download_url:base+name}))});if(url===base+names[0])return Response.json(signed);if(url===base+names[1])return new Response(data);throw Error('Unexpected link: '+url);};
 const candidate=await compiled.checkForUpdate();assert.equal(candidate.androidUrl,base+names[2]);assert.equal(candidate.notes,'Course pack and new app');assert.equal(compiled.isNewer(candidate.manifest.appVersion,'0.1.0'),true);
 const cached=await compiled.applyContent(candidate);assert.deepEqual(cached.notes,variant.notes);assert.equal(compiled.localContent().version,2);assert.equal(links.length,3);
 data=text.replace('Class fields','Class names');await assert.rejects(compiled.applyContent(candidate),/did not match/);assert.equal(compiled.localContent().notes[0].title,'Class fields');
 const corrupt={...signed,payload:Buffer.from(JSON.stringify({...manifest,appVersion:'1.9.0'})).toString('base64url')};await assert.rejects(compiled.verifyManifest(corrupt,spki,repo,tag),/did not match/);
 await assert.rejects(compiled.verifyManifest(signed,spki,'another/repo',tag),/does not match/);
 assert.throws(()=>compiled.assetUrl(repo,'../somewhere',names[0]),/Invalid/);
 assert.throws(()=>compiled.parseContent({...variant,questions:[variant.questions[0],variant.questions[0]]}),/duplicate/);
 assert.throws(()=>compiled.parseContent({...variant,questions:[{...variant.questions[0],choices:['a','b','c']}]}),/Invalid question/);
});
