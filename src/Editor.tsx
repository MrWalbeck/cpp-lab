import TerminalConsole,{isRunActive,supportsLiveInput} from './TerminalConsole';
import {Capacitor} from '@capacitor/core';
import {Link} from 'react-router-dom';
import {useEffect,useRef,useState} from 'react';
import {minimalSetup,EditorView} from 'codemirror';
import {keymap,lineNumbers,highlightActiveLine,highlightActiveLineGutter,hoverTooltip,drawSelection,tooltips} from '@codemirror/view';
import {search,searchKeymap,highlightSelectionMatches,openSearchPanel,closeSearchPanel,searchPanelOpen,gotoLine} from '@codemirror/search';
import {indentOnInput,bracketMatching,foldGutter,foldKeymap} from '@codemirror/language';
import {defaultKeymap,indentWithTab,undo,redo,undoDepth,redoDepth,isolateHistory,insertNewlineAndIndent} from '@codemirror/commands';
import {autocompletion,closeBrackets,closeBracketsKeymap,completionKeymap,insertBracket,snippet} from '@codemirror/autocomplete';
import {linter,lintGutter,lintKeymap,forceLinting,diagnosticCount,openLintPanel} from '@codemirror/lint';
import {parseCppDiagnostics} from './compiler/explainDiagnostics';
import {clangMemberCompletions,diagnostics,inspectSymbol} from './compiler/editorClang';
import {quickCompletion,snippets} from './compiler/quickCompletion';
import {cpp} from '@codemirror/lang-cpp';
import {HighlightStyle,syntaxHighlighting,indentUnit,getIndentation,indentString} from '@codemirror/language';
import {tags as t} from '@lezer/highlight';
import {Bug,Check,ChevronLeft,CodeXml,Download,FileCode2,Folder,Image,Copy,AlignLeft,CornerDownRight,Redo2,Search,SlidersHorizontal,Undo2,Maximize2,Minimize2,Play,Plus,ScanText,Square,Terminal,X} from 'lucide-react';
import type {State} from './storage';
import {createProgram,MAX_CODE,MAX_PROGRAMS,uniqueFilename} from './programs';
import {allowsTextChange} from './textLimits';
import {exportFile,shareCodeText} from './exportFile';
import ImageShare from './ImageShare';
import WorkspaceExplorer from './WorkspaceExplorer';
import {addWorkspaceFolder,workspacePath} from './workspaceTree';
import type {ArtworkSpec} from './shareArtwork';
import {EditorState} from '@codemirror/state';
import {createRunner} from './compiler/runner';
import type {RunResult} from './compiler/runner';
import {EDITOR_BASE_SIZE,EDITOR_SIZES,editorZoomLabel,scaledEditorZoom,stepEditorZoom} from './compiler/editorZoom';
import {createNativeEditorRun} from './compiler/nativeEditor';
import type {Standard} from './compiler/protocol';
import logo from './assets/logo-mark.svg';
const style=HighlightStyle.define([
  {tag:[t.keyword,t.controlKeyword],color:'var(--accent-text)'}, {tag:[t.typeName,t.standard(t.typeName)],color:'var(--syntax-type)'},
  {tag:[t.string,t.special(t.string)],color:'var(--green)'},{tag:[t.number,t.bool],color:'var(--syntax-num)'},
  {tag:t.comment,color:'var(--muted)',fontStyle:'italic'}, {tag:[t.meta,t.processingInstruction,t.macroName],color:'var(--syntax-meta)'},
]);
function shortDiagnostics(raw:string){
  const summary=parseCppDiagnostics(raw).filter(d=>d.severity==='error').slice(0,3);
  if(summary.length)return summary;
  const first=raw.trim().split('\n')[0]??'';
  const message=first.includes('undefined symbol')?'A declared function or variable is missing its definition.':first.startsWith('wasm-ld:')?'Clang could not link this program.':first.slice(0,220);
  return [{line:0,col:0,message}];
}
export default function Editor({data,update,back,storageError,focused,setFocused,workspaceSidebar,setWorkspaceSidebar}:{workspaceSidebar:boolean;setWorkspaceSidebar:(value:boolean)=>void;data:State;update:(p:Partial<State>)=>void;back:()=>void;storageError:boolean;focused:boolean;setFocused:(value:boolean)=>void}){
  const layout=useRef<HTMLElement>(null),errorDialog=useRef<HTMLDialogElement>(null),runSource=useRef(''),errorVisible=useRef(false),holder=useRef<HTMLDivElement>(null), view=useRef<EditorView>(), callback=useRef(update);
  const tabStrip=useRef<HTMLDivElement>(null);
  const [issues,setIssues]=useState(0);
  const explorerDialog=useRef<HTMLDialogElement>(null);const [workspaceMode,setWorkspaceMode]=useState<'files'|'create'|'explore'>();
  const [workspaceName,setWorkspaceName]=useState(''),[workspaceNotice,setWorkspaceNotice]=useState(''),[createdWorkspace,setCreatedWorkspace]=useState<string>();
  const wideExplorerQuery=location.protocol==='cpplab:'?'(min-width:960px)':'(min-width:1140px)';
  const [wideExplorer,setWideExplorer]=useState(()=>matchMedia(wideExplorerQuery).matches);
  useEffect(()=>{const m=matchMedia(wideExplorerQuery),change=()=>setWideExplorer(m.matches);m.addEventListener('change',change);return ()=>m.removeEventListener('change',change);},[wideExplorerQuery]);
  const sidebarVisible=!focused&&wideExplorer&&workspaceSidebar;
  const closeWorkspace=()=>setWorkspaceMode(undefined);
  const openWorkspace=()=>{setCreatedWorkspace(undefined);if(wideExplorer){setWorkspaceSidebar(true);closeWorkspace();}else setWorkspaceMode('explore');};
  const manualCreate=(e:React.FormEvent)=>{e.preventDefault();try{const w=addWorkspaceFolder({folders:data.projectFolders,programs:data.programs},null,workspaceName);update({projectFolders:w.folders});setCreatedWorkspace(w.folders.at(-1)!.id);if(wideExplorer){setWorkspaceSidebar(true);closeWorkspace();}else setWorkspaceMode('explore');}catch(error){setWorkspaceNotice(error instanceof Error?error.message:'Could not create workspace.');}};
  useEffect(()=>{const d=explorerDialog.current;if(workspaceMode&&!d?.open)d?.showModal();else if(!workspaceMode&&d?.open)d.close();},[workspaceMode]);
  useEffect(()=>{if(!workspaceMode)return;const onBack=(e:Event)=>{e.preventDefault();closeWorkspace();};window.addEventListener('cpplab:native-back',onBack);return ()=>window.removeEventListener('cpplab:native-back',onBack);},[workspaceMode]);
  const [sourceRejected,setSourceRejected]=useState(false);
  const [keyboardOpen,setKeyboardOpen]=useState(false),[image,setImage]=useState<ArtworkSpec>();const output=useRef<HTMLDivElement>(null);
  const [terminalOpen,setTerminalOpen]=useState(false),[focusConsole,setFocusConsole]=useState(false);const [small,setSmall]=useState(()=>window.matchMedia('(max-width:759px)').matches);const terminalAsDialog=small||Capacitor.getPlatform()==='android';const liveInput=supportsLiveInput();const consoleOpen=useRef(focusConsole);consoleOpen.current=focusConsole;
  const [pos,setPos]=useState([1,1]);const [historyState,setHistoryState]=useState(0);const [toolsOpen,setToolsOpen]=useState(false),[focusSymbols,setFocusSymbols]=useState(false);const toolsVisible=useRef(false);toolsVisible.current=toolsOpen;const [result,setResult]=useState<RunResult>();const [rawError,setRawError]=useState(false),[errorOpen,setErrorOpen]=useState(false);errorVisible.current=errorOpen;const [standard,setStandard]=useState<Standard>('c++17');
  const dataRef=useRef(data);dataRef.current=data;
  const programName=data.programs.find(p=>p.id===data.activeProgramId)?.name??'main.cpp';
  const [runner]=useState(createRunner);const [native]=useState(createNativeEditorRun);const selectedStandard=useRef(standard);selectedStandard.current=standard;
  const [symbol,setSymbol]=useState<Awaited<ReturnType<typeof inspectSymbol>>>();const [symbolStatus,setSymbolStatus]=useState('');const symbolAction=useRef(0);const touch=useRef<{timer:number;x:number;y:number}>();
  const jump=(v:EditorView,s:NonNullable<Awaited<ReturnType<typeof inspectSymbol>>>)=>{if(s.offset===undefined||v.state.doc!==s.doc)return;v.dispatch({selection:{anchor:s.offset},effects:EditorView.scrollIntoView(s.offset,{y:'center'})});v.focus();};
  const inspectAt=async(v:EditorView,pos:number)=>{const n=++symbolAction.current;setSymbol(null);setSymbolStatus('Looking up symbol…');try{const found=await inspectSymbol(v,pos,runner,selectedStandard.current);if(n!==symbolAction.current)return;setSymbol(found);setSymbolStatus(found?'':'No symbol info at this position.');}catch{if(n===symbolAction.current)setSymbolStatus('Could not look up this symbol.');}};
  const stopTouch=()=>{window.clearTimeout(touch.current?.timer);touch.current=undefined;};
  const formatter=useRef<Worker>();const [formatStatus,setFormatStatus]=useState('');const [snip,setSnip]=useState(false);
  useEffect(()=>{runner.prewarm();return()=>{runner.dispose();native.cancel();formatter.current?.terminate();};},[runner,native]);
  const running=isRunActive(result),windowsConsole=result?.engine==='windows-console';
  useEffect(()=>{const m=window.matchMedia('(max-width:759px)');const refresh=()=>setSmall(m.matches);m.addEventListener('change',refresh);return ()=>m.removeEventListener('change',refresh);},[]);
  callback.current=update;
  useEffect(()=>{
    if(!holder.current) return;
    let imeIndent:{from:number;spaces:string}|undefined;
    let imeIndentTimer:number|undefined;
    const instance=new EditorView({parent:holder.current,doc:data.draft,extensions:[minimalSetup,drawSelection(),search({top:true}),EditorState.phrases.of({next:'Next',previous:'Previous',all:'Select all',replace:'Replace','replace all':'Replace all','match case':'Match case',regexp:'Regex','by word':'Whole word',close:'Close search',go:'Go'}),data.editor.lineNumbers?lineNumbers():[],highlightActiveLine(),highlightActiveLineGutter(),foldGutter(),data.editor.autoIndent?indentOnInput():[],bracketMatching(),highlightSelectionMatches(),data.editor.autoClose?closeBrackets():[],data.editor.wordWrap?EditorView.lineWrapping:[],EditorState.tabSize.of(data.editor.tabSize),keymap.of([...(data.editor.autoClose?closeBracketsKeymap:[]),...completionKeymap,indentWithTab,...defaultKeymap,...searchKeymap,...lintKeymap,...foldKeymap]),
      autocompletion({activateOnTyping:true,activateOnTypingDelay:20,maxRenderedOptions:16,override:[ctx=>quickCompletion(ctx,selectedStandard.current)??clangMemberCompletions(ctx,runner,selectedStandard.current)]}),
      tooltips({tooltipSpace:v=>{const r=v.scrollDOM.getBoundingClientRect(),w=window.visualViewport;return {top:Math.max(r.top,w?.offsetTop??0),bottom:Math.min(r.bottom,(w?.offsetTop??0)+(w?.height??innerHeight)),left:Math.max(r.left,w?.offsetLeft??0),right:Math.min(r.right,(w?.offsetLeft??0)+(w?.width??innerWidth))};}}),
      EditorState.transactionFilter.of(transaction=>{
        if(!transaction.docChanged || allowsTextChange(transaction.startState.doc.length,transaction.newDoc.length,MAX_CODE))return transaction;
        queueMicrotask(()=>setSourceRejected(true));
        return [];
      }),
      EditorView.inputHandler.of((v,from,to,text)=>{
        if(!androidInput||!dataRef.current.editor.autoIndent||v.composing||from!==to||!/^[A-Za-z_]/.test(text)||text.includes('\n'))return false;
        const row=v.state.doc.lineAt(from);if(from!==row.from||row.text.trim())return false;
        const indent=getIndentation(v.state,from);if(!indent||indent<1||indent>40)return false;
        const spaces=indentString(v.state,indent);v.dispatch({changes:{from,to,insert:spaces+text},selection:{anchor:from+spaces.length+text.length},userEvent:'input.type'});return true;
      }),
      data.editor.liveChecks?[linter(v=>diagnostics(v,runner,selectedStandard.current),{delay:750}),lintGutter()]:[],cpp(),
      hoverTooltip(async(v,pos)=>{const found=await inspectSymbol(v,pos,runner,selectedStandard.current);if(!found)return null;return {pos:found.from,end:found.to,above:true,create(){const dom=document.createElement('div');dom.className='symbol-tooltip';const title=document.createElement('strong');title.textContent=`${found.info.kind} ${found.info.name}`;dom.append(title);if(found.info.signature){const sig=document.createElement('code');sig.textContent=found.info.signature;dom.append(sig);}if(found.offset!==undefined){const button=document.createElement('button');button.type='button';button.textContent='Go to definition';button.className='secondary';button.onclick=()=>jump(v,found);dom.append(button);}return {dom};}};},{hoverTime:650,hideOnChange:true}),
      EditorView.domEventHandlers({
        compositionstart(_event,v){
          imeIndent=undefined;window.clearTimeout(imeIndentTimer);
          if(!androidInput||!dataRef.current.editor.autoIndent)return;
          const at=v.state.selection.main.head,row=v.state.doc.lineAt(at);
          if(row.text||at!==row.from)return;
          const indent=getIndentation(v.state,at);
          if(indent&&indent>0&&indent<=40)imeIndent={from:row.from,spaces:indentString(v.state,indent)};
        },
        compositionend(_event,v){
          const pending=imeIndent;imeIndent=undefined;if(!pending)return;
          imeIndentTimer=window.setTimeout(()=>{
            if(view.current!==v||v.composing)return;
            const sel=v.state.selection.main,row=v.state.doc.lineAt(sel.head);
            if(row.from!==pending.from||sel.anchor<row.from||sel.anchor>row.to||!/^[A-Za-z_]/.test(row.text))return;
            const n=pending.spaces.length;
            v.dispatch({changes:{from:row.from,insert:pending.spaces},selection:{anchor:sel.anchor+n,head:sel.head+n},userEvent:'input.indent'});
          },30);
        },
        beforeinput(event,v){if(androidInput&&dataRef.current.editor.autoIndent&&!event.isComposing&&(event.inputType==='insertParagraph'||event.inputType==='insertLineBreak')&&event.cancelable)return insertNewlineAndIndent(v);return false;},
        pointerdown(event,v){if(event.pointerType!=='touch')return;stopTouch();const {clientX:x,clientY:y}=event;const pos=v.posAtCoords({x,y});if(pos===null)return;touch.current={x,y,timer:window.setTimeout(()=>{void inspectAt(v,pos);},560)};},
        pointermove(event){const p=touch.current;if(p&&Math.hypot(event.clientX-p.x,event.clientY-p.y)>9)stopTouch();},pointerup:stopTouch,pointercancel:stopTouch,
      }),syntaxHighlighting(style),indentUnit.of(' '.repeat(data.editor.tabSize)),EditorView.theme({'&':{fontSize:'var(--editor-font-size,13px)'},'.cm-scroller':{lineHeight:'1.65'}}),EditorView.contentAttributes.of({'aria-label':'C++ source code','autocapitalize':'off','autocomplete':'off','autocorrect':'off','spellcheck':'false','writingsuggestions':'false','inputmode':'text'}),EditorView.updateListener.of(u=>{
      setIssues(diagnosticCount(u.state));
      if(u.docChanged){setSourceRejected(false);callback.current({draft:u.state.doc.toString()});symbolAction.current++;setSymbol(undefined);setSymbolStatus('');}
      if(u.selectionSet||u.docChanged){const at=u.state.selection.main.head,l=u.state.doc.lineAt(at),col=at-l.from+1;setPos(previous=>previous[0]===l.number&&previous[1]===col?previous:[l.number,col]);}if(u.transactions.length)setHistoryState((undoDepth(u.state)>0?1:0)|(redoDepth(u.state)>0?2:0));
    })]});view.current=instance;return ()=>{window.clearTimeout(imeIndentTimer);view.current=undefined;symbolAction.current++;stopTouch();instance.destroy();};
  // Opened with the current draft; changes while editing flow out of CodeMirror.
  },[]);
  useEffect(()=>{
    const room=layout.current,viewport=window.visualViewport;if(!room||!viewport)return;
    let base=window.innerHeight,width=window.innerWidth,frame=0;
    const resize=()=>{const height=Math.floor(viewport.height);if(Math.abs(width-window.innerWidth)>50){width=window.innerWidth;base=window.innerHeight;}const editorActive=!!view.current?.dom.contains(document.activeElement);if(!editorActive||viewport.scale!==1)base=Math.max(base,window.innerHeight,height);room.style.setProperty('--keyboard-height',`${height}px`);setKeyboardOpen(viewport.scale===1&&editorActive&&Math.max(base,window.innerHeight)-height>115);};
    const queue=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(resize);};
    viewport.addEventListener('resize',queue);window.addEventListener('resize',queue);document.addEventListener('focusin',queue);document.addEventListener('focusout',queue);resize();
    return()=>{cancelAnimationFrame(frame);viewport.removeEventListener('resize',queue);window.removeEventListener('resize',queue);document.removeEventListener('focusin',queue);document.removeEventListener('focusout',queue);};
  },[]);
  useEffect(()=>{
    const room=layout.current;
    if(!focused||!room){view.current?.requestMeasure();setFocusConsole(false);return;}
    const visible=window.visualViewport;
    const resize=()=>{room.style.setProperty('--focus-height',`${Math.floor(visible?.height??window.innerHeight)}px`);view.current?.requestMeasure();};
    const exit=(event:Event)=>{event.preventDefault();const v=view.current;if(errorVisible.current)setErrorOpen(false);else if(v&&searchPanelOpen(v.state))closeSearchPanel(v);else if(toolsVisible.current)setToolsOpen(false);else if(consoleOpen.current)setFocusConsole(false);else setFocused(false);};
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.querySelector('.image-share[open], .terminal-dialog[open]')&&!view.current?.dom.querySelector('.cm-goto-line')?.contains(event.target as Node)&&!view.current?.dom.querySelector('.cm-tooltip-autocomplete')){event.stopPropagation();exit(event);}};
    const former=document.body.style.overflow;document.body.style.overflow='hidden';
    resize();view.current?.focus();
    visible?.addEventListener('resize',resize);window.addEventListener('resize',resize);
    window.addEventListener('keydown',onKey,true);window.addEventListener('cpplab:native-back',exit);
    return ()=>{document.body.style.overflow=former;room.style.removeProperty('--focus-height');visible?.removeEventListener('resize',resize);window.removeEventListener('resize',resize);window.removeEventListener('keydown',onKey,true);window.removeEventListener('cpplab:native-back',exit);};
  },[focused,setFocused]);
  useEffect(()=>{if(focused)return;const onBack=(event:Event)=>{if(event.defaultPrevented||errorVisible.current)return;const v=view.current;if(v&&searchPanelOpen(v.state)){event.preventDefault();closeSearchPanel(v);}else if(toolsVisible.current){event.preventDefault();setToolsOpen(false);}};window.addEventListener('cpplab:native-back',onBack);return()=>window.removeEventListener('cpplab:native-back',onBack);},[focused]);
  useEffect(()=>{view.current?.requestMeasure();},[focusConsole,toolsOpen,focusSymbols,keyboardOpen,data.editor.font]);
  useEffect(()=>{const strip=tabStrip.current;const active=strip?.querySelector<HTMLButtonElement>('[aria-current="true"]');if(!strip||!active)return;const a=active.getBoundingClientRect(),b=strip.getBoundingClientRect();if(a.right>b.right)strip.scrollLeft+=a.right-b.right+6;else if(a.left<b.left)strip.scrollLeft+=a.left-b.left-6;},[data.activeProgramId,focused]);
  const addEditorFile=()=>{
    const files=dataRef.current.programs;if(running||files.length>=MAX_PROGRAMS)return;
    const file=createProgram(uniqueFilename(files,'untitled.cpp'),'');
    update({programs:[...files,file],activeProgramId:file.id});
  };
  const androidInput=Capacitor.getPlatform()==='android';
  const setCodeSize=(size:number)=>{const editor=dataRef.current.editor;if(size!==editor.font)callback.current({editor:{...editor,font:size}});};
  useEffect(()=>{
    const surface=holder.current;if(!surface)return;
    let pinch:undefined|{distance:number;size:number},lastWheel=0;
    const distance=(e:TouchEvent)=>e.touches.length===2?Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY):0;
    const begin=(e:TouchEvent)=>{const d=distance(e);if(d>8){pinch={distance:d,size:dataRef.current.editor.font};stopTouch();}};
    const move=(e:TouchEvent)=>{const d=distance(e);if(!pinch||!d)return;if(e.cancelable)e.preventDefault();setCodeSize(scaledEditorZoom(pinch.size,d/pinch.distance));};
    const end=(e:TouchEvent)=>{if(e.touches.length!==2)pinch=undefined;};
    const wheel=(e:WheelEvent)=>{if(androidInput||!e.ctrlKey||e.deltaY===0)return;e.preventDefault();const now=performance.now();if(now-lastWheel<75)return;lastWheel=now;setCodeSize(stepEditorZoom(dataRef.current.editor.font,-Math.sign(e.deltaY)));};
    const key=(e:KeyboardEvent)=>{if(androidInput||!(e.ctrlKey||e.metaKey)||e.altKey)return;const direction=e.key==='+'||e.key==='='?1:e.key==='-'?-1:0;
      if(!direction&&e.key!=='0')return;e.preventDefault();e.stopPropagation();setCodeSize(direction?stepEditorZoom(dataRef.current.editor.font,direction):EDITOR_BASE_SIZE);};
    surface.addEventListener('touchstart',begin,{passive:true});surface.addEventListener('touchmove',move,{passive:false});surface.addEventListener('touchend',end);surface.addEventListener('touchcancel',end);surface.addEventListener('wheel',wheel,{passive:false});window.addEventListener('keydown',key,true);
    return()=>{surface.removeEventListener('touchstart',begin);surface.removeEventListener('touchmove',move);surface.removeEventListener('touchend',end);surface.removeEventListener('touchcancel',end);surface.removeEventListener('wheel',wheel);window.removeEventListener('keydown',key,true);};
  },[]);
  const formatDoc=()=>{const v=view.current;if(!v)return;const snapshot=v.state.doc;setFormatStatus('Formatting…');
    try{const w=formatter.current??=new Worker(new URL('./compiler/format.worker.ts',import.meta.url),{type:'module'});w.onerror=()=>{setFormatStatus('The formatter could not start.');w.terminate();formatter.current=undefined;};w.onmessage=(e:MessageEvent<{code?:string;error?:string}>)=>{if(view.current!==v||v.state.doc!==snapshot){setFormatStatus('Draft changed before formatting finished. Try again.');return;}if(e.data.error){setFormatStatus(e.data.error);return;}if(e.data.code!==undefined){if(e.data.code!==snapshot.toString()){const current=v.state.selection.main.head,line=snapshot.lineAt(current),next=v.state.toText(e.data.code),row=next.line(Math.min(line.number,next.lines));if(!allowsTextChange(snapshot.length,next.length,MAX_CODE)){setSourceRejected(true);setFormatStatus('Formatting was not applied.');return;}v.dispatch({changes:{from:0,to:snapshot.length,insert:next},selection:{anchor:Math.min(row.to,row.from+current-line.from)},annotations:isolateHistory.of('full'),userEvent:'input.format'});}setFormatStatus('Code formatted.');}};w.postMessage(snapshot.toString());}catch{setFormatStatus('The formatter could not start.');}
  };
  const insert=(name:keyof typeof snippets)=>{const v=view.current;if(!v)return;const {from,to}=v.state.selection.main;snippet(snippets[name])(v,{label:name},from,to);setSnip(false);v.focus();};
  useEffect(()=>{const dialog=errorDialog.current;if(!dialog)return;if(errorOpen&&!dialog.open){if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}else if(!errorOpen&&dialog.open){if(typeof dialog.close==='function')dialog.close();else dialog.removeAttribute('open');}},[errorOpen]);
  useEffect(()=>{if(focused||!errorOpen)return;const stop=(event:Event)=>{event.preventDefault();setErrorOpen(false);};window.addEventListener('cpplab:native-back',stop);return()=>window.removeEventListener('cpplab:native-back',stop);},[focused,errorOpen]);
  const closeErrors=()=>{errorDialog.current?.close?.();setErrorOpen(false);};
  const openErrors=()=>{setRawError(false);setErrorOpen(true);};
  const goToDiagnostic=(line:number,col:number,close=false)=>{
    const v=view.current;if(!v||line<1||line>v.state.doc.lines||v.state.doc.toString()!==runSource.current)return;
    const row=v.state.doc.line(line),prior=new TextEncoder().encode(row.text).subarray(0,Math.max(0,col-1));const offset=new TextDecoder().decode(prior).length;
    const at=Math.min(row.to,row.from+offset);if(close)closeErrors();v.dispatch({selection:{anchor:at},effects:EditorView.scrollIntoView(at,{y:'center'})});v.focus();
  };
  const stopRun=()=>{if(!native.cancel())runner.cancel();else setResult({status:'stopped',output:'',diagnostics:'',engine:'windows-console'});};
  const closeTerminal=()=>{if(running)stopRun();setTerminalOpen(false);if(focused)setFocusConsole(false);};
  const beginRun=(preset:boolean)=>{
    const source=view.current?.state.doc.toString()??data.draft;runSource.current=source;
    const notify=(value:RunResult)=>{
      setResult(value);
      if(value.engine==='windows-console'){setTerminalOpen(false);setFocusConsole(false);}
      if(value.status==='compile-error'){if(focused)setFocusConsole(false);if(terminalAsDialog)setTerminalOpen(false);openErrors();}
      if(value.status==='finished')callback.current({stats:{...dataRef.current.stats,programRuns:dataRef.current.stats.programRuns+1}});
    };
    const wasm=()=>{
      if(terminalAsDialog)setTerminalOpen(true);if(focused)setFocusConsole(true);
      setResult(undefined);
      if(preset||liveInput)runner.run(source,preset?data.input:'',standard,notify,false,!preset);
    };
    if(!preset&&native.run(source,'',standard,notify,wasm))return;
    wasm();
  };
  const startRun=()=>{
    if(running){stopRun();return;}
    if(keyboardOpen&&view.current?.dom.contains(document.activeElement))(document.activeElement as HTMLElement).blur();
    closeErrors();setRawError(false);beginRun(false);
  };
  const runShortcut=useRef({startRun,running});runShortcut.current={startRun,running};
  useEffect(()=>{
    const onRunKey=(event:KeyboardEvent)=>{
      if(event.key!=='F11'||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.isComposing)return;
      event.preventDefault();event.stopPropagation();
      if(!event.repeat&&!runShortcut.current.running&&!document.querySelector('dialog[open]'))runShortcut.current.startRun();
    };
    window.addEventListener('keydown',onRunKey,true);
    return ()=>window.removeEventListener('keydown',onRunKey,true);
  },[]);
  const showConsole=()=>{if(windowsConsole)return;if(terminalAsDialog){setTerminalOpen(true);return;}setFocusConsole(value=>!value);};
  const staleDiagnostics=!!result&&runSource.current!==data.draft;
  const add=(symbol:string)=>{const v=view.current;if(!v)return;const paired=data.editor.autoClose?insertBracket(v.state,symbol):null;v.dispatch(paired??v.state.update(v.state.replaceSelection(symbol),{userEvent:'input.type'}));v.focus();};
  const editHistory=(cmd:typeof undo)=>{const v=view.current;if(v){cmd(v);v.focus();}};
  const openEditorPanel=(cmd:typeof gotoLine)=>{const v=view.current;if(v){setToolsOpen(false);if(cmd===gotoLine&&searchPanelOpen(v.state))closeSearchPanel(v);cmd(v);}};
  const toggleTools=()=>setToolsOpen(open=>!open);
  const symbols=<div className="symbols" role="group" aria-label="Insert code symbols">{['⇥','{','}','(',')',';','[',']','<','>','"'].map(s=><button key={s} aria-label={s==='⇥'?'Insert indentation':`Insert ${s}`} onMouseDown={e=>e.preventDefault()} onClick={()=>add(s==='⇥'?' '.repeat(data.editor.tabSize):s)}>{s}</button>)}</div>;
  const toolsButton=<button className="bare icon-mini editor-tools-toggle" aria-label="Editor tools" title="Editor tools" aria-expanded={toolsOpen} aria-controls="editor-tools" onClick={toggleTools}><SlidersHorizontal size={17}/></button>;
  return <main ref={layout} className={'workspace'+(focused?' focus-mode':'')+(keyboardOpen?' keyboard-mode':'')+(windowsConsole?' native-console-run':'')+(sidebarVisible?' has-project-explorer':'')}>
    <header className="editor-title" hidden={focused}><button className="icon-button" aria-label="Back" onClick={back}><ChevronLeft size={18}/></button><div className="editor-heading"><div><img src={logo} alt=""/> <strong>Editor</strong></div><small className="editor-file-status" title={programName}>{programName} · {storageError?'Not saved':'Saved'}</small></div><button className="bare icon-mini quick-format" aria-label="Format code" title="Format code" disabled={formatStatus==='Formatting…'} onClick={formatDoc}><AlignLeft size={17}/></button>{toolsButton}<button className="icon-button enter-focus" aria-label="Enter full-screen editor" title="Full-screen editor" onClick={()=>setFocused(true)}><Maximize2 size={17}/></button><button className="primary run" title={running?'Stop':'Run code (F11)'} aria-keyshortcuts={running?undefined:'F11'} onClick={startRun}>{running?<Square size={14} fill="currentColor"/>:<Play size={14} fill="currentColor"/>} {running?'Stop':'Run'}</button></header>
    <div className="editor-layout">{sidebarVisible&&<aside className="editor-project-sidebar"><div className="explorer-drawer-head"><strong>Workspaces</strong><button type="button" className="bare icon-mini" aria-label="Hide Project Explorer" onClick={()=>setWorkspaceSidebar(false)}><X size={16}/></button></div><WorkspaceExplorer key={createdWorkspace} initialFolder={createdWorkspace} data={data} update={update}/><Link className="secondary explorer-library" to="/programs">Manage programs</Link></aside>}<div className="editor-scroll-col"><section className="editor-card">{!focused&&<div className="editor-open-files"><div className="editor-open-file-scroll" ref={tabStrip} role="group" aria-label="Editor files">
      {data.programs.map(p=><button key={p.id} className="editor-open-file" type="button" title={[workspacePath(data.projectFolders,p.folderId??null),p.name].filter(Boolean).join('/')} aria-current={p.id===data.activeProgramId?'true':undefined} disabled={running&&p.id!==data.activeProgramId} onClick={()=>{if(p.id!==data.activeProgramId)update({activeProgramId:p.id});else view.current?.focus();}}><FileCode2 size={14}/><span>{data.programs.some(f=>f.id!==p.id&&f.name.toLowerCase()===p.name.toLowerCase())?[workspacePath(data.projectFolders,p.folderId??null),p.name].filter(Boolean).join('/'):p.name}</span></button>)}
    </div>{!sidebarVisible&&<button type="button" className="bare icon-mini editor-explorer-toggle" aria-label="Workspace options" title="Workspace options" onClick={()=>setWorkspaceMode('files')}><Folder size={16}/><span>Workspace</span></button>}<button type="button" className="bare icon-mini editor-add-file" aria-label="New source file" title={data.programs.length>=MAX_PROGRAMS?'File limit reached':'New source file'} disabled={running||data.programs.length>=MAX_PROGRAMS} onClick={addEditorFile}><Plus size={16}/></button>
    <button className="bare icon-mini editor-phone-format" aria-label="Format code" title="Format code" disabled={formatStatus==='Formatting…'} onClick={formatDoc}><AlignLeft size={17}/></button></div>}{focused&&<div className="focus-toolbar"><span className="program-label"><FileCode2 size={16}/> {programName}</span><div className="focus-actions">{toolsButton}<button className={'icon-button focus-console-toggle'+(result?.status==='waiting-input'?' waiting':'')} aria-label={focusConsole?'Hide console':'Show console'} title={focusConsole?'Hide console':'Show input and output'} aria-expanded={focusConsole} disabled={windowsConsole} onClick={showConsole}><Terminal size={17}/></button><button className="primary focus-run" onClick={startRun}>{running?<Square size={14} fill="currentColor"/>:<Play size={14} fill="currentColor"/>} {running?'Stop':'Run'}</button><button className="icon-button exit-focus" aria-label="Exit full-screen editor" title="Exit full screen" onClick={()=>setFocused(false)}><Minimize2 size={16}/><span>Exit full screen</span></button></div></div>}<div className="edit-toolbox" id="editor-tools" hidden={!toolsOpen} role="group" aria-label="Editor tools">
      <div className="edit-tool-row"><button className="secondary" disabled={!(historyState&1)} onMouseDown={e=>e.preventDefault()} onClick={()=>editHistory(undo)}><Undo2 size={15}/>Undo</button><button className="secondary" disabled={!(historyState&2)} onMouseDown={e=>e.preventDefault()} onClick={()=>editHistory(redo)}><Redo2 size={15}/>Redo</button><button className="secondary" onClick={()=>openEditorPanel(openSearchPanel)}><Search size={15}/>Find / replace</button><button className="secondary" onClick={()=>openEditorPanel(gotoLine)}><CornerDownRight size={15}/>Go to line</button></div>
      <div className="edit-tool-row"><label className="edit-font">Text size<select aria-label="Editor text size" value={data.editor.font} onChange={e=>setCodeSize(Number(e.target.value))}>{EDITOR_SIZES.map(n=><option key={n} value={n}>{n} px</option>)}</select></label><label className="edit-font">Theme<select aria-label="Editor theme" value={data.theme} onChange={e=>update({theme:e.currentTarget.value as State['theme']})}><option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option></select></label>{!androidInput&&<button className="secondary editor-zoom-action" type="button" aria-label="Reset editor zoom" onClick={()=>setCodeSize(EDITOR_BASE_SIZE)}>Zoom {editorZoomLabel(data.editor.font)} · Reset</button>}{focused&&<><button className="secondary" disabled={formatStatus==='Formatting…'} onClick={formatDoc}><AlignLeft size={15}/>Format</button><button className="secondary" aria-pressed={focusSymbols} onClick={()=>setFocusSymbols(value=>!value)}>Symbols</button></>}<button className="secondary" onClick={()=>{const code=view.current?.state.doc.toString()??data.draft;void exportFile(programName,code).catch(()=>setFormatStatus('Could not export this file.'));}}><Download size={15}/>Export .cpp</button><button className="secondary" onClick={()=>{const source=view.current?.state.doc.toString()??data.draft;if(source.trim())setImage({kind:'code',filename:programName,source});else setFormatStatus('Add code before making an image.');}}><Image size={15}/>Code image</button><button className="secondary" onClick={()=>{const code=view.current?.state.doc.toString()??data.draft;void shareCodeText(programName,code).then(setFormatStatus,()=>setFormatStatus('Could not share the text. Export the .cpp file instead.'));}}><Copy size={15}/>Code text</button></div>
      {focused&&formatStatus&&<small className="muted" role="status">{formatStatus}</small>}
    </div>{(sourceRejected||data.draft.length>MAX_CODE||storageError)&&<p className="text-limit-notice" role="status">{storageError?'This draft was not saved to this device. Export the source before closing or reloading.':sourceRejected?'That change would exceed the 200,000-character source limit. Your existing code was kept. Paste a shorter section or keep it in a separate file.':'This source is longer than 200,000 characters. The full source is kept, but you cannot make it longer.'}</p>}<div className="editor-surface" ref={holder} style={{'--editor-font-size':`${data.editor.font}px`} as React.CSSProperties}/>{focused&&(focusSymbols||keyboardOpen)&&symbols}<div className="editor-footer" hidden={focused}><span>Ln {pos[0]}, Col {pos[1]}</span>{!androidInput&&<button className="bare zoom-readout editor-zoom-action" type="button" aria-label="Reset editor zoom" title="Reset editor zoom" onClick={()=>setCodeSize(EDITOR_BASE_SIZE)}>{editorZoomLabel(data.editor.font)}</button>}<select className="standard" aria-label="C++ standard" value={standard} disabled={running} onChange={e=>{const next=e.target.value as Standard;selectedStandard.current=next;setStandard(next);if(view.current)forceLinting(view.current);}}>{['c++17','c++20','c++23'].map(x=><option key={x} value={x}>{x.toUpperCase()}</option>)}</select></div></section>
    {issues>0&&<div className="editor-issue-bar"><button type="button" className="bare" onClick={()=>{const v=view.current;if(v)openLintPanel(v);}}>{issues} {issues===1?'code issue':'code issues'} · Review</button></div>}
    {!focused&&symbols}<div className="snippet-bar" hidden={focused}><Link className="secondary" to="/programs"><Folder size={14}/> Files</Link><button className="secondary" aria-expanded={snip} onClick={()=>setSnip(!snip)}>Snippets</button>{snip&&Object.keys(snippets).map(x=><button className="secondary" key={x} onClick={()=>insert(x as keyof typeof snippets)}>{x}</button>)}<button className="secondary" aria-label="Inspect symbol" title="Inspect symbol at cursor" onClick={()=>{const v=view.current;if(v)void inspectAt(v,v.state.selection.main.head);}}><ScanText size={14}/> Inspect</button>{!focused&&<small role="status">{formatStatus}</small>}</div>{!focused&&(symbolStatus||symbol)&&<div className="symbol-panel" role="status">{symbol?<><div><small>{symbol.info.kind}</small> <strong>{symbol.info.name}</strong></div>{symbol.info.signature&&<code>{symbol.info.signature}</code>}{symbol.offset!==undefined&&<button className="secondary" onClick={()=>{const v=view.current;if(v)jump(v,symbol);}}>Go to definition</button>}<button className="bare" onClick={()=>{setSymbol(undefined);setSymbolStatus('');}}>Close</button></>:<p>{symbolStatus}</p>}</div>}</div>
    <div className="editor-side" ref={output} hidden={windowsConsole||focused&&!focusConsole&&!terminalOpen}>
      {!windowsConsole&&(!terminalAsDialog||terminalOpen)&&<TerminalConsole result={result} modal={terminalAsDialog} usePreset={!liveInput} preset={data.input} onPreset={input=>update({input})} onRunPreset={()=>beginRun(true)} onSend={runner.provideInput} onClose={closeTerminal} onStop={stopRun} onError={openErrors}/>}
    {terminalAsDialog&&result?.status==='compile-error'&&<button className="secondary" type="button" onClick={openErrors}>View compile errors</button>}
    <div className="editor-side-footer"><Link className="secondary debug" to={'/debugger?std='+standard.slice(3)}><Bug size={20}/> Debug</Link><p className="editor-hint"><CodeXml size={14}/> Clang · Runs offline</p></div></div></div>
    {windowsConsole&&<p className="native-console-status" role="status">{running?'Running in Windows console…':result?.status==='finished'?'Windows console run complete.':result?.status==='timed-out'?'Windows console timed out.':result?.status==='stopped'?'Windows console stopped.':result?.status==='runtime-error'?(result.diagnostics||'Windows console could not run the program.'):''}</p>}
    <dialog ref={explorerDialog} className="explorer-drawer" aria-labelledby="workspace-heading" onClose={closeWorkspace} onCancel={e=>{e.preventDefault();closeWorkspace();}}>
      <div className="explorer-drawer-head"><h2 id="workspace-heading">{workspaceMode==='create'?'Create Workspace':workspaceMode==='explore'?'Workspace files':'Workspaces'}</h2><button type="button" className="icon-button" aria-label="Close Workspace options" onClick={closeWorkspace}><X size={18}/></button></div>
      {workspaceMode==='files'&&<><p>Keep using the Editor as usual, or organize source files in a workspace.</p><div className="explorer-actions"><button type="button" className="secondary" onClick={()=>{setWorkspaceName('');setWorkspaceNotice('');setWorkspaceMode('create');}}>Create Workspace</button><button type="button" className="secondary" onClick={openWorkspace}>Open Workspace</button><Link className="secondary" to="/programs">My Programs</Link></div></>}
      {workspaceMode==='create'&&<form className="explorer-form" onSubmit={manualCreate}><p>Creates an empty project folder on this device. Your existing drafts stay where they are.</p><label>Workspace name<input autoFocus value={workspaceName} maxLength={80} required onChange={e=>setWorkspaceName(e.currentTarget.value)}/></label><button type="submit" className="primary">Create Workspace</button>{workspaceNotice&&<p role="status">{workspaceNotice}</p>}</form>}
      {workspaceMode==='explore'&&<WorkspaceExplorer key={createdWorkspace} initialFolder={createdWorkspace} data={data} update={update} onOpenFile={closeWorkspace}/>}
    </dialog>
    <dialog ref={errorDialog} className="compile-error-sheet" aria-labelledby="compile-error-title" onCancel={e=>{e.preventDefault();closeErrors();}}>
      <header className="compile-error-heading"><div><div className="eyebrow">Clang · Compile check</div><h2 id="compile-error-title">Compilation failed</h2></div><button className="icon-button" aria-label="Close error sheet" title="Close errors" onClick={closeErrors}><X size={20}/></button></header>
      {result?.status==='compile-error'&&<div className="compile-error-body"><p>{staleDiagnostics?'Your code changed since this run. Run it again for updated line numbers.':'Go straight to the line where Clang found the error.'}</p><div className="short-diagnostics">{shortDiagnostics(result.diagnostics).map((d,i)=>d.line?<div key={i} className="diagnostic-jump-row"><p id={`compile-error-${i}`}><strong>Line {d.line}</strong> {d.message}</p><button type="button" className="editor-diagnostic-action" aria-describedby={`compile-error-${i}`} disabled={staleDiagnostics} onClick={()=>goToDiagnostic(d.line,d.col,true)}>Go to error</button></div>:<p key={i}>{d.message}</p>)}</div><button className="secondary error-toggle" aria-expanded={rawError} onClick={()=>setRawError(!rawError)}>{rawError?'Hide full error':'Show full error'}</button>{rawError&&<pre className="diagnostic">{result.diagnostics}</pre>}</div>}
    </dialog>{image&&<ImageShare spec={image} close={()=>setImage(undefined)}/>}
  </main>;
}
