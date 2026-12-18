import {useState} from 'react';
import {Link, Navigate, useLocation, useNavigate, useParams, useSearchParams} from 'react-router-dom';
import {ArrowLeft, BookOpen, ChevronRight, Play} from 'lucide-react';
import {guidebook, guideGroups, searchGuidebook, type GuideEntry} from './guidebook';
import {createProgram, MAX_PROGRAMS, uniqueFilename} from './programs';
import type {State} from './storage';
import './guidebook.css';

type Props={data:State;update:(patch:Partial<State>)=>void};

export default function GuidebookPage(props:Props){
 const {id}=useParams(),{search}=useLocation();
 const item=guidebook.find(entry=>entry.id===id);
 if(id&&!item)return <Navigate replace to={'/guidebook'+search}/>;
 return item?<GuideDetail key={item.id} item={item} {...props}/>:<GuideIndex/>;
}

function GuideIndex(){
 const [params,setParams]=useSearchParams();
 const query=params.get('q')?.slice(0,120)??'';
 const group=guideGroups.find(x=>x===params.get('topic'))??'';
 const found=searchGuidebook(query,group);
 const updateFilter=(key:string,value:string)=>{const next=new URLSearchParams(params);if(value)next.set(key,value);else next.delete(key);setParams(next,{replace:true});};
 const context=params.size?'?'+params.toString():'';
 return <div className="guidebook">
  <div className="page-heading"><div><div className="eyebrow">C++ syntax cheatsheet</div><h1>Guidebook</h1><p>Look up a pattern, see a short example, then try it in the editor. Works offline.</p></div></div>
  <div className="guide-filters">
   <div><label htmlFor="guide-query">Search syntax</label><input id="guide-query" className="search" type="search" placeholder="Try cin, for loop or semicolon" maxLength={120} value={query} onChange={event=>updateFilter('q',event.target.value)}/></div>
   <div><label htmlFor="guide-topic">Topic</label><select id="guide-topic" className="search" value={group} onChange={event=>updateFilter('topic',event.target.value)}><option value="">All topics</option>{guideGroups.map(item=><option key={item}>{item}</option>)}</select></div>
  </div>
  <p className="guide-count" aria-live="polite">{found.length} {found.length===1?'entry':'entries'}</p>
  {guideGroups.map(label=>{
   const entries=found.filter(item=>item.group===label);
   if(!entries.length)return null;
   return <section key={label} className="guide-group" aria-label={label}><h2>{label}</h2><ul>{entries.map(item=><li key={item.id}><Link className="row-link" to={'/guidebook/'+item.id+context}><span className="tile-icon" aria-hidden="true"><BookOpen size={17}/></span><span><strong>{item.title}</strong><small>{item.summary}</small></span><ChevronRight size={16} className="chevron" aria-hidden="true"/></Link></li>)}</ul></section>;
  })}
  {!found.length&&<div className="catalog-empty"><h2>No matching syntax</h2><p>Try a shorter keyword or clear the filters.</p><button className="secondary" onClick={()=>setParams({},{replace:true})}>Clear filters</button></div>}
  <div className="guide-more"><Link className="secondary" to="/reference">Open standard library reference</Link></div>
 </div>;
}

function GuideDetail({item,data,update}:Props&{item:GuideEntry}){
 const {search}=useLocation(),navigate=useNavigate();
 const [message,setMessage]=useState('');
 const open=()=>{
  const stem='guide-'+item.id,name=stem+'.cpp';
  const reusable=data.programs.find(program=>program.folder==='Guidebook'&&(program.name===name||new RegExp(`^${stem} [0-9]+\\.cpp$`).test(program.name))&&program.code===item.source&&program.input===(item.input??''));
  if(reusable){update({activeProgramId:reusable.id});navigate('/editor');return;}
  if(data.programs.length>=MAX_PROGRAMS){setMessage('Your program library is full. Make room in My programs to open an example.');return;}
  const copy=createProgram(uniqueFilename(data.programs,name),item.source,'Guidebook',item.input);
  update({programs:[...data.programs,copy],activeProgramId:copy.id});
  navigate('/editor');
 };
 return <div className="guidebook guide-detail">
  <Link className="backlink" to={'/guidebook'+search}><ArrowLeft size={16}/> Back to guidebook</Link>
  <div className="page-heading"><div><div className="eyebrow">{item.group}</div><h1>{item.title}</h1><p>{item.summary}</p></div></div>
  <div className="panel"><h2>Syntax</h2><pre tabIndex={0} aria-label="Syntax pattern"><code>{item.syntax}</code></pre><p>{item.tip}</p></div>
  <div className="panel guide-example"><h2>{item.group==='Common errors'?'Working example':'Example'}</h2><pre tabIndex={0} aria-label="Example source code"><code>{item.source.trimEnd()}</code></pre>
   <div className="guide-io">{item.input!==undefined&&<div><h3>Sample input</h3><pre><code>{item.input}</code></pre></div>}<div><h3>Expected output</h3><pre><code>{item.output}</code></pre></div></div>
   <div className="guide-action"><button className="primary" onClick={open}><Play size={16} aria-hidden="true"/> Try in editor</button><p>Opens a separate copy. Press Run in the editor.</p></div>
   {message&&<p role="status">{message} <Link to="/programs">My programs</Link></p>}
  </div>
 </div>;
}
