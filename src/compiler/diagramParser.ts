import {cppLanguage} from '@codemirror/lang-cpp';
import type {SyntaxNode} from '@lezer/common';
import type {Access,DiagramClass,DiagramMember} from '../diagramModel';
import {MAX_PROJECT_BYTES,projectUnits,virtualFiles,type DiagramFile} from './diagramProject';
export type DiagramStandard='c++17'|'c++20'|'c++23';
type Position={file?:string;offset?:number;includedFrom?:unknown};
type CType={qualType:string;desugaredQualType?:string};
type Node={name?:string;kind:string;loc?:Position;tagUsed?:string;completeDefinition?:boolean;isImplicit?:boolean;access?:Access;storageClass?:string;pure?:boolean;virtual?:boolean;definitionData?:{isAbstract?:boolean};type?:CType;bases?:{type:CType;access:Access;isVirtual?:boolean}[];inner?:Node[]};
type Definition={short:string;full:string;path:string;offset:number;line:number;enum:boolean};
const nodeKind=(n:SyntaxNode)=>({ClassSpecifier:'class',StructSpecifier:'struct',EnumSpecifier:'enum'}[n.name]);
const cppName=(node:SyntaxNode)=>node.getChild('TypeIdentifier');
export function diagramDefinitions(source:string,path='main.cpp'){
 const defs:Definition[]=[];const utf8=new TextEncoder();let previous=0,offset=0,line=1;
 cppLanguage.parser.parse(source).iterate({enter(ref){
  const n=ref.node,kind=nodeKind(n);if(!kind||!n.getChild(kind==='enum'?'EnumeratorList':'FieldDeclarationList'))return;
  const name=cppName(n);if(!name)return;const prefix:string[]=[];
  for(let p=n.parent;p;p=p.parent){
   if(p.name==='FunctionDefinition'||p.name==='LambdaExpression')return;
   if(p.name==='NamespaceDefinition'){const ids=p.getChildren('Identifier').map(id=>source.slice(id.from,id.to));prefix.unshift(...ids);}
   else if(nodeKind(p)){const id=cppName(p);if(id)prefix.unshift(source.slice(id.from,id.to));}
  }
  const short=source.slice(name.from,name.to),segment=source.slice(previous,name.from);
  offset+=utf8.encode(segment).length;for(const ch of segment)if(ch==='\n')line++;previous=name.from;
  defs.push({short,full:[...prefix,short].join('::'),path,offset,line,enum:kind==='enum'});
 }});return defs;
}
function readRecord(n:Node,d:Definition):DiagramClass{
 const members:DiagramMember[]=[];
 let access:Access=n.tagUsed==='struct'||d.enum?'public':'private';
 const methods=new Set(['CXXMethodDecl','CXXConstructorDecl','CXXDestructorDecl','CXXConversionDecl']);
 for(const child of n.inner??[]){
  const m=child.kind==='FunctionTemplateDecl'?child.inner?.find(c=>methods.has(c.kind)):child;
  if(!m||m.isImplicit)continue;
  if(m.kind==='AccessSpecDecl'){access=m.access??access;continue;}
  if(!m.name)continue;
  const type=m.type?.qualType??'';
  if(m.kind==='EnumConstantDecl'&&d.enum)members.push({access:'public',kind:'field',name:m.name,type:'',params:[]});
  else if(m.kind==='FieldDecl'||(m.kind==='VarDecl'&&m.storageClass==='static'))members.push({access,kind:'field',name:m.name,type,relationshipType:m.type?.desugaredQualType,static:m.storageClass==='static',params:[]});
  else if(methods.has(m.kind)){
   const arrow=type.lastIndexOf(' -> '),paren=type.indexOf('('),tail=type.lastIndexOf(')');
   const returnType=arrow>=0?type.slice(arrow+4):paren>=0?type.slice(0,paren).trim():type;
   members.push({access,kind:'method',name:m.name,type:m.kind==='CXXConstructorDecl'||m.kind==='CXXDestructorDecl'?'':returnType,static:m.storageClass==='static',constant:/^\s*const\b/.test(type.slice(tail+1)),virtual:m.virtual||m.inner?.some(x=>x.kind==='OverrideAttr'),pure:m.pure,params:(m.inner??[]).filter(x=>x.kind==='ParmVarDecl').map((x,i)=>({name:x.name??`arg${i+1}`,type:x.type?.qualType??''}))});
  }
 }
 return {name:d.full,file:d.path,line:d.line,kind:d.enum?'enum':n.tagUsed==='struct'?'struct':'class',abstract:n.definitionData?.isAbstract,bases:(n.bases??[]).map(b=>({name:b.type.qualType,relationshipType:b.type.desugaredQualType,access:b.access,virtual:b.isVirtual})),members};
}
const locPath=(p:string)=>p.replace(/^\.?\/?project\//,'');
const key=(path:string,offset:number)=>`${path}\u0000${offset}`;
function declarationsFromAst(raw:string,byOffset:Map<string,Definition>){
 const results=new Map<string,DiagramClass>();
 const visit=(n:Node,parent='')=>{
  const path=n.loc?.file?locPath(n.loc.file):parent;
  const d=n.loc?.offset!==undefined?byOffset.get(key(path,n.loc.offset)):undefined;
  if(d&&d.short===n.name&&!n.isImplicit&&(d.enum?n.kind==='EnumDecl':n.kind==='CXXRecordDecl'&&n.completeDefinition))results.set(key(path,d.offset),readRecord(n,d));
  for(const child of n.inner??[])visit(child,path);
 };
 for(const json of raw.trim().split(/(?<=\n\})\s*\n(?=\{)/)){if(!json)continue;try{visit(JSON.parse(json) as Node);}catch{ /* output cap can end mid-node */ }}
 return results;
}

type Clang=typeof import('@yowasp/clang');
const AST_BYTES=8*1024*1024;
const summarize=(items:string[],n=5)=>items.slice(0,n).join('; ')+(items.length>n?`; and ${items.length-n} more`:'');
const prefixFor=(name:string)=>name.includes('::')?name.split('::')[0]+'::':name.length>=6?name.slice(0,4):name;
export async function analyzeDiagram(files:DiagramFile[],standard:DiagramStandard,loadClang:()=>Promise<Clang>,progress:(message:string)=>void=()=>{}){
 if(!files.length)throw Error('Add C++ files or paste a draft first.');
 const encoder=new TextEncoder();if(files.reduce((n,f)=>n+encoder.encode(f.source).length,0)>MAX_PROJECT_BYTES)throw Error('The C++ text exceeds the 8 MB workspace size. Choose fewer source folders.');
 const defs=files.flatMap(({path,source})=>diagramDefinitions(source,path));
 if(!defs.length)throw Error('No named class, struct, or enum definition was found. Add the files with the definitions rather than just forward declarations.');
 const byOffset=new Map(defs.map(d=>[key(d.path,d.offset),d]));const byFile=new Map<string,Definition[]>();
 for(const d of defs){const list=byFile.get(d.path)??[];list.push(d);byFile.set(d.path,list);}
 const vfs=virtualFiles(files);const {units,includeDirs}=projectUnits(files);
 const clang=await loadClang();const results=new Map<string,DiagramClass>();const diagnostics:string[]=[];const primaryPaths=new Set(units.map(x=>x.path));
 async function collect(args:string[],filter?:string){
  let raw='',errors='';let emitted=0;const out=new TextDecoder(),err=new TextDecoder();
  try{
   const switches=filter?['-Xclang','-ast-dump=json','-Xclang',`-ast-dump-filter=${filter}`]:[];
   await clang.commands['clang++']([...args.slice(0,-1),...switches,args.at(-1)!],vfs,{decodeASCII:false,stdout:b=>{if(b&&emitted<AST_BYTES){const slice=b.subarray(0,AST_BYTES-emitted);emitted+=slice.length;raw+=out.decode(slice,{stream:true});}},stderr:b=>{if(b&&errors.length<9000)errors+=err.decode(b,{stream:true});}});
  }catch{const first=errors.split('\n').find(l=>/\b(fatal )?error:/.test(l));return {error:first?.replaceAll(/\bproject\//g,'')||'Clang could not read this file.',matches:new Map<string,DiagramClass>()};}
  raw+=out.decode();return {error:'',matches:declarationsFromAst(raw,byOffset)};
 }
 for(let u=0;u<units.length;u++){
  const unit=units[u];const all=[...unit.files].flatMap(p=>byFile.get(p)??[]);
  // For failed standalone headers referenced via macros, retaining already parsed types is intentional.
  const remaining=all.filter(d=>!results.has(key(d.path,d.offset)));
  const args=[`-std=${standard}`,'-fsyntax-only','-fno-color-diagnostics','-ferror-limit=2','-x','c++',...includeDirs.map(dir=>`-Iproject${dir?'/'+dir:''}`),'project/'+unit.path];
  const groups=new Map<string,Definition[]>();for(const d of remaining){const prefix=prefixFor(d.full);const g=groups.get(prefix)??[];g.push(d);groups.set(prefix,g);}
  const counts=groups.size;let n=0;
  const get=async(filter?:string)=>{
   progress(`File ${u+1}/${units.length}: ${unit.path}${counts>1?` · group ${++n}`:''} · ${results.size} types found`);
   const output=await collect(args,filter);if(output.error){diagnostics.push(output.error.includes(unit.path)?output.error:`${unit.path}: ${output.error}`);return false;}
   for(const [k,value] of output.matches)results.set(k,value);return true;
  };
  if(!counts){await get();continue;}
  for(const [prefix,group] of groups){
   const pending=group.filter(d=>!results.has(key(d.path,d.offset)));if(!pending.length)continue;
   const filter=pending.length===1?pending[0].full:prefix;
   if(!await get(filter))break;
   // If the grouped dump overflowed or the compiler did not expose a node, retry specific names once.
   if(pending.length>1&&!pending.some(d=>filter===d.full)){
    const missing=[...new Set(pending.filter(d=>!results.has(key(d.path,d.offset))).map(d=>d.full))];
    let ok=true;for(const name of missing){ok=await get(name);if(!ok)break;}if(!ok)break;
   }
  }
 }

 const fallback=[...byFile.entries()].filter(([path,types])=>!primaryPaths.has(path)&&types.some(d=>!results.has(key(path,d.offset))));
 for(let i=0;i<fallback.length;i++){
  const [path,types]=fallback[i];const pending=types.filter(d=>!results.has(key(path,d.offset)));if(!pending.length)continue;
  const args=[`-std=${standard}`,'-fsyntax-only','-fno-color-diagnostics','-ferror-limit=2','-x','c++',...includeDirs.map(dir=>`-Iproject${dir?'/'+dir:''}`),'project/'+path];
  const groups=new Set(pending.map(d=>prefixFor(d.full)));
  for(const filter of groups){progress(`Checking header ${i+1}/${fallback.length}: ${path} · ${results.size} types found`);const output=await collect(args,filter);if(output.error){diagnostics.push(output.error.includes(path)?output.error:`${path}: ${output.error}`);break;}for(const [k,value] of output.matches)results.set(k,value);}
 }
 const classesByName=new Map<string,DiagramClass>();const duplicates=new Set<string>();const missing=new Set<string>();
 for(const d of defs){const c=results.get(key(d.path,d.offset));if(!c){missing.add(d.full);continue;}if(classesByName.has(d.full)){duplicates.add(d.full);continue;}classesByName.set(d.full,c);}
 for(const d of classesByName.keys())missing.delete(d);
 if(!classesByName.size)throw Error(diagnostics.length?summarize(diagnostics):'Clang found no displayable type definitions in the selected files. Check the source and local includes.');
 const warning=[...new Set(diagnostics)];if(duplicates.size)warning.push(`More than one definition shares a name. Showing the first: ${summarize([...duplicates])}.`);
 if(missing.size)warning.push(`Not shown: ${summarize([...missing])}. Fix any errors above or check conditional definitions.`);
 return {classes:[...classesByName.values()],warning:warning.length?summarize(warning,8):''};
}
