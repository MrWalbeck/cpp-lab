import type {SymbolInfo,SymbolQuery} from './protocol';
type Clang=typeof import('@yowasp/clang');
interface Loc {offset?:number;tokLen?:number;file?:string;includedFrom?:{file?:string}; expansionLoc?:Loc; spellingLoc?:Loc}
export interface AstNode {id?:string;kind:string;name?:string;loc?:Loc;range?:{begin:Loc;end:Loc};type?:{qualType:string;desugaredQualType?:string};inner?:AstNode[];referencedDecl?:AstNode;referencedMemberDecl?:string;isImplicit?:boolean;previousDecl?:string}
const names=new Set(['VarDecl','ParmVarDecl','FieldDecl','FunctionDecl','CXXMethodDecl','CXXConstructorDecl','CXXDestructorDecl','CXXRecordDecl','EnumDecl','EnumConstantDecl','TypedefDecl','TypeAliasDecl','BindingDecl']);
const encode=new TextEncoder();const decode=new TextDecoder();
const nameOk=/^[A-Za-z_][A-Za-z0-9_]*$/;
const typeOf=(x:AstNode)=>x.type?.qualType??(x.kind==='CXXRecordDecl'?'class':'');
const getLoc=(l?:Loc):Loc|undefined=>l?.expansionLoc||l?.spellingLoc||l;
const blockDefinition=(n:AstNode)=>n.inner?.some(x=>x.kind==='CompoundStmt'||x.kind==='CXXTryStmt')??false;
const humanKind=(kind:string)=>({VarDecl:'Variable',ParmVarDecl:'Parameter',FieldDecl:'Field',FunctionDecl:'Function',CXXMethodDecl:'Method',CXXConstructorDecl:'Constructor',CXXDestructorDecl:'Destructor',CXXRecordDecl:'Class',EnumDecl:'Enum',EnumConstantDecl:'Enum value',TypeAliasDecl:'Type alias',TypedefDecl:'Type alias',BindingDecl:'Binding'}[kind]??'Symbol');
const detail=(n:AstNode,definition?:number):SymbolInfo=>({name:n.name??'',kind:humanKind(n.kind),signature:typeOf(n),definition});
export function createAstLookup(){
  let cachedKey='';const cache=new Map<string,AstNode[]>();
  async function roots(clang:Clang,args:string[],source:string,filter:string){
    if(!nameOk.test(filter))return [];
    if(cache.has(filter))return cache.get(filter)!;
    let bytes=0,raw='',truncated=false;const decoder=new TextDecoder();
    try{await clang.commands['clang++']([...args,'-Xclang','-ast-dump=json','-Xclang',`-ast-dump-filter=${filter}`,'main.cpp'],{'main.cpp':source},{stdout:data=>{if(!data)return;if(bytes+data.length>3_500_000){truncated=true;return;}if(!truncated){bytes+=data.length;raw+=decoder.decode(data,{stream:true});}},stderr:()=>{}});}catch { /* Clang can emit a useful partial tree for incomplete source. */ }
    raw+=decoder.decode();let recentFile='';const out:AstNode[]=[];
    if(!truncated)for(const doc of raw.trim().split(/\n(?=\{\n)/)){
      if(!doc)continue;
      try{const n=JSON.parse(doc) as AstNode;const loc=getLoc(n.loc);if(loc?.file)recentFile=loc.file;if((recentFile==='main.cpp'||recentFile==='/main.cpp')&&!loc?.includedFrom&&loc?.offset!==undefined)out.push(n);}catch{ /* Ignore an incomplete JSON value. */ }
    }
    if(cache.size>5)cache.delete(cache.keys().next().value!);cache.set(filter,out);return out;
  }
  function walk(roots:AstNode[]){const flat:AstNode[]=[];const work=[...roots].reverse();while(work.length){const n=work.pop()!;flat.push(n);if(n.inner)for(let i=n.inner.length-1;i>=0;i--)work.push(n.inner[i]);}return flat;}
  return async(clang:Clang,args:string[],source:string,q:SymbolQuery):Promise<SymbolInfo|null>=>{
    if(!nameOk.test(q.name))return null;
    const key=args.join(' ')+'\0'+source;if(key!==cachedKey){cachedKey=key;cache.clear();}
    const sourceBytes=encode.encode(source);
    const isNameAt=(l:Loc|undefined,name:string)=>{const loc=getLoc(l);if(loc?.offset===undefined||loc.includedFrom||loc.file&&loc.file!=='main.cpp'&&loc.file!=='/main.cpp')return false;return decode.decode(sourceBytes.subarray(loc.offset,loc.offset+name.length))===name;};
    const direct=(n:AstNode)=>n.name===q.name&&names.has(n.kind)&&!n.isImplicit&&isNameAt(n.loc,q.name);
    const scopes=q.scope?await roots(clang,args,source,q.scope):[];
    const nodes=walk(scopes);
    const d=nodes.find(n=>direct(n)&&getLoc(n.loc)?.offset===q.offset);
    if(d)return detail(d,q.offset);
    const endsAt=(n:AstNode)=>getLoc(n.range?.end)?.offset===q.offset&&isNameAt(n.range?.end,q.name);
    const reference=nodes.find(n=>n.kind==='DeclRefExpr'&&endsAt(n)&&n.referencedDecl?.name===q.name)?.referencedDecl;
    const member=nodes.find(n=>n.kind==='MemberExpr'&&endsAt(n)&&n.name===q.name);
    const local=nodes.find(n=>n.id&&(n.id===reference?.id||n.id===member?.referencedMemberDecl)&&direct(n));
    if(local)return detail(local,getLoc(local.loc)?.offset);
    // A member's receiver class is resolved by Clang. Avoid guessing which class a same-name member belongs to.
    let filter=q.name;
    if(member){const receiver=member.inner?.[0]?.type;const hint=(receiver?.desugaredQualType??receiver?.qualType??'').replace(/\b(const|volatile|struct|class)\b/g,'').replace(/[&*]/g,'').trim();filter=hint.split('::').at(-1)??'';if(!nameOk.test(filter)||hint.includes('::'))return member.type?.qualType?.startsWith('<')?null:detail({...member,kind:'FieldDecl'});}
    if(!reference&&!member&&q.scope&&q.scope!==q.name)return null;
    const document=await roots(clang,args,source,filter);
    const candidates=walk(document).filter(n=>direct(n)&&(!reference||typeOf(n)===typeOf(reference))&&(!member||n.kind==='FieldDecl'||n.kind==='CXXMethodDecl'));
    const atCursor=candidates.find(n=>getLoc(n.loc)?.offset===q.offset);
    if(atCursor)return detail(atCursor,q.offset);
    const definitions=candidates.filter(blockDefinition);
    const best=definitions.length===1?definitions[0]:candidates.length===1?candidates[0]:undefined;
    if(best&&(reference||member))return detail(best,getLoc(best.loc)?.offset);
    if(reference)return detail(reference);
    return member&&member.type?.qualType&&!member.type.qualType.startsWith('<')?detail({...member,kind:'FieldDecl'}):null;
  };
}
