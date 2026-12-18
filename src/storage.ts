import {EDITOR_BASE_SIZE,EDITOR_SIZES} from './compiler/editorZoom';
import {useEffect,useRef,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {startingCode} from './content';
import {MAX_CODE,MAX_PROGRAMS,normalizeFilename,type Program} from './programs';
import {openWorkspace,reconcileLegacyFolders,type Folder} from './workspaceTree';
import {normalizeFreeNotes,type FreeNote} from './notesModel';
import type {Review,Card} from './flashcards';
export type Theme='dark'|'light'|'system';
export type ReadingSize='standard'|'large'|'extra-large';
type EditorPrefs={font:number;tabSize:number;wordWrap:boolean;lineNumbers:boolean;autoClose:boolean;autoIndent:boolean;dotMembers:boolean;liveChecks:boolean};
export type PracticeStats={answers:number;correct:number;quizRuns:number;programRuns:number;solved:string[];labAttempts:string[];review:string[]};
export type State={version:1;name:string;theme:Theme;readingSize:ReadingSize;reduceMotion:boolean;haptics:boolean;sound:boolean;level:string;setup:boolean;autocomplete:boolean;draft:string;input:string;activeProgramId:string;programs:Program[];projectFolders:Folder[];lesson:string;done:string[];bookmarks:string[];notes:Record<string,string>;freeNotes:FreeNote[];labDrafts:Record<string,string>;cardReviews:Record<string,Review>;customCards:Card[];editor:EditorPrefs;stats:PracticeStats;study:Record<string,number>;modified:number};
const defaultProgram={id:'main',name:'main.cpp',code:startingCode,input:'',folder:'',favorite:false,updated:0};
const defaultEditor:EditorPrefs={font:EDITOR_BASE_SIZE,tabSize:4,wordWrap:false,lineNumbers:true,autoClose:true,autoIndent:true,dotMembers:true,liveChecks:true};
export const defaultStats:PracticeStats={answers:0,correct:0,quizRuns:0,programRuns:0,solved:[],labAttempts:[],review:[]};
export const defaultState:State={version:1,name:'',theme:'dark',readingSize:'standard',reduceMotion:false,haptics:false,sound:false,level:'Beginner',setup:false,autocomplete:false,draft:startingCode,input:'',activeProgramId:'main',programs:[defaultProgram],projectFolders:[],lesson:'structure',done:[],bookmarks:[],notes:{},freeNotes:[],labDrafts:{},cardReviews:{},customCards:[],editor:defaultEditor,stats:defaultStats,study:{},modified:0};
const key='cpp-lab:v1',nativeKey='cpp-lab-recovery-1';
const str=(v:unknown,max=MAX_CODE,fallback='')=>typeof v==='string'?v.slice(0,max):fallback;
const preservedText=(v:unknown,fallback='')=>typeof v==='string'?v:fallback;
const arr=(value:unknown,max=2000)=>Array.isArray(value)?[...new Set(value.filter((x):x is string=>typeof x==='string'&&x.length<=80))].slice(0,max):[];
const int=(value:unknown,max=1_000_000_000)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?Math.min(value,max):0;
const record=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
export function normalizeState(input:unknown):State{
 const v=record(input);if(v.version!==1)throw new Error('This backup format is not supported.');
 const raw=Array.isArray(v.programs)?v.programs.slice(0,MAX_PROGRAMS):[];
 const seen=new Set<string>();
 let programs=raw.flatMap((item):Program[]=>{const p=record(item);const id=str(p.id,48),name=normalizeFilename(str(p.name,80));if(!/^[a-zA-Z0-9-]{1,48}$/.test(id)||seen.has(id)||!name||typeof p.code!=='string')return [];seen.add(id);const code=preservedText(p.code);const input=preservedText(p.input);return [{id,name,code,input,folder:str(p.folder,200).trim(),folderId:typeof p.folderId==='string'?p.folderId:undefined,favorite:p.favorite===true,updated:int(p.updated,Number.MAX_SAFE_INTEGER)}];});
 if(!programs.length)programs.push({...defaultProgram,code:preservedText(v.draft,startingCode),input:preservedText(v.input)});
 const workspace=openWorkspace(v.projectFolders,programs);programs=workspace.programs;
 const active=programs.find(p=>p.id===v.activeProgramId)??programs[0];const editor=record(v.editor),prefs=record(v.stats);
 const stat={answers:int(prefs.answers),correct:Math.min(int(prefs.correct),int(prefs.answers)),quizRuns:int(prefs.quizRuns),programRuns:int(prefs.programRuns),solved:arr(prefs.solved),labAttempts:arr(prefs.labAttempts),review:arr(prefs.review)};
 const notes=Object.fromEntries(Object.entries(record(v.notes)).filter(([id,text])=>/^[\w-]{1,80}$/.test(id)&&typeof text==='string').slice(0,500).map(([id,text])=>[id,preservedText(text)]));
 const labDrafts=Object.fromEntries(Object.entries(record(v.labDrafts)).filter(([id,text])=>/^[\w-]{1,80}$/.test(id)&&typeof text==='string').slice(0,1000).map(([id,text])=>[id,preservedText(text)]));
 const cardReviews=Object.fromEntries(Object.entries(record(v.cardReviews)).filter(([id])=>/^[\w-]{1,80}$/.test(id)).slice(0,1000).map(([id,value])=>{const r=record(value);return [id,{due:int(r.due,Number.MAX_SAFE_INTEGER),interval:int(r.interval,365),ease:typeof r.ease==='number'?Math.max(1.3,Math.min(9,r.ease)):2.5,reps:int(r.reps)}];}));
 const customCards=Array.isArray(v.customCards)?v.customCards.slice(0,100).flatMap((value):Card[]=>{const c=record(value);const id=str(c.id,80),front=str(c.front,120),back=str(c.back,600);return /^custom-[\w-]+$/.test(id)&&front&&back?[{id,front,back,deck:'Custom'}]:[];}):[];
 const study=Object.fromEntries(Object.entries(record(v.study)).filter(([k])=>/^\d{4}-\d{2}-\d{2}$/.test(k)).sort((a,b)=>a[0].localeCompare(b[0])).slice(-365).map(([d,seconds])=>[d,int(seconds,86_400)]));
 return {...defaultState,name:str(v.name,40),level:['Beginner','Some experience','Advanced'].includes(String(v.level))?String(v.level):'Beginner',theme:['dark','light','system'].includes(String(v.theme))?v.theme as Theme:'dark',readingSize:v.readingSize==='large'||v.readingSize==='extra-large'?v.readingSize:'standard',reduceMotion:v.reduceMotion===true,haptics:v.haptics===true,sound:v.sound===true,setup:v.setup===true,autocomplete:v.autocomplete===true,modified:int(v.modified,Number.MAX_SAFE_INTEGER),programs,projectFolders:workspace.folders,activeProgramId:active.id,draft:active.code,input:active.input,lesson:str(v.lesson,80,defaultState.lesson),done:arr(v.done),bookmarks:arr(v.bookmarks),notes,freeNotes:normalizeFreeNotes(v.freeNotes),labDrafts,cardReviews,customCards,editor:{font:(EDITOR_SIZES as readonly number[]).includes(Number(editor.font))?Number(editor.font):EDITOR_BASE_SIZE,tabSize:editor.tabSize===2?2:4,wordWrap:editor.wordWrap===true,lineNumbers:editor.lineNumbers!==false,autoClose:editor.autoClose!==false,autoIndent:editor.autoIndent!==false,dotMembers:editor.dotMembers!==false,liveChecks:editor.liveChecks!==false},stats:stat,study};
}
export function patchState(prev:State,patch:Partial<State>):State{
  const value={...prev,...patch,modified:Date.now()};
  if(patch.programs&&!patch.projectFolders){const w=reconcileLegacyFolders({folders:prev.projectFolders,programs:prev.programs},patch.programs);value.projectFolders=w.folders;value.programs=w.programs;}
  let active=value.programs.find(x=>x.id===value.activeProgramId);
  if(!active){active=value.programs[0]??{...defaultProgram};value.activeProgramId=active.id;if(!value.programs.length)value.programs=[active];}
  const idChanged=value.activeProgramId!==prev.activeProgramId;
  const draft=patch.draft!==undefined?patch.draft:idChanged||patch.programs?active.code:prev.draft;
  const input=patch.input!==undefined?patch.input:idChanged||patch.programs?active.input:prev.input;
  value.draft=draft;value.input=input;
  if(draft!==active.code||input!==active.input)value.programs=value.programs.map(p=>p.id===value.activeProgramId?{...p,code:draft,input,updated:value.modified}:p);
  return value;
}
function local(){try{const value=localStorage.getItem(key);if(!value)return defaultState;const raw=JSON.parse(value);if(!raw.labDrafts){const drafts:Record<string,string>={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k?.startsWith('cpp-lab:challenge:')){const code=localStorage.getItem(k);if(code)drafts[k.slice('cpp-lab:challenge:'.length)]=code;}}raw.labDrafts=drafts;}return normalizeState(raw);}catch{return defaultState;}}
async function restoreNative():Promise<State|undefined>{
 if(!Capacitor.isNativePlatform())return;
 const {Preferences}=await import('@capacitor/preferences');const value=(await Preferences.get({key:nativeKey})).value;
 if(!value)return;
 const meta=JSON.parse(value);const {Filesystem,Directory,Encoding}=await import('@capacitor/filesystem');if(!Array.isArray(meta.programs)||meta.programs.length>MAX_PROGRAMS)return;
 const programs=await Promise.all(meta.programs.map(async(p:Program)=>{if(!/^[a-zA-Z0-9-]{1,48}$/.test(p.id))throw new Error('Invalid local program ID');const result=await Filesystem.readFile({path:`programs/${p.id}.cpp`,directory:Directory.Data,encoding:Encoding.UTF8});return {...p,code:result.data};}));
 return normalizeState({...meta,programs});
}
let nativeSerial:Promise<void>=Promise.resolve();
async function saveNative(state:State,written:Map<string,string>){
 const {Preferences}=await import('@capacitor/preferences');const {Filesystem,Directory,Encoding}=await import('@capacitor/filesystem');
 for(const p of state.programs){if(written.get(p.id)===p.code)continue;await Filesystem.writeFile({path:`programs/${p.id}.cpp`,data:p.code,directory:Directory.Data,encoding:Encoding.UTF8,recursive:true});written.set(p.id,p.code);}
 const programs=state.programs.map(({code:_code,...metadata})=>metadata);
 await Preferences.set({key:nativeKey,value:JSON.stringify({...state,draft:undefined,input:undefined,programs})});
 const remaining=new Set(programs.map(p=>p.id));for(const id of written.keys()){if(remaining.has(id))continue;try{await Filesystem.deleteFile({path:`programs/${id}.cpp`,directory:Directory.Data});}catch{ /* missing file is already deleted */ }written.delete(id);}
}
export function useLabState(){
 const [data,setData]=useState(local),[storageError,setStorageError]=useState(false);
 const lastNative=useRef(new Map<string,string>()),current=useRef(data);current.current=data;
 const [hydrated,setHydrated]=useState(!Capacitor.isNativePlatform());
 useEffect(()=>{if(!Capacitor.isNativePlatform())return;let alive=true;void restoreNative().then(native=>{if(alive&&native&&native.modified>current.current.modified)setData(native);}).catch(()=>{}).finally(()=>{if(alive)setHydrated(true);});return()=>{alive=false;};},[]);
 useEffect(()=>{
  if(!hydrated)return;
  let localOK=false;try{localStorage.setItem(key,JSON.stringify(data));localOK=true;setStorageError(false);}catch{setStorageError(true);}
  if(!Capacitor.isNativePlatform())return;
  const save=()=>{const wanted=current.current;nativeSerial=nativeSerial.catch(()=>{}).then(()=>saveNative(wanted,lastNative.current)).then(()=>{if(current.current===wanted)setStorageError(false);}).catch(()=>{if(!localOK&&current.current===wanted)setStorageError(true);});};
  const timer=window.setTimeout(save,220);window.addEventListener('pagehide',save);window.addEventListener('visibilitychange',save);
  return()=>{window.clearTimeout(timer);window.removeEventListener('pagehide',save);window.removeEventListener('visibilitychange',save);};
 },[data,hydrated]);
 return {data,setData,storageError,hydrated};
}
export function localDay(date=new Date()){return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
