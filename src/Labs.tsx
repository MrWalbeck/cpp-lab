import {MAX_CODE} from './programs';
import {allowsTextChange} from './textLimits';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Link,useLocation,useParams,useSearchParams} from 'react-router-dom';
import {Check,ChevronRight,CircleDot,FolderOpen,List,Play,SlidersHorizontal,Square} from 'lucide-react';
import {normalizeLabOutput} from './labs/judge';
import {createRunner,type RunResult} from './compiler/runner';
import {labTopics} from './courseTypes';
import {courseCatalog,extraCatalog,labNumber,labStatus,tagsFor,topicOf,type LabStatus} from './labs/catalog';
import modelSolutions from './labSolutions.json';
import {labs,type Lab} from './labBank';
import type {State} from './storage';

type Props={data:State;update:(p:Partial<State>)=>void};
const challengePath='/labs?track=challenge';
const levels=['Easy','Medium','Hard'] as const;
const states=['Solved','Attempted','Unattempted'] as const;
function Badge({level}:{level:Lab['level']}){return <span className="lab-row-level" data-level={level}>{level}</span>;}
function Status({status}:{status:LabStatus}){return status==='Unattempted'?null:<span className={status==='Solved'?'lab-status lab-status-solved':'lab-status'}>{status==='Solved'?<Check size={13} aria-hidden="true"/>:<CircleDot size={12} aria-hidden="true"/>}{status}</span>;}
export default function Labs({data,update}:Props){
 const {id}=useParams();const [search]=useSearchParams();const {state}=useLocation();const lab=labs.find(x=>x.id===id);
 const latest=useRef({data,update});latest.current={data,update};
 const solved=useMemo(()=>new Set(data.stats.solved),[data.stats.solved]);
 const attempts=useMemo(()=>new Set(data.stats.labAttempts),[data.stats.labAttempts]);
 if(!lab)return <LabList key={search.get('track')??'course'} challenge={search.get('track')==='challenge'} solved={solved} attempts={attempts}/>;
 function track(solvedNow:boolean){
  const {data,update}=latest.current,current=data.stats,id=lab!.id;
  const labAttempts=current.labAttempts.includes(id)?current.labAttempts:[...current.labAttempts,id];
  const solved=solvedNow&&!current.solved.includes(id)?[...current.solved,id]:current.solved;
  if(labAttempts!==current.labAttempts||solved!==current.solved)update({stats:{...current,labAttempts,solved}});
 }
 const from=typeof state?.from==='string'&&(state.from==='/labs'||state.from.startsWith('/labs?'))?state.from:lab.track==='challenge'?challengePath:'/labs';
 return <LabPage key={lab.id} lab={lab} status={labStatus(lab.id,solved,attempts)} from={from} draft={data.labDrafts[lab.id]} onSave={code=>{const now=latest.current;now.update({labDrafts:{...now.data.labDrafts,[lab.id]:code}});}} onAttempt={()=>track(false)} onSolved={()=>track(true)}/>;
}
function LabList({challenge,solved,attempts}:{challenge:boolean;solved:ReadonlySet<string>;attempts:ReadonlySet<string>}){
 const [search,setSearch]=useSearchParams();const {pathname,search:listSearch}=useLocation();
 const catalog=challenge?extraCatalog:courseCatalog;
 const filter=search.get('difficulty')??'All';const query=search.get('q')??'';
 const topic=search.get('topic')??'All';const status=search.get('status')??'All';const folders=search.get('view')==='folders';
 const q=query.trim().toLowerCase(),filters=[filter,topic,status].filter(v=>v!=='All').length;
 function change(key:string,val:string){const next=new URLSearchParams(search);if(val==='All'||!val)next.delete(key);else next.set(key,val);setSearch(next,{replace:true});}
 const visible=catalog.filter(lab=>(filter==='All'||lab.level===filter)&&(topic==='All'||topicOf(lab)===topic||tagsFor(lab).includes(topic))&&(status==='All'||labStatus(lab.id,solved,attempts)===status)&&(!q||[lab.title,labNumber(lab.id),topicOf(lab),...tagsFor(lab)].some(t=>t.toLowerCase().includes(q))));
 const groups=challenge?levels:labTopics;
 const tags=[...new Set(catalog.flatMap(tagsFor))].sort();
 const group=(lab:Lab)=>challenge?lab.level:topicOf(lab);
 const link=(lab:Lab)=><Link className="lab-catalog-row" key={lab.id} to={'/labs/'+lab.id} state={{from:pathname+listSearch}}>
  <span className="lab-row-number">{labNumber(lab.id)}</span><div className="lab-row-title"><strong>{lab.title}</strong><span className="lab-row-tags">{tagsFor(lab).map(tag=><span key={tag}>{tag}</span>)}<Status status={labStatus(lab.id,solved,attempts)}/></span></div><Badge level={lab.level}/><ChevronRight className="lab-row-chevron" size={15} aria-hidden="true"/>
 </Link>;
 const title=challenge?'Extra coding practice':'Course labs';
 return <><div className="page-heading"><div><h1>{title}</h1><p>{challenge?'Optional algorithm problems with sample and hidden tests.':'Your course questions with examples, sample runs and hidden checks.'}</p></div></div>
  {challenge&&<Link to="/labs" className="backlink">Back to course labs</Link>}
  <section className="lab-catalog-controls" aria-label="Find a problem">
   <div className="lab-query"><label htmlFor="lab-query" className="sr-only">Search problems</label><input id="lab-query" type="search" value={query} onChange={e=>change('q',e.target.value)} placeholder="Search by title, number or tag"/></div>
   <details className="lab-filter-panel"><summary><SlidersHorizontal size={15} aria-hidden="true"/> Filters{filters>0?' ('+filters+')':''}</summary><div className="lab-filters">
    <div><label htmlFor="lab-level-filter">Difficulty</label><select id="lab-level-filter" value={filter} onChange={e=>change('difficulty',e.target.value)}><option>All</option>{levels.map(level=><option key={level}>{level}</option>)}</select></div>
    <div><label htmlFor="lab-topic-filter">Topic tag</label><select id="lab-topic-filter" value={topic} onChange={e=>change('topic',e.target.value)}><option value="All">All tags</option>{tags.map(tag=><option key={tag}>{tag}</option>)}</select></div>
    <div><label htmlFor="lab-status-filter">Status</label><select id="lab-status-filter" value={status} onChange={e=>change('status',e.target.value)}><option>All</option>{states.map(v=><option key={v}>{v}</option>)}</select></div>
   </div></details>
   <div className="lab-catalog-bar"><p className="lab-count">{visible.length} {visible.length===1?'problem':'problems'}</p><div className="lab-view-switch" role="group" aria-label="Problem view"><button type="button" aria-pressed={!folders} onClick={()=>change('view','')}><List size={15}/> List</button><button type="button" aria-pressed={folders} onClick={()=>change('view','folders')}><FolderOpen size={15}/> {challenge?'Levels':'Folders'}</button></div></div>
  </section>
  {visible.length>0&&(folders?<div className="lab-list">{groups.map(name=>{const items=visible.filter(lab=>group(lab)===name);return items.length>0&&<details className="panel lab-folder lab-topic-catalog" key={`${q?'search':'group'}-${filter}-${name}`} open={!!q||filters>0?true:undefined}><summary><span>{name}</span><small>{items.length}</small></summary><div>{items.map(link)}</div></details>;})}</div>:<div className="panel lab-catalog-list" aria-label="Problems">{visible.map(link)}</div>)}
  {!visible.length&&<p>No problems match those filters.</p>}</>;
}

