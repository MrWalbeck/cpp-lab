import {useEffect,useRef,useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {CodeXml,GitBranch,Plus,Trash2} from 'lucide-react';
import {DiagramCanvas} from './DiagramCanvas';
import {generateDiagramCode,type Access,type DiagramClass,type DiagramMember} from './diagramModel';
import type {DiagramStandard} from './compiler/diagramParser';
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
const makeClass=(n:number):DiagramClass=>({name:`Class${n}`,kind:'class',members:[],bases:[]});
const accesses:Access[]=['public','protected','private'];
export default function Diagram({draft,save}:{draft:string;save:(code:string)=>void}){
 const [tab,setTab]=useState<'source'|'build'>('source'),[input,setInput]=useState(draft),[standard,setStandard]=useState<DiagramStandard>('c++17');
 const [classes,setClasses]=useState<DiagramClass[]>([]),[made,setMade]=useState<DiagramClass[]>([makeClass(1)]);
 const [sourceError,setSourceError]=useState(''),[builderError,setBuilderError]=useState(''),[warning,setWarning]=useState(''),[generated,setGenerated]=useState(''),[progress,setProgress]=useState(''),[result,setResult]=useState(0),[dirty,setDirty]=useState(false);
 const worker=useRef<Worker>(),timeout=useRef<number>(),counter=useRef(2);const navigate=useNavigate();
 const stop=()=>{worker.current?.terminate();worker.current=undefined;window.clearTimeout(timeout.current);};
 useEffect(()=>stop,[]);
 const parse=()=>{
  if(input.length>24000){setSourceError('Use a draft under 24,000 characters.');return;}
  setProgress('Starting local C++ parser…');setSourceError('');setWarning('');setClasses([]);setDirty(false);
  const finish=()=>{window.clearTimeout(timeout.current);setProgress('');};
  const fail=(message:string)=>{stop();finish();setSourceError(message);};
  try{
   const w=worker.current??=new Worker(new URL('./compiler/diagram.worker.ts',import.meta.url),{type:'module'});
   w.onerror=()=>fail('The local class parser could not start.');
   w.onmessage=({data})=>{if(data.progress){setProgress(data.progress);return;}finish();if(data.error)setSourceError(data.error);else{setClasses(data.classes);setWarning(data.warning);setResult(r=>r+1);}};
   timeout.current=window.setTimeout(()=>fail('The class parser ran out of time. Try fewer classes or headers.'),56000);
   w.postMessage({source:input,standard,toolchain:new URL('toolchain/bundle.js',document.baseURI).href});
  }catch{fail('The local class parser could not start.');}
 };
 const editSource=(value:string)=>{setInput(value);setDirty(true);setSourceError('');};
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
   <div className="segmented diagram-tabs" role="tablist" aria-label="Diagram mode"><button type="button" role="tab" aria-selected={tab==='source'} onClick={()=>setTab('source')}>Code to diagram</button><button type="button" role="tab" aria-selected={tab==='build'} onClick={()=>setTab('build')}>Diagram to code</button></div>
   {tab==='source'?<>
    <div className="diagram-input-header"><label htmlFor="diagram-code">C++ source <span>Parsed offline · never run</span></label><label className="diagram-standard">C++ standard<select value={standard} disabled={!!progress} onChange={e=>{setStandard(e.target.value as DiagramStandard);setDirty(true);}}><option value="c++17">C++17</option><option value="c++20">C++20</option><option value="c++23">C++23</option></select></label></div>
    <textarea id="diagram-code" className="lab-editor diagram-editor" value={input} disabled={!!progress} spellCheck={false} onChange={e=>editSource(e.target.value)}/>
    <div className="diagram-buttons"><button type="button" className="primary" disabled={!!progress||!input.trim()} onClick={parse}><GitBranch size={17}/> {progress?'Reading types…':'Generate diagram'}</button><button type="button" className="secondary" disabled={!!progress} onClick={()=>editSource(example)}>Use example</button><button type="button" className="secondary" disabled={!!progress||!draft.trim()||draft===input} onClick={()=>editSource(draft)}>Use editor draft</button>{progress&&<button type="button" className="secondary" onClick={()=>{stop();setProgress('');}}>Cancel</button>}{classes.length>0&&<button type="button" className="secondary" onClick={()=>document.getElementById('diagram-board')?.scrollIntoView({block:'start'})}>View type map</button>}</div>
    <p className="diagram-source-note">Paste one self-contained file or snippet, including the definitions you want to see.</p>
    {progress&&<p className="diagram-state" role="status">{progress}</p>}
    {sourceError&&<p className="diagram-state diagram-error" role="alert">{sourceError}</p>}
    {dirty&&classes.length>0&&<p className="diagram-state" role="status">Source changed. Generate again to update the diagram.</p>}
    {warning&&<p className="diagram-state" role="status">{warning}</p>}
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
    <div className="diagram-buttons"><button type="button" className="secondary" disabled={made.length>=20} onClick={addClass}><Plus size={15}/> Add class</button><button type="button" className="primary" onClick={()=>{try{setGenerated(generateDiagramCode(made));setBuilderError('');}catch(e){setBuilderError(e instanceof Error?e.message:String(e));setGenerated('');}}}>Generate code</button></div>
    {builderError&&<p className="diagram-state diagram-error" role="alert">{builderError}</p>}
    {generated&&<><pre>{generated}</pre><button type="button" className="secondary" onClick={()=>{if(draft.trim()&&!window.confirm('Replace the current editor draft with this generated skeleton?'))return;save(generated);navigate('/editor');}}><CodeXml size={16}/> Open in editor</button></>}
   </>}
  </div>
  {tab==='source'&&classes.length>0&&<DiagramCanvas key={result} classes={classes}/>}
  {tab==='build'&&made.length>0&&<DiagramCanvas classes={made} id="diagram-builder-board"/>}
 </div>;
}
