import {useEffect,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {CodeXml,FolderOpen,GitBranch,Plus,Trash2} from 'lucide-react';
import {DiagramCanvas} from './DiagramCanvas';
import {generateDiagramCode,type Access,type DiagramClass,type DiagramMember} from './diagramModel';
import type {DiagramStandard} from './compiler/diagramParser';
import {importDiagramFiles,MAX_PROJECT_BYTES,type DiagramFile} from './compiler/diagramProject';
import './diagram.css';

const example=`#include <string>

class Person {
public:
    virtual std::string role() const = 0;
protected:
    std::string name;
};

struct Mentor {
    void review();
};

struct Course {
    int code;
    std::string title;
};

class Student : public Person, public Mentor {
public:
    std::string role() const override;
    void setMarks(int value);
private:
    int marks = 0;
    Course course;
};`;
const projectExample:DiagramFile[]=[
 {path:'include/Person.hpp',source:'#pragma once\n#include <string>\nnamespace campus {\nstruct Person { virtual std::string role() const = 0; };\nstruct Mentor { void review(); };\n}'},
 {path:'include/Course.hpp',source:'#pragma once\n#include <string>\nnamespace campus { struct Course { int code; std::string title; }; }'},
 {path:'include/Student.hpp',source:'#pragma once\n#include "Person.hpp"\n#include "Course.hpp"\nnamespace campus { class Student : public Person, public Mentor { public: std::string role() const override; private: Course current; }; }'},
 {path:'src/Student.cpp',source:'#include "Student.hpp"\nstd::string campus::Student::role() const { return "Student"; }'},
 {path:'src/main.cpp',source:'#include "Student.hpp"\nint main() { campus::Student student; }'},
];
const makeClass=(n:number):DiagramClass=>({name:`Class${n}`,kind:'class',members:[],bases:[]});
const accesses:Access[]=['public','protected','private'];
export default function Diagram({draft,save}:{draft:string;save:(code:string)=>void}){
 const [tab,setTab]=useState<'source'|'project'|'build'>('source'),[input,setInput]=useState(draft),[standard,setStandard]=useState<DiagramStandard>('c++17');
 const [files,setFiles]=useState<DiagramFile[]>([]),[importing,setImporting]=useState(false),[fileError,setFileError]=useState(''),[resultMode,setResultMode]=useState<'source'|'project'>('source');
 const folderPicker=useRef<HTMLInputElement>(null),filePicker=useRef<HTMLInputElement>(null);
 const [classes,setClasses]=useState<DiagramClass[]>([]),[made,setMade]=useState<DiagramClass[]>([makeClass(1)]);
 const [sourceError,setSourceError]=useState(''),[builderError,setBuilderError]=useState(''),[warning,setWarning]=useState(''),[generated,setGenerated]=useState(''),[progress,setProgress]=useState(''),[result,setResult]=useState(0),[dirty,setDirty]=useState(false);
 const worker=useRef<Worker>(),timeout=useRef<number>(),counter=useRef(2);const navigate=useNavigate();
 const stop=()=>{worker.current?.terminate();worker.current=undefined;window.clearTimeout(timeout.current);};
 useEffect(()=>stop,[]);
 useEffect(()=>{folderPicker.current?.setAttribute('webkitdirectory','');},[tab]);
 const parse=(mode:'source'|'project')=>{
  const selected=mode==='source'?[{path:'main.cpp',source:input}]:files;
  setResultMode(mode);setProgress('Starting local C++ parser…');setSourceError('');setWarning('');setClasses([]);setDirty(false);
  const finish=()=>{window.clearTimeout(timeout.current);setProgress('');};
  const fail=(message:string)=>{stop();finish();setSourceError(message);};
  const arm=()=>{window.clearTimeout(timeout.current);timeout.current=window.setTimeout(()=>fail('One compiler step stopped responding. Try a smaller source folder or check its headers.'),60000);};
  try{
   const w=worker.current??=new Worker(new URL('./compiler/diagram.worker.ts',import.meta.url),{type:'module'});
   w.onerror=()=>fail('The local class parser could not start.');
   w.onmessage=({data})=>{if(data.progress){setProgress(data.progress);arm();return;}finish();if(data.error)setSourceError(data.error);else{setClasses(data.classes);setWarning(data.warning);setResult(r=>r+1);}};
   arm();w.postMessage({files:selected,standard,toolchain:new URL('toolchain/bundle.js',document.baseURI).href});
  }catch{fail('The local class parser could not start.');}
 };
 const load=async(list:FileList|null,replace:boolean)=>{
  if(!list?.length)return;setImporting(true);setFileError('');
  try{const next=await importDiagramFiles(list);const prior=replace?[]:files;const paths=new Set(prior.map(f=>f.path));const encoder=new TextEncoder();if([...prior,...next].reduce((sum,f)=>sum+encoder.encode(f.source).length,0)>MAX_PROJECT_BYTES)throw Error('The project exceeds the 8 MB source workspace size. Remove files you do not need.');const dupe=next.find(f=>paths.has(f.path));if(dupe)throw Error(`${dupe.path} is already selected. Remove the older file before adding its replacement.`);setFiles([...prior,...next]);setDirty(true);}
  catch(e){setFileError(e instanceof Error?e.message:'Could not read the selected files.');}
  finally{setImporting(false);}
 };
 const editSource=(value:string)=>{setInput(value);if(resultMode==='source'){setDirty(true);setSourceError('');}};
 const update=(i:number,p:Partial<DiagramClass>)=>{
  setGenerated('');setBuilderError('');setMade(items=>items.map((c,index)=>{
   if(index===i)return {...c,...p};
   return p.name===undefined?c:{...c,bases:c.bases.map(b=>b.name===items[i].name?{...b,name:p.name!}:b)};
  }));
 };
 const member=(i:number,j:number,p:Partial<DiagramMember>)=>update(i,{members:made[i].members.map((m,k)=>k===j?{...m,...p}:m)});
 const remove=(i:number)=>{setGenerated('');setBuilderError('');setMade(items=>items.filter((_,j)=>i!==j).map(c=>({...c,bases:c.bases.filter(b=>b.name!==items[i].name)})));};
 const addClass=()=>{let name:string;do{name=`Class${counter.current++}`;}while(made.some(c=>c.name===name));setGenerated('');setBuilderError('');setMade(items=>[...items,{name,kind:'class',members:[],bases:[]}]);};
 return <div className="diagram-page">
  <div className="page-heading"><div><div className="eyebrow">C++ WORKBENCH</div><h1>Class diagrams</h1><p>See how your C++ types, members, and relationships fit together.</p></div></div>
  <div className="panel diagram-source-panel">
   <div className="segmented diagram-tabs" role="tablist" aria-label="Diagram mode"><button type="button" role="tab" aria-selected={tab==='source'} disabled={!!progress||importing} onClick={()=>setTab('source')}>Code to diagram</button><button type="button" role="tab" aria-selected={tab==='project'} disabled={!!progress||importing} onClick={()=>setTab('project')}>Project files</button><button type="button" role="tab" aria-selected={tab==='build'} disabled={!!progress||importing} onClick={()=>setTab('build')}>Diagram to code</button></div>
   {tab!=='build'?<>
    <div className="diagram-input-header"><label htmlFor={tab==='source'?'diagram-code':undefined}>{tab==='source'?'C++ source':'C++ project'} <span>Parsed offline · never run</span></label><label className="diagram-standard">C++ standard<select value={standard} disabled={!!progress} onChange={e=>{setStandard(e.target.value as DiagramStandard);setDirty(true);}}><option value="c++17">C++17</option><option value="c++20">C++20</option><option value="c++23">C++23</option></select></label></div>
    {tab==='source'?<>
     <textarea id="diagram-code" className="lab-editor diagram-editor" value={input} disabled={!!progress} spellCheck={false} onChange={e=>editSource(e.target.value)}/>
     <div className="diagram-buttons"><button type="button" className="secondary" disabled={!!progress} onClick={()=>editSource(example)}>Use example</button><button type="button" className="secondary" disabled={!!progress||!draft.trim()||draft===input} onClick={()=>editSource(draft)}>Use editor draft</button></div>
     <p className="diagram-source-note">Paste a draft here, or open Project files to analyze headers and source files together.</p>
    </>:<div className="diagram-project">
     <p>Choose the project's source folder, including its local headers. Files stay on this device and are only held for this session.</p>
     <input ref={folderPicker} type="file" className="diagram-picker" tabIndex={-1} multiple aria-label="Select project folder" onChange={e=>{void load(e.currentTarget.files,true);e.currentTarget.value='';}}/>
     <input ref={filePicker} type="file" className="diagram-picker" tabIndex={-1} multiple aria-label="Select C++ files" onChange={e=>{void load(e.currentTarget.files,false);e.currentTarget.value='';}}/>
     <div className="diagram-buttons"><button type="button" className="secondary" disabled={!!progress||importing} onClick={()=>folderPicker.current?.click()}><FolderOpen size={16}/> Choose folder</button><button type="button" className="secondary" disabled={!!progress||importing} onClick={()=>filePicker.current?.click()}><Plus size={16}/> Add files</button><button type="button" className="secondary" disabled={!!progress||importing} onClick={()=>{if(files.length&&!window.confirm('Replace the current file selection with the example project?'))return;setFiles(projectExample);setFileError('');setDirty(true);}}>Use example project</button></div>
     {importing&&<p role="status">Reading the selected files…</p>}
     {fileError&&<p className="diagram-state diagram-error" role="alert">{fileError}</p>}
     {files.length>0&&<details className="diagram-project-list"><summary>{files.length} C++ {files.length===1?'file':'files'} selected</summary><ul>{files.map(f=><li key={f.path}><code>{f.path}</code><button type="button" className="diagram-tool" disabled={!!progress||importing} aria-label={`Remove ${f.path}`} onClick={()=>{setFiles(items=>items.filter(p=>p.path!==f.path));setDirty(true);setFileError('');}}><Trash2 size={14}/></button></li>)}</ul></details>}
     <p className="diagram-source-note">For nested includes, prefer Choose folder. Compiles for analysis only; no CMake, external libraries, or custom build flags are run.</p>
    </div>}
    <div className="diagram-buttons"><button type="button" className="primary" disabled={!!progress||importing||(tab==='source'?!input.trim():!files.length)} onClick={()=>parse(tab)}><GitBranch size={17}/> {progress?'Reading types…':tab==='source'?'Generate diagram':'Analyze project'}</button>{progress&&<button type="button" className="secondary" onClick={()=>{stop();setProgress('');}}>Cancel</button>}{classes.length>0&&resultMode===tab&&<button type="button" className="secondary" onClick={()=>document.getElementById('diagram-board')?.scrollIntoView({block:'start'})}>View type map</button>}</div>
    {progress&&<p className="diagram-state" role="status">{progress}</p>}
    {resultMode===tab&&sourceError&&<p className="diagram-state diagram-error" role="alert">{sourceError}</p>}
    {resultMode===tab&&dirty&&classes.length>0&&<p className="diagram-state" role="status">{tab==='source'?'Source changed. Generate again to update the diagram.':'Project selection changed. Analyze again to update the diagram.'}</p>}
    {resultMode===tab&&warning&&<p className="diagram-state" role="status">{warning}</p>}
   </>:<>
    <p>Sketch C++ classes or structs and generate a skeleton. Add method bodies and any required includes in the editor.</p>
    {made.map((c,i)=><section className="diagram-builder" key={i} aria-label={`Type ${i+1}`}>
     <div className="diagram-builder-top"><label>Type name<input value={c.name} onChange={e=>update(i,{name:e.target.value})}/></label><label>Type kind<select value={c.kind} onChange={e=>update(i,{kind:e.target.value as 'class'|'struct'})}><option>class</option><option>struct</option></select></label><button type="button" className="diagram-tool" aria-label={`Remove type ${i+1}`} onClick={()=>remove(i)}><Trash2 size={15}/></button></div>
     <div className="diagram-builder-bases"><span>Base classes</span>{made.filter((a,j)=>i!==j&&a.name.trim()&&a.name!==c.name).map((b,j)=>{const base=c.bases.find(x=>x.name===b.name);return <div className="diagram-base-picker" key={j}><label><input type="checkbox" checked={!!base} onChange={e=>update(i,{bases:e.target.checked?[...c.bases,{name:b.name,access:'public'}]:c.bases.filter(x=>x.name!==b.name)})}/>{b.name}</label>{base&&<select aria-label={`Inheritance access for ${b.name}`} value={base.access} onChange={e=>update(i,{bases:c.bases.map(x=>x.name===b.name?{...x,access:e.target.value as Access}:x)})}>{accesses.map(a=><option key={a}>{a}</option>)}</select>}</div>;})}{made.length<2&&<p>Add another type to set inheritance.</p>}</div>
     {c.members.map((m,j)=><div className="diagram-member" key={j}>
      <label>Member name<input value={m.name} onChange={e=>member(i,j,{name:e.target.value})}/></label><label>Type<input value={m.type} onChange={e=>member(i,j,{type:e.target.value})}/></label>
      <label>Visibility<select value={m.access} onChange={e=>member(i,j,{access:e.target.value as Access})}>{accesses.map(a=><option key={a}>{a}</option>)}</select></label><label>Kind<select value={m.kind} onChange={e=>member(i,j,{kind:e.target.value as DiagramMember['kind']})}><option>field</option><option>method</option></select></label>
      <button type="button" className="diagram-tool" aria-label={`Remove member ${j+1}`} onClick={()=>update(i,{members:c.members.filter((_,k)=>k!==j)})}><Trash2 size={16}/></button>
     </div>)}
     <button type="button" className="secondary" onClick={()=>update(i,{members:[...c.members,{name:'value',type:'int',access:c.kind==='struct'?'public':'private',kind:'field',params:[]}]})}><Plus size={15}/> Add member</button>
    </section>)}
    <div className="diagram-buttons"><button type="button" className="secondary" onClick={addClass}><Plus size={15}/> Add class</button><button type="button" className="primary" onClick={()=>{try{setGenerated(generateDiagramCode(made));setBuilderError('');}catch(e){setBuilderError(e instanceof Error?e.message:String(e));setGenerated('');}}}>Generate code</button></div>
    {builderError&&<p className="diagram-state diagram-error" role="alert">{builderError}</p>}
    {generated&&<><pre>{generated}</pre><button type="button" className="secondary" onClick={()=>{if(draft.trim()&&!window.confirm('Replace the current editor draft with this generated skeleton?'))return;save(generated);navigate('/editor');}}><CodeXml size={16}/> Open in editor</button></>}
   </>}
  </div>
  {tab!=='build'&&tab===resultMode&&classes.length>0&&<DiagramCanvas key={result} classes={classes} project={tab==='project'}/>}
  {tab==='build'&&made.length>0&&<DiagramCanvas classes={made} id="diagram-builder-board"/>}
 </div>;
}
