import {EditorView} from '@codemirror/view';
import {type CompletionContext, type CompletionResult} from '@codemirror/autocomplete';
import type {Diagnostic} from '@codemirror/lint';
import type {Standard} from './protocol';
import type {createRunner} from './runner';
const enc=new TextEncoder();
const dec=new TextDecoder();
export async function diagnostics(view:EditorView,runner:ReturnType<typeof createRunner>,standard:Standard):Promise<Diagnostic[]>{
  const snapshot=view.state.doc;
  const reply=await runner.inspect(snapshot.toString(),standard);
  if(view.state.doc!==snapshot||reply?.kind!=='analysis')return [];
  const out:Diagnostic[]=[];
  for(const line of reply.diagnostics.split('\n')){
    const match=/^main\.cpp:(\d+):(\d+): (fatal error|error|warning): (.+)$/.exec(line);
    if(!match||Number(match[1])<1||Number(match[1])>snapshot.lines)continue;
    const row=snapshot.line(Number(match[1]));const start=dec.decode(enc.encode(row.text).subarray(0,Number(match[2])-1)).length;
    const from=Math.max(row.from,Math.min(row.to,row.from+start));
    const width=/^[\w]+/.exec(row.text.slice(start))?.[0].length??1;
    out.push({from,to:Math.min(snapshot.length,row.to,from+width),severity:match[3]==='warning'?'warning':'error',message:match[4],source:'Clang'});
  }
  return out;
}
export async function clangMemberCompletions(ctx:CompletionContext,runner:ReturnType<typeof createRunner>,standard:Standard):Promise<CompletionResult|null>{
  const token=ctx.matchBefore(/[A-Za-z_][\w]*$/);
  const from=token?.from??ctx.pos,prefix=token?.text??'';
  const row=ctx.state.doc.lineAt(from),before=ctx.state.sliceDoc(row.from,from);
  if(!/(?:\.|->)\s*$/.test(before))return null;
  const res=await runner.inspect(ctx.state.doc.toString(),standard,{line:row.number,column:enc.encode(before).length+1,prefix});
  if(ctx.aborted||res?.kind!=='analysis'||!res.suggestions.length)return null;
  return {from,options:res.suggestions.map(x=>({...x,type:x.detail.includes('(')?'method':'property'})),validFor:/^\w*$/};
}

// Use the syntax tree only to select a small Clang AST query. Clang resolves the symbol itself.
import {syntaxTree} from '@codemirror/language';
import type {SyntaxNode} from '@lezer/common';
const identifiers=new Set(['Identifier','FieldIdentifier','TypeIdentifier','NamespaceIdentifier']);
function findScope(node:SyntaxNode,source:string):string{
 for(let parent=node.parent;parent;parent=parent.parent){
  if(parent.name==='ClassSpecifier'||parent.name==='StructSpecifier'){const name=parent.getChild('TypeIdentifier');if(name)return source.slice(name.from,name.to);}
  if(parent.name==='FunctionDefinition'){
    const declar=parent.getChild('FunctionDeclarator')??parent.getChild('PointerDeclarator')?.getChild('FunctionDeclarator')??parent.getChild('ReferenceDeclarator')?.getChild('FunctionDeclarator');
    if(!declar)continue;
    const method=declar.getChild('QualifiedIdentifier')??declar.getChild('ScopedIdentifier');
    const name=method?.lastChild??declar.getChild('Identifier')??declar.getChild('FieldIdentifier');
    if(name)return source.slice(name.from,name.to);
  }
 }
 return '';
}
export async function inspectSymbol(view:EditorView,pos:number,runner:ReturnType<typeof createRunner>,standard:Standard){
 const doc=view.state.doc;
 const tree=syntaxTree(view.state);let node=tree.resolveInner(pos,1);
 if(!identifiers.has(node.name))node=tree.resolveInner(pos,-1);
 if(!identifiers.has(node.name))return null;
 const source=doc.toString(),name=doc.sliceString(node.from,node.to);
 if(!/^[A-Za-z_]\w*$/.test(name))return null;
 const request={name,scope:findScope(node,source),offset:enc.encode(source.slice(0,node.from)).length};
 const reply=await runner.inspect(source,standard,undefined,request);
 if(view.state.doc!==doc||reply?.kind!=='symbol'||!reply.symbol)return null;
 const info=reply.symbol;const offset=info.definition!==undefined?dec.decode(enc.encode(source).subarray(0,info.definition)).length:undefined;
 return {info,from:node.from,to:node.to,offset,doc};
}
