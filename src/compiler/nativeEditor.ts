import type {RunResult} from './runner';
import type {Standard} from './protocol';
type NativeState={available:boolean;enabled:boolean;chosen:boolean};
interface NativeBridge {
  status():Promise<NativeState>;
  prepare():Promise<NativeState>;
  setting(enabled:boolean):Promise<NativeState>;
  run(id:number,source:string,input:string,standard:Standard):Promise<RunResult>;
  stop(id:number):void;
  onRunning(fn:(id:number,result:RunResult)=>void):()=>void;
}
declare global { interface Window {cppLabNative?:NativeBridge} }
let next=0;
export function createNativeEditorRun(){
  let active=0,listener:(()=>void)|undefined;
  function clear(){active=0;listener?.();listener=undefined;}
  function cancel(){if(!active)return false;window.cppLabNative?.stop(active);clear();return true;}
  function run(source:string,input:string,standard:Standard,notify:(result:RunResult)=>void,fallback:()=>void){
    const bridge=window.cppLabNative;
    if(!bridge||!source.trim()||source.length>200000||input.length>200000)return false;
    cancel();const id=++next;active=id;
    let dispatched=false;
    notify({status:'compiling',output:'',diagnostics:'',preparing:true,engine:'windows-console'});
    listener=bridge.onRunning((ticket,result)=>{if(active===id&&ticket===id){notify(result);}});
    const useFallback=()=>{if(active===id){clear();fallback();}};
    void bridge.prepare().then(status=>{
      if(active!==id)return;
      if(!status.enabled){useFallback();return;}
      notify({status:'compiling',output:'',diagnostics:'',preparing:false,engine:'windows-console'});
      dispatched=true;
      return bridge.run(id,source,input,standard).then(result=>{
        if(active!==id)return;
        clear();
        if(result.status==='unavailable')fallback();else notify(result);
      });
    }).catch(()=>{if(active===id){clear();if(dispatched)notify({status:'runtime-error',output:'',diagnostics:'The Windows runner stopped unexpectedly.',engine:'windows-console'});else fallback();}});
    return true;
  }
  return {run,cancel};
}