type ResultRow={ok:boolean;actual:string;expected:string;hidden:boolean};
type Mode='samples'|'submit';
function LabPage({lab,draft,status,from,onSave,onAttempt,onSolved}:{lab:Lab;draft?:string;status:LabStatus;from:string;onSave:(code:string)=>void;onAttempt:()=>void;onSolved:()=>void}){
 const [editRejected,setEditRejected]=useState(false);
 const [code,setCode]=useState(()=>draft??lab.starter),[hint,setHint]=useState(0),[solution,showSolution]=useState(false);
 const [runner]=useState(createRunner),[running,setRunning]=useState(false),[rows,setRows]=useState<ResultRow[]>([]),[error,setError]=useState(''),[mode,setMode]=useState<Mode>();
 const visibleCount=lab.sampleCount??1,examples=lab.cases.slice(0,visibleCount),count=mode==='samples'?visibleCount:lab.cases.length;
 useEffect(()=>()=>runner.dispose(),[runner]);
 const check=(mode:Mode)=>{
  if(running||!code.trim())return;if(mode==='submit')onAttempt();setMode(mode);setRunning(true);setRows([]);setError('');
  const tests=mode==='samples'?examples:lab.cases;let index=0,passed=0;
  const step=()=>{const test=tests[index];const callback=(result:RunResult)=>{
   if(result.status==='compiling'||result.status==='running'||result.status==='waiting-input')return;
   if(result.status==='stopped'){setRunning(false);return;}
   if(result.status!=='finished'&&result.status!=='runtime-error'){setError(index>=visibleCount?(result.status==='timed-out'?'A hidden check timed out.':'A hidden check could not finish.'):(result.diagnostics||result.output||'Could not finish this run.'));setRunning(false);return;}
   const row={ok:result.exitCode===0&&normalizeLabOutput(result.output)===normalizeLabOutput(test.output),actual:normalizeLabOutput(result.output),expected:test.output,hidden:index>=visibleCount};
   setRows(r=>[...r,row]);if(row.ok)passed++;index++;
   if(index<tests.length)window.queueMicrotask(step);else{setRunning(false);if(mode==='submit'&&passed===tests.length)onSolved();}
  };runner.run(code,test.input,'c++17',callback);};step();
 };
 return <><Link to={from} className="backlink">{lab.track==='challenge'?'Back to extra practice':'Back to labs'}</Link><div className="page-heading lab-problem-heading"><div><h1>{labNumber(lab.id)}. {lab.title}</h1><div className="lab-problem-tags"><Badge level={lab.level}/>{tagsFor(lab).map(tag=><span className="lab-problem-tag" key={tag}>{tag}</span>)}<Status status={status}/></div></div></div>
 <div className="lab-problem-layout">
 <div className="panel lab-statement"><h2>The problem</h2><p>{lab.statement}</p>{topicOf(lab)==='Static members and design'&&<p>For the worksheet’s diagram, draw the class fields and methods, marking shared fields and methods as static. <Link className="backlink" to="/diagram">Open the class diagram tool</Link></p>}{topicOf(lab)==='Flowcharts and algorithms'&&<p>Draft pseudocode and sketch the decisions before coding. The checker runs the program and compares its output.</p>}
 {lab.inputFormat&&<><h3>Input format</h3><p>{lab.inputFormat}</p></>}{lab.outputFormat&&<><h3>Output format</h3><p>{lab.outputFormat}</p></>}
 {lab.constraints?.length&&<><h3>Constraints</h3><ul>{lab.constraints.map(value=><li key={value}>{value}</li>)}</ul></>}
 {examples.map((example,i)=><div className="lab-example" key={i}><h3>Example {i+1}</h3><div className="lab-sample"><div><div className="eyebrow">Input</div><pre>{example.input||'(no input)'}</pre></div><div><div className="eyebrow">Output</div><pre>{example.output||'(no output)'}</pre></div></div></div>)}
 <div className="help-steps"><div>{hint<2&&<button className="secondary" onClick={()=>setHint(hint+1)}>{hint?'Get an approach':'I need a hint'}</button>}<button className="secondary" onClick={()=>showSolution(!solution)}>{solution?'Hide solution':'Reveal solution'}</button></div>{lab.hints.slice(0,hint).map((h,i)=><p key={h}><strong>{i?'Approach: ':'In simple words: '}</strong>{h}</p>)}{solution&&<div className="revealed"><strong>Solution</strong><pre>{modelSolutions[lab.id as keyof typeof modelSolutions]??lab.solution}</pre></div>}</div></div>
 <div className="panel lab-working"><h2>Your code</h2><textarea className="lab-editor" aria-label="Lab code" spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" value={code} disabled={running} onChange={e=>{const next=e.target.value;if(!allowsTextChange(code.length,next.length,MAX_CODE)){setEditRejected(true);return;}setEditRejected(false);setCode(next);onSave(next);}}/>{(editRejected||code.length>MAX_CODE)&&<p className="text-limit-notice" role="status">{editRejected?'That change would exceed the 200,000-character lab source limit. Your existing code was kept.':'The full lab draft was kept, but it cannot be made longer.'}</p>}
 <div className="lab-run-actions">{running?<button className="secondary" onClick={()=>runner.cancel()}><Square size={16}/> Stop tests</button>:<><button className="secondary" disabled={!code.trim()} onClick={()=>check('samples')}><Play size={16}/> Run samples</button><button className="primary" disabled={!code.trim()} onClick={()=>check('submit')}><Check size={16}/> Submit</button></>}</div>
 {error&&<pre role="status" className="diagnostic">{error}</pre>}{rows.length>0&&<div role="status" className="lab-results"><strong>{rows.filter(r=>r.ok).length} of {count} passed</strong>{rows.map((r,i)=><div key={i} className={r.ok?'green':'accent'}>{r.ok&&<Check size={15}/>} {r.hidden?`Hidden check ${i-visibleCount+1}`:`Sample ${i+1}`}: {r.ok?'Passed':'Failed'}{!r.ok&&!r.hidden&&<small>Expected: {r.expected}. Got: {r.actual||'(no output)'}.</small>}</div>)}</div>}</div></div></>;
}
