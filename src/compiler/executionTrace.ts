import type {DebugMeta,DebugStep,DebugVariable,DebugValue} from './debugIr';
export class TraceLimit extends Error {}
type Frame={pointer:number;fn:number;addresses:Map<number,number>};
const MAX_STEPS=1600;
export function recordExecution(meta:DebugMeta,memory:()=>WebAssembly.Memory|undefined,outputLength:()=>number){
 const steps:DebugStep[]=[];const stack:Frame[]=[];let truncated=false;let valuesCaptured=0;
 const live=(pointer:number)=>{let index=stack.length-1;for(;index>=0;index--)if(stack[index].pointer===(pointer>>>0))break;if(index<0)return undefined;stack.splice(index+1);return stack[index];};
 const val=(view:DataView,v:DebugVariable,address:number)=>{const {format,bits}=v;try{
  switch(format){case 'float':return String(bits===64?view.getFloat64(address,true):view.getFloat32(address,true));case 'bool':return view.getUint8(address)?'true':'false';case 'pointer':{const n=view.getUint32(address,true);return n?'0x'+n.toString(16).padStart(8,'0'):'nullptr';}case 'char':{const n=view.getUint8(address);return n>=32&&n<127?JSON.stringify(String.fromCharCode(n)):`${n}`;}
  case 'unsigned':return String(bits===64?view.getBigUint64(address,true):bits===32?view.getUint32(address,true):bits===16?view.getUint16(address,true):view.getUint8(address));
  default:return String(bits===64?view.getBigInt64(address,true):bits===32?view.getInt32(address,true):bits===16?view.getInt16(address,true):view.getInt8(address));}
 }catch{return 'unavailable';}};
 const imports={
  enter(pointer:number,fn:number){if(!meta.frames[fn])return;stack.push({pointer:pointer>>>0,fn,addresses:new Map()});},
  exit(pointer:number){if(live(pointer))stack.pop();},
  write(pointer:number,id:number,address:number){if(meta.variables[id])live(pointer)?.addresses.set(id,address>>>0);},
  step(pointer:number,id:number){const frame=live(pointer),site=meta.sites[id];if(!frame||!site)return;
   if(steps.length>=MAX_STEPS||valuesCaptured>18000){truncated=true;throw new TraceLimit();}
   const m=memory(),vars:DebugValue[]=[];if(m){const view=new DataView(m.buffer);const local=[...frame.addresses].filter(([key])=>site.scopes.includes(meta.variables[key]?.scope)).sort((a,b)=>site.scopes.indexOf(meta.variables[a[0]].scope)-site.scopes.indexOf(meta.variables[b[0]].scope));
    const seen=new Set<string>();for(const [key,address] of local){const info=meta.variables[key];if(seen.has(info.name))continue;seen.add(info.name);if(vars.length>=25)break;vars.push({name:info.name,type:info.type,value:val(view,info,address)});}}
   valuesCaptured+=vars.length;steps.push({line:site.line,column:site.column,stack:stack.slice(-48).map(x=>meta.frames[x.fn]),values:vars,outputLength:outputLength()});
  },
 };
 return {imports,getTrace:()=>({steps,truncated})};
}
