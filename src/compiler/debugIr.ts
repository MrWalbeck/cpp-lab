export type DebugVariable={name:string;scope:number;type:string;format:'signed'|'unsigned'|'float'|'bool'|'pointer'|'char';bits:number};
export type DebugMeta={sites:{line:number;column:number;scopes:number[]}[];frames:string[];variables:Record<number,DebugVariable>};
export type DebugValue={name:string;type:string;value:string};
export type DebugStep={line:number;column:number;stack:string[];values:DebugValue[];outputLength:number};
export type DebugTrace={steps:DebugStep[];truncated:boolean};
export const debugImports=['__cpplab_enter','__cpplab_step','__cpplab_write','__cpplab_exit'] as const;
const num=(line:string,name:string)=>Number(new RegExp(`${name}: ?!?(\\d+)`).exec(line)?.[1]??0);
const str=(line:string,name:string)=>new RegExp(`${name}: "((?:[^"\\\\]|\\\\.)*)"`).exec(line)?.[1]??'';
const tag=(line:string,name:string)=>line.match(new RegExp(`${name}: (DW_[A-Za-z_]+)`))?.[1]??'';
const declaration=(line:string,name:string)=>line.includes('!'+name+'(');
export function instrumentDebugIR(original:string):{code:string;meta:DebugMeta}{
 if(original.length>8_000_000)throw Error('This program is too large for source tracing. Run it normally or reduce its size.');
 if(debugImports.some(name=>original.includes('@'+name)))throw Error('The source declares a name reserved by the debugger.');
 const rows=original.split('\n'),md=new Map<number,string>();
 for(const row of rows){const m=/^!(\d+) = (.*)$/.exec(row);if(m)md.set(Number(m[1]),m[2]);}
 const mainFiles=new Set([...md].filter(([,line])=>declaration(line,'DIFile')&&/(?:^|\/)main\.cpp$/.test(str(line,'filename'))).map(([id])=>id));
 if(!mainFiles.size)throw Error('No line information was emitted for this program.');
 const sites:DebugMeta['sites']=[],frames:string[]=[],variables:DebugMeta['variables']={};
 let vType=(id:number,depth=0):Omit<DebugVariable,'name'|'scope'>|null=>{const d=md.get(id)??'';if(!d||depth>8)return null;const encoding=tag(d,'encoding'),kind=tag(d,'tag'),bits=num(d,'size');
   if(declaration(d,'DIBasicType')){if(![8,16,32,64].includes(bits))return null;const formats:Record<string,DebugVariable['format']>={DW_ATE_unsigned:'unsigned',DW_ATE_signed:'signed',DW_ATE_float:'float',DW_ATE_boolean:'bool',DW_ATE_signed_char:'char',DW_ATE_unsigned_char:'char'};const format=formats[encoding];return format?{type:str(d,'name'),bits,format}:null;}
   if(declaration(d,'DIDerivedType')){const base=num(d,'baseType');if(kind==='DW_TAG_pointer_type'||kind==='DW_TAG_reference_type'||kind==='DW_TAG_rvalue_reference_type'){const detail=vType(base,depth+1);return {type:(detail?.type??str(md.get(base)??'','name')??'object')+(kind==='DW_TAG_pointer_type'?' *':' &'),bits:32,format:'pointer'};}if(kind==='DW_TAG_const_type'||kind==='DW_TAG_volatile_type'||kind==='DW_TAG_typedef'){const next=vType(base,depth+1);if(next)return {...next,type:kind==='DW_TAG_typedef'?str(d,'name'):kind==='DW_TAG_const_type'?'const '+next.type:'volatile '+next.type};}}
   return null;};
 const chain=(scope:number)=>{const result:number[]=[];const seen=new Set<number>();while(scope&&!seen.has(scope)&&result.length<24){seen.add(scope);result.push(scope);const m=md.get(scope)??'';if(declaration(m,'DISubprogram'))break;scope=num(m,'scope');}return result;};
 const available=new Map<number,number>();
 function site(location:number,fn:number){const c=md.get(location)??'';if(!declaration(c,'DILocation')||!num(c,'line')||c.includes('inlinedAt:'))return -1;if(available.has(location))return available.get(location)!;
   const s=chain(num(c,'scope'));if(!s.includes(fn))return -1;
   const index=sites.length;sites.push({line:num(c,'line'),column:num(c,'column')||1,scopes:s});available.set(location,index);return index;}
 const result:string[]=[];
 for(let i=0;i<rows.length;i++){
   const begin=rows[i];const m=/^define .* !dbg !(\d+) \{$/.exec(begin);if(!m){result.push(begin);continue;}
   const fn=Number(m[1]),functionMD=md.get(fn)??'';
   if(!mainFiles.has(num(functionMD,'file'))||!num(functionMD,'line')){result.push(begin);continue;}
   let end=i+1;while(end<rows.length&&rows[end]!=='}')end++;
   const body=rows.slice(i+1,end);
   if(body.some(x=>/\b(?:musttail|catchswitch|catchpad|cleanuppad)\b/.test(x))){result.push(begin,...body,'}');i=end;continue;}
   const frameName='%__cpplab_frame'+fn;if(body.some(x=>x.includes(frameName)))throw Error('This program uses a name reserved by the debugger.');
   const localFrame=frames.push(str(functionMD,'name')||'function')-1;
   const linked=new Map<string,number[]>();
   for(const l of body){const d=/#dbg_declare\(ptr (%[A-Za-z0-9_.$-]+), !(\d+), !DIExpression\(\), !\d+\)/.exec(l);if(!d)continue;const id=Number(d[2]);const meta=md.get(id)??'';if(!declaration(meta,'DILocalVariable')||str(meta,'name')==='this')continue;const type=vType(num(meta,'type'));if(!type)continue;variables[id]={...type,name:str(meta,'name'),scope:num(meta,'scope')};linked.set(d[1],[...(linked.get(d[1])??[]),id]);}
   result.push(begin);
   let started=false,previousLine=0,previousColumn=0;
   const enter=()=>{if(started)return;result.push(`  ${frameName} = alloca i8, align 1`,`  call void @__cpplab_enter(ptr ${frameName}, i32 ${localFrame})`);started=true;};
   for(const row of body){
     if(/^[A-Za-z0-9_.$-]+:/.test(row)){result.push(row);enter();previousLine=0;previousColumn=0;continue;}
     if(!started&&row.trim())enter();
     const loc=Number(/!dbg !(\d+)/.exec(row)?.[1]??0),index=loc?site(loc,fn):-1;
     const dbg=index>=0?sites[index]:null;
     const instruction=/^  (?:%[A-Za-z0-9_.$-]+ = )?([a-z][a-z0-9]+)\b/.exec(row)?.[1];
     const allowed=instruction&&!['phi','landingpad','catch','filter','to','unwind','cleanup','switch','indirectbr'].includes(instruction);
     if(dbg&&allowed&&(dbg.line!==previousLine||(instruction==='ret'||instruction==='resume')&&dbg.column!==previousColumn)){
       result.push(`  call void @__cpplab_step(ptr ${frameName}, i32 ${index})`);previousLine=dbg.line;previousColumn=dbg.column;
     }
     if(instruction==='ret'||instruction==='resume')result.push(`  call void @__cpplab_exit(ptr ${frameName})`);
     result.push(row);
     if(instruction==='store'){
       const ptr=/^  store [^,]+, ptr (%[A-Za-z0-9_.$-]+)(?:,|\s)/.exec(row)?.[1];
       if(ptr)for(const id of linked.get(ptr)??[])result.push(`  call void @__cpplab_write(ptr ${frameName}, i32 ${id}, ptr ${ptr})`);
     }
   }
   result.push('}');i=end;
 }
 if(!sites.length)throw Error('No supported executable lines were found in this draft.');
 const attr=Math.max(0,...rows.flatMap(l=>{const m=/^attributes #(\d+)/.exec(l);return m?[Number(m[1])]:[];}))+1;
 const params=['ptr, i32','ptr, i32','ptr, i32, ptr','ptr'];
 debugImports.forEach((name,i)=>{result.push(`declare void @${name}(${params[i]}) #${attr+i}`,`attributes #${attr+i} = { "wasm-import-module"="cpp_lab_debug" "wasm-import-name"="${name.slice('__cpplab_'.length)}" }`);});
 return {code:result.join('\n'),meta:{sites,frames,variables}};
}
