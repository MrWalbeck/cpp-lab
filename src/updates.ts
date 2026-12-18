import {Capacitor,registerPlugin} from '@capacitor/core';
import releaseTarget from '../release-target.json';
import type {Question} from './questionBank';
export const installedVersion=import.meta.env.VITE_CPP_LAB_VERSION||'0.1.0';
export const updateRepo=import.meta.env.VITE_CPP_LAB_GITHUB_REPO||releaseTarget.repository;
const trustKey=import.meta.env.VITE_CPP_LAB_UPDATE_KEY||'';
const contentCache='cpp-lab:content-v1';
const manifestName='cpp-lab-manifest.json',contentName='cpp-lab-content.json',apkName='cpp-lab-android.apk';
const repoPattern=/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/;
const tagPattern=/^v(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})$/;
const digestPattern=/^[a-f0-9]{64}$/;
const assetHosts=new Set(['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com']);
export const configured=import.meta.env.VITE_CPP_LAB_ENABLE_UPDATES==='true'&&repoPattern.test(updateRepo)&&trustKey.length>=90&&version(installedVersion)!==null;
export type ContentNote={id:string;title:string;body:string;chapter:number};
export type ContentPack={schema:1;version:number;notes:ContentNote[];questions:Question[]};
type AssetSpec={sha256:string;bytes:number};
export type ReleaseManifest={schema:1;repo:string;tag:string;appVersion:string;minAppVersion:string;android?:AssetSpec;windows?:AssetSpec;content?:AssetSpec&{version:number}};
export type UpdateCandidate={manifest:ReleaseManifest;androidUrl?:string;windowsUrl?:string;contentUrl?:string;notes?:string};
interface DesktopUpdater{check():Promise<UpdateCandidate|null>;content():Promise<string>;download():Promise<{version:string}>;open():Promise<'opened'|'missing'|'cancelled'>;}
const desktop=():DesktopUpdater|undefined=>globalThis.window?.cppLabUpdates;
declare global{interface Window{cppLabUpdates?:DesktopUpdater;}}
export const isWindowsUpdater=()=>!!desktop();
interface NativeUpdater{getLatest():Promise<{text?:string}>;getAsset(options:{url:string}):Promise<{text:string}>;install(options:{url:string;sha256:string;bytes:number}):Promise<{permission:boolean;installer?:boolean}>;}
const native=registerPlugin<NativeUpdater>('CppLabUpdater');
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const line=(x:unknown,max:number):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=max;
const realId=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,65}$/.test(x);
export function version(x:unknown){if(typeof x!=='string'||!tagPattern.test(`v${x}`))return null;return x.split('.').map(Number);}
export function isNewer(next:string,current:string){const a=version(next),b=version(current);if(!a||!b)return false;const p=a.findIndex((v,i)=>v!==b[i]);return p>=0&&a[p]>b[p];}
export function assetUrl(repo:string,tag:string,name:string){if(!repoPattern.test(repo)||!tagPattern.test(tag)||![manifestName,contentName,apkName].includes(name))throw Error('Invalid release asset location.');return `https://github.com/${repo}/releases/download/${tag}/${name}`;}
function asset(x:unknown,max:number):x is AssetSpec{return object(x)&&typeof x.sha256==='string'&&digestPattern.test(x.sha256)&&typeof x.bytes==='number'&&Number.isInteger(x.bytes)&&x.bytes>0&&x.bytes<=max;}
function base64(value:string){if(!/^[A-Za-z0-9+/_=-]+$/.test(value))throw Error('Malformed update signature.');const data=atob(value.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(data,c=>c.charCodeAt(0));}
export async function verifyManifest(envelope:unknown,key:string,repo:string,tag:string):Promise<ReleaseManifest>{
 if(!object(envelope)||!line(envelope.payload,20000)||!line(envelope.signature,256))throw Error('Invalid update manifest.');
 const raw=base64(envelope.payload),sig=base64(envelope.signature);if(sig.length!==64)throw Error('Invalid update signature.');
 const pub=await crypto.subtle.importKey('spki',base64(key),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pub,sig,raw))throw Error('Update signature did not match. No update was applied.');
 const m=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 if(!object(m)||m.schema!==1||m.repo!==repo||m.tag!==tag||!version(m.appVersion)||!version(m.minAppVersion))throw Error('This update manifest does not match the release.');
 if(m.tag!==`v${m.appVersion}`||isNewer(String(m.minAppVersion),String(m.appVersion)))throw Error('The signed app version does not match this release.');
 if(m.windows!==undefined&&!asset(m.windows,600_000_000))throw Error('Invalid Windows update metadata.');
 if(m.android!==undefined&&!asset(m.android,120_000_000))throw Error('Invalid Android update metadata.');
 if(m.content!==undefined){const p=m.content;if(!object(p)||!Number.isInteger(p.version)||Number(p.version)<1||Number(p.version)>1_000_000||!asset(p,700_000))throw Error('Invalid course update metadata.');}
 return m as unknown as ReleaseManifest;
}
export function parseContent(data:unknown):ContentPack{
 if(!object(data)||data.schema!==1||!Number.isInteger(data.version)||Number(data.version)<1||Number(data.version)>1_000_000||!Array.isArray(data.notes)||!Array.isArray(data.questions)||data.notes.length>150||data.questions.length>320)throw Error('Invalid course bundle.');
 const ids=new Set<string>();const checkId=(id:unknown)=>{if(!realId(id)||ids.has(id))throw Error('The course bundle contains an invalid or duplicate ID.');ids.add(id);};
 const chapter=(x:unknown)=>typeof x==='number'&&Number.isInteger(x)&&x>=1&&x<=10;
 for(const n of data.notes){if(!object(n)||!line(n.title,100)||!line(n.body,12000)||!chapter(n.chapter))throw Error('Invalid course note.');checkId(n.id);}
 for(const q of data.questions){if(!object(q)||!chapter(q.chapter)||!line(q.prompt,1000)||!['choice','trace','bug','blank','order'].includes(String(q.mode))||!['Easy','Medium','Hard'].includes(String(q.difficulty))||!Array.isArray(q.choices)||q.choices.length<3||q.choices.length>5||!q.choices.every(c=>line(c,600))||new Set(q.choices).size!==q.choices.length||q.choices.filter(c=>c===q.answer).length!==1||!line(q.why,1800)||!Array.isArray(q.hints)||q.hints.length!==2||!q.hints.every(h=>line(h,1000))||(q.code!==undefined&&!line(q.code,7000)))throw Error('Invalid question in the course bundle.');checkId(q.id);}
 const pack=data as unknown as ContentPack;
 return {schema:1,version:pack.version,notes:pack.notes.map(n=>({id:n.id,title:n.title,body:n.body,chapter:n.chapter})),questions:pack.questions.map(q=>({id:q.id,chapter:q.chapter,mode:q.mode,prompt:q.prompt,choices:[...q.choices],answer:q.answer,why:q.why,hints:[q.hints[0],q.hints[1]],code:q.code,lineChoices:q.lineChoices===true,difficulty:q.difficulty}))};
}
export function localContent(){try{const raw=localStorage.getItem(contentCache);return raw?parseContent(JSON.parse(raw)):null;}catch{return null;}}
export function saveContent(pack:ContentPack){const current=localContent();if(current&&pack.version<=current.version)return current;localStorage.setItem(contentCache,JSON.stringify(pack));return pack;}
async function checkedText(url:string,max:number,releaseFile:boolean){
 if(releaseFile&&Capacitor.isNativePlatform()){const text=(await native.getAsset({url})).text;if(new TextEncoder().encode(text).length>max)throw Error('The update file exceeds its size limit.');return text;}
 const timeout=new AbortController();const t=setTimeout(()=>timeout.abort(),16000);
 try{const response=await fetch(url,{credentials:'omit',cache:'no-store',signal:timeout.signal});
 const final=new URL(response.url||url);if(!response.ok||final.protocol!=='https:'||(releaseFile?!assetHosts.has(final.hostname):final.hostname!=='api.github.com'))throw Error(response.status===404?'No release is available yet.':'GitHub could not return this update.');
 if(Number(response.headers.get('content-length'))>max||!response.body)throw Error('The update file exceeds its size limit.');
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 try{while(true){const p=await reader.read();if(p.done)break;size+=p.value.length;if(size>max)throw Error('The update file exceeds its size limit.');text+=decoder.decode(p.value,{stream:true});}return text+decoder.decode();}finally{void reader.cancel().catch(()=>{});}}finally{clearTimeout(t);}
}
export async function checkForUpdate():Promise<UpdateCandidate|null>{
 if(!configured)throw Error('The release source has not been configured for this build.');
 const host=desktop();if(host)return host.check();
 const repo=updateRepo;
 const text=Capacitor.getPlatform()==='android'?(await native.getLatest()).text:await checkedText(`https://api.github.com/repos/${repo}/releases/latest`,700000,false);
 if(!text)return null;
 const r=JSON.parse(text);
 if(!r||r.draft!==false||r.prerelease!==false||typeof r.tag_name!=='string'||!tagPattern.test(r.tag_name))throw Error('No stable update release was found.');
 const tag=r.tag_name;const list=Array.isArray(r.assets)?r.assets:[];const has=(name:string)=>list.filter((v:unknown)=>object(v)&&v.name===name&&v.browser_download_url===assetUrl(repo,tag,name)).length===1;
 if(!has(manifestName)){if(isNewer(tag.slice(1),installedVersion))throw Error('The new release does not have a trusted update manifest.');return null;}
 const envelope=JSON.parse(await checkedText(assetUrl(repo,tag,manifestName),24000,true));const manifest=await verifyManifest(envelope,trustKey,repo,tag);
 if(manifest.android&&!has(apkName)||manifest.content&&!has(contentName))throw Error('This release is missing an asset listed in its signed manifest.');
 if(isNewer(installedVersion,manifest.appVersion))return null;
 const notes=typeof r.body==='string'?r.body.slice(0,6000).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim():'';
 return {manifest,notes,androidUrl:manifest.android?assetUrl(repo,tag,apkName):undefined,contentUrl:manifest.content?assetUrl(repo,tag,contentName):undefined};
}
export async function applyContent(candidate:UpdateCandidate){
 if(!candidate.contentUrl||!candidate.manifest.content)throw Error('No course update was found.');
 if(isNewer(candidate.manifest.minAppVersion,installedVersion))throw Error('Update the app before applying this course bundle.');
 const meta=candidate.manifest.content,host=desktop(); const text=host?await host.content():await checkedText(candidate.contentUrl,700000,true),bytes=new TextEncoder().encode(text);
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(actual!==meta.sha256||bytes.length!==meta.bytes)throw Error('The course bundle did not match its signed manifest.');
 const pack=parseContent(JSON.parse(text));if(pack.version!==meta.version)throw Error('The course bundle has an unexpected version.');
 return saveContent(pack);
}
export async function installAndroid(candidate:UpdateCandidate){if(!candidate.androidUrl||!candidate.manifest.android)throw Error('No Android APK was found.');if(Capacitor.getPlatform()!=='android')throw Error('Use an Android device to install this update.');return native.install({url:candidate.androidUrl,...candidate.manifest.android});}

export async function downloadWindows(){const host=desktop();if(!host)throw Error('Use the Windows app to download Setup.');return host.download();}
export async function openWindows(){const host=desktop();if(!host)throw Error('Use the Windows app to open Setup.');return host.open();}
