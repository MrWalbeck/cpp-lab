import {useEffect,useState} from 'react';
export default function NativeCompilerSettings(){
 const [state,setState]=useState({available:false,enabled:false,chosen:false});
 const [busy,setBusy]=useState(false);const [failed,setFailed]=useState(false);
 useEffect(()=>{let canceled=false;void window.cppLabNative?.status().then(value=>{if(!canceled)setState(value);}).catch(()=>{});return()=>{canceled=true;};},[]);
 if(!state.available)return null;
 return <section className="panel settings-panel" aria-labelledby="native-compiler-heading"><h2 id="native-compiler-heading">Windows terminal</h2><label htmlFor="terminal-choice">Run programs in</label><select id="terminal-choice" value={state.chosen?(state.enabled?'windows':'in-app'):'ask'} disabled={busy} onChange={e=>{const enabled=e.target.value==='windows';setBusy(true);setFailed(false);void window.cppLabNative?.setting(enabled).then(setState).catch(()=>setFailed(true)).finally(()=>setBusy(false));}}>{!state.chosen&&<option value="ask" disabled>Choose on first run</option>}<option value="windows">Windows console</option><option value="in-app">In-app terminal</option></select><p>{state.enabled?'Only run code you trust. Native programs use your Windows file and network permissions.':'The in-app terminal runs offline in isolation. The Windows console asks for permission before running native code.'} Labs and the debugger always stay in isolation.</p>{failed&&<p role="status">Could not change the terminal. Try again.</p>}</section>;
}
