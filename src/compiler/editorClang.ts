import {EditorView} from '@codemirror/view';
import {type CompletionContext, type CompletionResult} from '@codemirror/autocomplete';
import {parseCppDiagnostics} from './explainDiagnostics';
import {closeLintPanel,forceLinting,forEachDiagnostic,type Diagnostic} from '@codemirror/lint';
import type {Standard} from './protocol';
import type {createRunner} from './runner';
const enc=new TextEncoder();
const dec=new TextDecoder();
export async function diagnostics(view:EditorView,runner:ReturnType<typeof createRunner>,standard:Standard):Promise<Diagnostic[]>{
  const snapshot=view.state.doc;
  const reply=await runner.inspect(snapshot.toString(),standard);
  if(view.state.doc!==snapshot||reply?.kind!=='analysis')return [];
  return parseCppDiagnostics(reply.diagnostics).flatMap(({line,col,severity,raw,message}):Diagnostic[]=>{
    if(line>snapshot.lines)return [];
    const row=snapshot.line(line);const offset=dec.decode(enc.encode(row.text).subarray(0,col-1)).length;
    const start=Math.min(row.text.length,offset);
    // Clang can report a missing token just past the final character. Underline the previous code point.
    const at=start===row.text.length&&start>0?start-([...row.text].at(-1)?.length??1):start;
    const mark=[...row.text.slice(at)][0]?.length??0;
    const width=/^\w+/.exec(row.text.slice(at))?.[0].length??mark;
    const diagnostic:Diagnostic={from:row.from+at,to:row.from+at+width,severity,message,source:'Clang',
      renderMessage(editor){
        const root=document.createElement('span');root.className='cpp-diagnostic-message';root.append(message);
        if(message!==raw){const detail=document.createElement('details');const heading=document.createElement('summary');heading.textContent='Compiler details';const text=document.createElement('code');text.textContent=raw;detail.append(heading,text);root.append(detail);}
        const action=document.createElement('button');action.type='button';action.className='editor-diagnostic-action';action.textContent=severity==='error'?'Go to error':'Go to warning';
        // The editor's lint panel handles Enter itself. Leave native button activation intact.
        action.onkeydown=event=>{if(event.key==='Enter'||event.key===' ')event.stopPropagation();};
        action.onclick=event=>{
          event.stopPropagation();let mapped:number|undefined;
          forEachDiagnostic(editor.state,(d,from)=>{if(d===diagnostic)mapped=from;});
          if(mapped===undefined)return;
          const now=editor.state.doc.lineAt(mapped);
          if(now.text!==row.text){action.setAttribute('aria-busy','true');action.textContent='Rechecking this line…';forceLinting(editor);return;}
          const target=Math.min(now.to,now.from+start);
          closeLintPanel(editor);editor.dispatch({selection:{anchor:target},effects:EditorView.scrollIntoView(target,{y:'center'})});editor.focus();
        };
        root.append(action);return root;
      }};
    return [diagnostic];
  });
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
