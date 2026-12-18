import {useEffect,useId,useMemo,useRef,useState,type PointerEvent} from 'react';
import {ChevronDown,ChevronRight,GitBranch,Link2,Maximize,Minus,Plus} from 'lucide-react';
import {diagramGroups,diagramLayout,diagramPath,diagramRelationships,VISIBLE} from './diagramGraph';
import {visibility,type DiagramClass,type DiagramMember} from './diagramModel';

const MIN=.025, MAX=1.65;
const scaled=(n:number)=>Math.round(Math.min(MAX,Math.max(MIN,n))*100)/100;
function signature(m:DiagramMember){
 return `${m.name}${m.kind==='method'?`(${m.params.map(p=>`${p.name}: ${p.type}`).join(', ')})${m.constant?' const':''}`:''}${m.type?`: ${m.type}`:''}${m.pure?' = 0':m.virtual?' · virtual':''}`;
}
export function DiagramCanvas({classes,id='diagram-board',project=false}:{classes:DiagramClass[];id?:string;project?:boolean}){
 const uid=useId().replace(/[^a-zA-Z0-9]/g,'');
 const [scale,setScale]=useState(()=>window.innerWidth<=500?.86:1),[mode,setMode]=useState<Record<string,number>>({}),[filter,setFilter]=useState<'all'|'base'|'field'>('all'),[selected,setSelected]=useState(''),[showLinks,setShowLinks]=useState(false),[file,setFile]=useState('');
 const view=useRef<HTMLDivElement>(null),drag=useRef<{startX:number;startY:number;left:number;top:number;pid:number}>();
 // Invalid names in the code builder must not produce duplicate SVG targets or keys.
 const unique=useMemo(()=>[...new Map(classes.filter(c=>c.name.trim()).map(c=>[c.name,c])).values()],[classes]);
 const paths=useMemo(()=>[...new Set(unique.flatMap(c=>c.file?[c.file]:[]))].sort(),[unique]);
 const types=useMemo(()=>file?unique.filter(c=>c.file===file):unique,[unique,file]);
 const allEdges=useMemo(()=>diagramRelationships(unique),[unique]);
 const edges=useMemo(()=>{const names=new Set(types.map(c=>c.name));return allEdges.filter(e=>names.has(e.from)&&names.has(e.to));},[allEdges,types]);
 const densities=useMemo(()=>unique.length>28?{...Object.fromEntries(types.map(c=>[c.name,0])),...mode}:mode,[types,unique.length,mode]);
 const layout=useMemo(()=>diagramLayout(types,edges,densities),[types,edges,densities]);
 const shown=edges.filter(e=>filter==='all'||e.kind===filter);
 const setNode=(name:string,value:number)=>setMode(m=>({...m,[name]:value}));
 const selectedClass=types.find(c=>c.name===selected);
 const useScale=(next:number)=>{const el=view.current;if(!el)return;const s=scaled(next);const midX=(el.scrollLeft+el.clientWidth/2)/scale,midY=(el.scrollTop+el.clientHeight/2)/scale;setScale(s);requestAnimationFrame(()=>el.scrollTo({left:midX*s-el.clientWidth/2,top:midY*s-el.clientHeight/2}));};
 const fit=()=>{const el=view.current;if(!el)return;const target=Math.min(1,el.clientWidth/layout.width,el.clientHeight/layout.height);setScale(scaled(Math.floor(target*100)/100));requestAnimationFrame(()=>el.scrollTo(0,0));};
 useEffect(()=>{if(window.innerWidth>680&&types.length)fit();},[types.length]);
 const jump=(name:string)=>{setSelected(name);const b=layout.boxes.get(name);const el=view.current;if(!b||!el)return;const zoom=Math.max(scale,.83);setScale(zoom);requestAnimationFrame(()=>el.scrollTo({left:(b.x+b.w/2)*zoom-el.clientWidth/2,top:b.y*zoom-22}));};
 function begin(e:PointerEvent<HTMLDivElement>){if(e.pointerType!=='mouse'||e.button!==0||(e.target as HTMLElement).closest('.diagram-node'))return;const el=e.currentTarget;drag.current={startX:e.clientX,startY:e.clientY,left:el.scrollLeft,top:el.scrollTop,pid:e.pointerId};el.setPointerCapture(e.pointerId);}
 function move(e:PointerEvent<HTMLDivElement>){const d=drag.current;if(!d||d.pid!==e.pointerId)return;e.currentTarget.scrollTo(d.left+d.startX-e.clientX,d.top+d.startY-e.clientY);}
 if(!types.length)return null;
 return <section className="diagram-board" id={id} aria-label="Class relationship diagram">
  <header className="diagram-board-header">
   <div className="diagram-board-title"><div className="eyebrow"><GitBranch size={13}/> UML CLASS VIEW</div><h2>Type map</h2><p>{types.length}{file?` of ${unique.length}`:''} {types.length===1&&!file?'type':'types'} <span aria-hidden="true">·</span> {edges.length} {edges.length===1?'relationship':'relationships'}</p></div>
   <div className="diagram-zoom" aria-label="Diagram zoom">
    <button type="button" className="diagram-tool" onClick={()=>useScale(scale-.15)} aria-label="Zoom out" disabled={scale<=MIN}><Minus size={17}/></button>
    <output aria-label="Current zoom">{Math.round(scale*100)}%</output>
    <button type="button" className="diagram-tool" onClick={()=>useScale(scale+.15)} aria-label="Zoom in" disabled={scale>=MAX}><Plus size={17}/></button>
    <button type="button" className="diagram-tool diagram-fit" onClick={fit} aria-label="Fit all types"><Maximize size={15}/> Fit</button>
   </div>
  </header>
  <div className="diagram-board-bar">
   <label>Find a type<select aria-label="Find a type" value={selectedClass?.name??''} onChange={e=>jump(e.target.value)}><option value="">Choose type…</option>{types.map(c=><option key={c.name}>{c.name}</option>)}</select></label>
   <label>Show links<select aria-label="Show links" value={filter} onChange={e=>setFilter(e.target.value as typeof filter)}><option value="all">All relationships</option><option value="base">Inheritance only</option><option value="field">Member types only</option></select></label>
   {project&&paths.length>1&&<label className="diagram-files">Show types from<select aria-label="Show types from" value={file} onChange={e=>{setSelected('');setFile(e.target.value);}}><option value="">All files</option>{paths.map(p=><option key={p}>{p}</option>)}</select></label>}
   <div className="diagram-density"><button type="button" className="diagram-tool" onClick={()=>setMode(Object.fromEntries(types.map(c=>[c.name,0])))}>Collapse all</button><button type="button" className="diagram-tool" onClick={()=>setMode(Object.fromEntries(types.map(c=>[c.name,1])))}>Show members</button></div>
  </div>
  <div ref={view} className="diagram-viewport" role="region" aria-label="Scrollable class canvas" tabIndex={0} onPointerDown={begin} onPointerMove={move} onPointerUp={()=>{drag.current=undefined;}} onPointerCancel={()=>{drag.current=undefined;}} onLostPointerCapture={()=>{drag.current=undefined;}}>
   <div className="diagram-stage-size" style={{width:layout.width*scale,height:layout.height*scale}}>
    <div className="diagram-stage" style={{width:layout.width,height:layout.height,transform:`scale(${scale})`}}>
     <svg className="diagram-lines" aria-hidden="true" width={layout.width} height={layout.height}>
      <defs><marker id={uid+'inherit'} markerWidth="11" markerHeight="9" refX="9.8" refY="4.5" orient="auto" markerUnits="userSpaceOnUse"><path className="diagram-arrow-base" d="M1 1 L9.6 4.5 L1 8 Z"/></marker><marker id={uid+'member'} markerWidth="8" markerHeight="8" refX="6.8" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path className="diagram-arrow-field" d="M1 1 L6.7 4 L1 7"/></marker></defs>
      {edges.map((e,i)=>(filter==='all'||e.kind===filter)&&<path key={`${e.kind}:${e.from}:${e.to}:${i}`} data-relationship={e.kind} className={`diagram-edge ${e.kind} ${selected&&e.from!==selected&&e.to!==selected?'dim':''}`} d={diagramPath(e,i,layout)} markerEnd={`url(#${uid+(e.kind==='base'?'inherit':'member')})`}><title>{e.from} → {e.to}: {e.label}</title></path>)}
     </svg>
     {types.map(c=>{const b=layout.boxes.get(c.name)!;const density=densities[c.name]??1;const expanded=density!==0;
      return <article key={c.name} aria-label={c.name} className={'diagram-node uml-box'+(selected===c.name?' selected':'')} style={{left:b.x,top:b.y,width:b.w,height:b.h}}>
       <button type="button" className="diagram-node-title" aria-expanded={expanded} title={c.file&&c.line?`${c.name} · ${c.file}:${c.line}`:c.name} onClick={()=>{setNode(c.name,expanded?0:1);setSelected(c.name);}}>
        <span><small>{c.abstract?'abstract ':''}{c.kind}{c.line===undefined?'':project&&c.file?` · ${c.file.split('/').at(-1)}:${c.line}`:` · line ${c.line}`}</small><strong>{c.name}</strong></span>{expanded?<ChevronDown size={19}/>:<ChevronRight size={19}/>}</button>
       {expanded&&c.bases.length>0&&<div className="diagram-bases" title={c.bases.map(b=>`${b.access} ${b.name}`).join(', ')}><GitBranch size={13}/> {c.bases.map(b=>`${b.access} ${b.name}`).join(', ')}</div>}
       {expanded&&diagramGroups(c).map(g=><div className="diagram-members" key={g.title}><h3>{g.title} <small>{g.items.length}</small></h3><ul>{(density===2?g.items:g.items.slice(0,VISIBLE)).map((m,i)=><li key={i} title={`${m.access} ${m.static?'static ':''}${signature(m)}`}><span title={m.access} className={'diagram-vis '+m.access}>{c.kind==='enum'?'•':visibility[m.access]}</span><code className={m.static?'static-member':''}>{signature(m)}</code></li>)}</ul>{density===1&&g.items.length>VISIBLE&&<button type="button" className="diagram-more" onClick={()=>setNode(c.name,2)}>Show {g.items.length-VISIBLE} more</button>}</div>)}
      </article>;
     })}
    </div>
   </div>
  </div>
  <footer className="diagram-board-footer"><div className="diagram-legend"><span><b className="legend-base">▷</b> Inheritance</span><span><b className="legend-field">⇢</b> Member type</span><span><code>+</code> public <code>−</code> private <code>#</code> protected</span></div><p>Drag the canvas, or swipe to pan. Use Find a type to jump to a card.</p>
   {edges.length>0&&<><button type="button" aria-expanded={showLinks} className="diagram-tool" onClick={()=>setShowLinks(x=>!x)}><Link2 size={15}/> {showLinks?'Hide relationship list':'Show relationship list'}</button>{showLinks&&<ul className="diagram-relationships">{shown.map((e,i)=><li key={i}><button type="button" onClick={()=>jump(e.from)}>{e.from}</button><span>{e.kind==='base'?'inherits':'has member of type'}</span><button type="button" onClick={()=>jump(e.to)}>{e.to}</button><code>{e.label}</code></li>)}</ul>}</>}
  </footer>
 </section>;
}
