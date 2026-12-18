import type { DiagramClass } from './diagramModel';
export type Relationship = {from:string;to:string;kind:'base'|'field';label:string};
export const CARD_WIDTH=278, ROW=23, VISIBLE=5;
const atom=/\b[A-Za-z_]\w*(?:::[A-Za-z_]\w*)*/g;
const stripArgs=(s:string)=>{let depth=0,out='';for(const c of s){if(c==='<')depth++;else if(c==='>')depth=Math.max(0,depth-1);else if(!depth)out+=c;}return out;};
export function diagramRelationships(classes:DiagramClass[]):Relationship[]{
 const lookup=new Map<string,Set<string>>();
 for(const c of classes) for(const alias of new Set([c.name,c.name.split('::').at(-1)!,...(c.aliases??[])])){
  if(!lookup.has(alias))lookup.set(alias,new Set());lookup.get(alias)!.add(c.name);
 }
 function resolve(type:string,owner:string){
  const normalized=type.replace(/^::/,'');const exact=lookup.get(normalized);
  if(normalized.includes('::'))return exact?.size===1?[...exact][0]:undefined;
  const scope=owner.split('::');while(scope.length){const scoped=lookup.get([...scope,normalized].join('::'));if(scoped?.size===1)return [...scoped][0];scope.pop();}
  return exact?.size===1&&!([...exact][0].includes('::'))?[...exact][0]:undefined;
 }
 const result:Relationship[]=[];
 for(const c of classes){
  for(const b of c.bases){const base=stripArgs(b.relationshipType??b.name).match(atom)?.[0];const to=base&&resolve(base,c.name);if(to&&to!==c.name)result.push({from:c.name,to,kind:'base',label:`${b.virtual?'virtual ':''}${b.access} ${b.name}`});}
  const members=new Map<string,string[]>();
  for(const m of c.members){if(m.kind!=='field')continue;for(const name of new Set((m.relationshipType??m.type).match(atom)??[])){const to=resolve(name,c.name);if(!to||to===c.name)continue;const labels=members.get(to)??[];if(!labels.includes(m.name))labels.push(m.name);members.set(to,labels);}}
  for(const [to,labels] of members)result.push({from:c.name,to,kind:'field',label:labels.join(', ')});
 }
 return result;
}
export function diagramGroups(c:DiagramClass){
 if(c.kind==='enum')return [{title:'Values',items:c.members}];
 return [{title:'Fields',items:c.members.filter(m=>m.kind==='field')},{title:'Methods',items:c.members.filter(m=>m.kind==='method')}];
}
export function diagramCardHeight(c:DiagramClass,mode:number){
 return 73+(mode===0?0:(c.bases.length?26:0)+diagramGroups(c).reduce((a,g)=>a+25+ROW*(mode===2?g.items.length:Math.min(g.items.length,VISIBLE))+(mode===1&&g.items.length>VISIBLE?26:0),0));
}
export type Box={x:number;y:number;w:number;h:number;row:number};
export function diagramLayout(classes:DiagramClass[],edges:Relationship[],modes:Record<string,number>){
 const bases=new Map<string,string[]>();for(const e of edges)if(e.kind==='base')bases.set(e.from,[...(bases.get(e.from)??[]),e.to]);
 const rank=new Map<string,number>();
 const depth=(n:string,path=new Set<string>()):number=>{if(path.has(n))return 0;const cached=rank.get(n);if(cached!==undefined)return cached;const next=new Set(path).add(n);const result=Math.max(0,...(bases.get(n)??[]).map(b=>depth(b,next)+1));rank.set(n,result);return result;};
 const levels=new Map<number,DiagramClass[]>();for(const c of classes){const r=depth(c.name);levels.set(r,[...(levels.get(r)??[]),c]);}
 const cols=Math.min(4,Math.max(3,Math.ceil(Math.sqrt(classes.length))));
 const rows=[...levels.entries()].sort((a,b)=>a[0]-b[0]).flatMap(([,cs])=>Array.from({length:Math.ceil(cs.length/cols)},(_,i)=>cs.slice(i*cols,(i+1)*cols)));
 const gap=66,inset=60;const gridWidth=Math.max(1,...rows.map(r=>r.length))*(CARD_WIDTH+gap)-gap,width=gridWidth+2*inset;
 const boxes=new Map<string,Box>();const floors:number[]=[];let y=40;
 rows.forEach((r,i)=>{const rw=r.length*(CARD_WIDTH+gap)-gap;const start=(width-rw)/2;let h=0;r.forEach((c,j)=>{const height=diagramCardHeight(c,modes[c.name]??1);boxes.set(c.name,{x:start+j*(CARD_WIDTH+gap),y,w:CARD_WIDTH,h:height,row:i});h=Math.max(h,height);});floors.push(y+h);y+=h+94;});
 return {boxes,width,height:y-48,floors};
}
export function diagramPath(edge:Relationship,index:number,layout:ReturnType<typeof diagramLayout>,peers:Relationship[]){
 const a=layout.boxes.get(edge.from)!,b=layout.boxes.get(edge.to)!;
 const lane=16+(index%5)*7;
 if(edge.kind==='base'){
  const sameStart=peers.filter(o=>o.kind===edge.kind&&o.from===edge.from),sameEnd=peers.filter(o=>o.kind===edge.kind&&o.to===edge.to);
  const ax=a.x+a.w*(sameStart.indexOf(edge)+1)/(sameStart.length+1),bx=b.x+b.w*(sameEnd.indexOf(edge)+1)/(sameEnd.length+1);
  const ay=a.y,by=b.y+b.h+2;
  if(a.row-b.row===1){const mid=layout.floors[b.row]+35+(index%4)*8;return `M${ax},${ay} V${mid} H${bx} V${by}`;}
  const side=ax+bx>layout.width?layout.width-lane:lane;
  return `M${ax},${ay} V${ay-16} H${side} V${layout.floors[b.row]+24} H${bx} V${by}`;
 }
 const left=a.x<=b.x,ax=left?a.x+a.w:a.x,bx=left?b.x:b.x+b.w,ay=a.y+38+(index%3)*8,by=b.y+38+(index%3)*8;
 if(a.row===b.row&&Math.abs(ax-bx)<100){const mid=(ax+bx)/2;return `M${ax},${ay} H${mid} V${by} H${bx}`;}
 const axOuter=ax+(left?1:-1)*(18+(index%4)*6),bxOuter=bx+(left?-1:1)*(18+(index%4)*6);
 const ar=layout.floors[a.row]+20+(index%5)*8,br=layout.floors[b.row]+20+(index%5)*8;
 const side=left?layout.width-lane:lane;
 if(a.row===b.row)return `M${ax},${ay} H${axOuter} V${ar} H${bxOuter} V${by} H${bx}`;
 return `M${ax},${ay} H${axOuter} V${ar} H${side} V${br} H${bxOuter} V${by} H${bx}`;
}
