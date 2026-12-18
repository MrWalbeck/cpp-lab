import {cppLanguage} from '@codemirror/lang-cpp';
import type {SyntaxNode} from '@lezer/common';
import type {Access,DiagramClass,DiagramMember} from '../diagramModel';

export const MAX_DIAGRAM_TYPES=20;
export type DiagramStandard='c++17'|'c++20'|'c++23';
type Position={file?:string;offset?:number;includedFrom?:unknown};
type CType={qualType:string;desugaredQualType?:string};
type Node={name?:string;kind:string;loc?:Position;tagUsed?:string;completeDefinition?:boolean;isImplicit?:boolean;access?:Access;storageClass?:string;pure?:boolean;virtual?:boolean;definitionData?:{isAbstract?:boolean};type?:CType;bases?:{type:CType;access:Access;isVirtual?:boolean}[];inner?:Node[]};
type Definition={short:string;full:string;offset:number;line:number;enum:boolean};
const nodeKind=(n:SyntaxNode)=>({ClassSpecifier:'class',StructSpecifier:'struct',EnumSpecifier:'enum'}[n.name]);
const cppName=(node:SyntaxNode)=>node.getChild('TypeIdentifier');
export function diagramDefinitions(source:string){
 const defs:Definition[]=[];const utf8=new TextEncoder();
 cppLanguage.parser.parse(source).iterate({enter(ref){
  const n=ref.node,kind=nodeKind(n);if(!kind||!n.getChild(kind==='enum'?'EnumeratorList':'FieldDeclarationList'))return;
  const name=cppName(n);if(!name)return;const prefix:string[]=[];
  for(let p=n.parent;p;p=p.parent){
   if(p.name==='FunctionDefinition'||p.name==='LambdaExpression')return;
   if(p.name==='NamespaceDefinition'){const ids=p.getChildren('Identifier').map(id=>source.slice(id.from,id.to));prefix.unshift(...ids);}
   else if(nodeKind(p)){const id=cppName(p);if(id)prefix.unshift(source.slice(id.from,id.to));}
  }
  const short=source.slice(name.from,name.to);const preceding=source.slice(0,name.from);
  defs.push({short,full:[...prefix,short].join('::'),offset:utf8.encode(preceding).length,line:preceding.split('\n').length,enum:kind==='enum'});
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
 return {name:d.full,line:d.line,kind:d.enum?'enum':n.tagUsed==='struct'?'struct':'class',abstract:n.definitionData?.isAbstract,bases:(n.bases??[]).map(b=>({name:b.type.qualType,relationshipType:b.type.desugaredQualType,access:b.access,virtual:b.isVirtual})),members};
}
export function declarationsFromAst(raw:string,definitions:Definition[]){
 const results=new Map<string,DiagramClass>();const byOffset=new Map(definitions.map(d=>[d.offset,d]));
 const visit=(n:Node,inSource=false)=>{
  const loc=n.loc;const local=loc?.file?loc.file==='main.cpp':inSource&&!loc?.includedFrom;
  const d=local&&loc?.offset!==undefined?byOffset.get(loc.offset):undefined;
  if(d&&d.short===n.name&&!n.isImplicit&&(d.enum?n.kind==='EnumDecl':n.kind==='CXXRecordDecl'&&n.completeDefinition))results.set(d.full,readRecord(n,d));
  for(const child of n.inner??[])visit(child,local);
 };
 for(const json of raw.trim().split(/(?<=\n\})\s*\n(?=\{)/)){if(!json)continue;try{visit(JSON.parse(json) as Node);}catch{ /* an oversized dump may end mid-node */ }}
 return results;
}

type Clang=typeof import('@yowasp/clang');
const CAP=3_500_000;
export async function analyzeDiagram(source:string,standard:DiagramStandard,loadClang:()=>Promise<Clang>,progress:(message:string)=>void=()=>{}){
 const definitions=diagramDefinitions(source);
 if(!definitions.length)throw new Error('No named class, struct, or enum definition was found. Paste complete definitions rather than forward declarations.');
 if(definitions.length>MAX_DIAGRAM_TYPES)throw new Error(`This view shows up to ${MAX_DIAGRAM_TYPES} types at once. Try a smaller section of source.`);
 const byName=new Map<string,Definition>();for(const d of definitions)if(!byName.has(d.full))byName.set(d.full,d);
 const clang=await loadClang();const results=new Map<string,DiagramClass>();
 const names=[...byName.keys()];let clipped=false;
 for(let i=0;i<names.length;i++){
  if(results.has(names[i]))continue;
  progress(`Reading type ${i+1} of ${names.length}…`);
  let raw='',error='',overflow=false;const out=new TextDecoder(),err=new TextDecoder();
  try{
   await clang.commands['clang++']([`-std=${standard}`,'-fsyntax-only','-fno-color-diagnostics','-ferror-limit=2','-Xclang','-ast-dump=json','-Xclang',`-ast-dump-filter=${names[i]}`,'main.cpp'],{'main.cpp':source},{stdout:b=>{if(b&&raw.length<CAP)raw+=out.decode(b,{stream:true});else if(b)overflow=true;},stderr:b=>{if(b&&error.length<12000)error+=err.decode(b,{stream:true});}});
  }catch{
   const diagnostic=error.split('\n').find(l=>/^main\.cpp:\d+:\d+: (fatal )?error:/.test(l));
   throw new Error(diagnostic??'Clang could not read this draft. Check for syntax errors or missing headers.');
  }
  raw+=out.decode();clipped ||= overflow;
  for(const [key,value] of declarationsFromAst(raw,definitions))results.set(key,value);
 }
 const classes=names.flatMap(n=>results.has(n)?[results.get(n)!]:[]);
 const missing=names.filter(n=>!results.has(n));
 if(!classes.length)throw new Error(clipped?'The compiler output was too large. Try fewer headers or more specific type names.':'Clang did not find a supported type definition in this draft.');
 return {classes,warning:missing.length?`Not shown: ${missing.join(', ')}. Types that depend on macros, specialization, or unsupported syntax may not appear.`:''};
}
