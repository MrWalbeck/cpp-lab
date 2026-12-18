import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';

// Exercise the shipped host and preload code, with Electron and the native runner stood in.
const root=path.resolve('desktop');
const requireReal=createRequire(import.meta.url);
const mainSource=await readFile(path.join(root,'main.cjs'),'utf8');
const preloadSource=await readFile(path.join(root,'preload.cjs'),'utf8');
const enabled={available:true,enabled:true,chosen:true};
const isolated={available:true,enabled:false,chosen:true};
const unset={available:true,enabled:false,chosen:false};
const missing={available:false,enabled:false,chosen:false};
const unavailable={status:'unavailable',output:'',diagnostics:''};
const stopped={status:'stopped',output:'',diagnostics:''};
const state=res=>JSON.parse(JSON.stringify(res));
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};

async function createHost(dir,platform='win32'){
 const log={choices:[],saves:[],runs:[],canceled:0,exposed:[],sent:[]};
 const app=new EventEmitter();
 app.enableSandbox=()=>{log.sandbox=true;};
 app.whenReady=async()=>{};
 app.requestSingleInstanceLock=()=>{log.instanceLocked=true;return true;};
 app.getPath=()=>dir;
 app.quit=()=>{};
 app.exit=code=>assert.fail(`unexpected exit ${code}`);
 const ipcMain=new EventEmitter();
 const registered=new Map();ipcMain.handle=(name,handler)=>registered.set(name,handler);
 const events=new EventEmitter();
 const choiceQueue=[],saveQueue=[];
 let pending,window,avail=true,waitStatus;
 const runner={consoleAvailable:()=>waitStatus?.promise??Promise.resolve(avail),cancel(){log.canceled++;pending?.resolve(stopped);},run(source,input,standard,notify,mode){log.runs.push({source,input,standard,mode});notify({status:'running',engine:'windows-console'});pending=deferred();return pending.promise;}};
 const winReady=deferred();
 function BrowserWindow(options){
  window=new EventEmitter();
  window.webContents=new EventEmitter();
  window.webContents.mainFrame={url:'cpplab://app/#/editor'};
  window.webContents.isDestroyed=window.isDestroyed=()=>false;
  window.webContents.send=(name,...args)=>{log.sent.push(name);events.emit(name,{},...args);};
  window.webContents.setWindowOpenHandler=fn=>{log.handleOpen=fn;};
  window.loadURL=async()=>winReady.resolve();
  window.setTitleBarOverlay=()=>{};
  log.options=options;
  return window;
 }
 const electron={app,BrowserWindow,ipcMain,session:{defaultSession:{setPermissionRequestHandler(){},setPermissionCheckHandler(){}}},protocol:{registerSchemesAsPrivileged(){},handle(){}},Menu:{setApplicationMenu(){}},dialog:{async showSaveDialog(_win,options){log.saves.push(options);assert.ok(saveQueue.length,'unplanned save');return saveQueue.shift();},async showMessageBox(_win,options){log.choices.push(options);assert.ok(choiceQueue.length,'unplanned question');return {response:await choiceQueue.shift()};}}};
 const runtime={platform,resourcesPath:root,isMainFrame:true,argv:[]};
 vm.runInNewContext(mainSource,{require:name=>{
  if(name==='electron')return electron;
  if(name==='./native-runner.cjs')return {createNativeRunner:()=>runner};
  if(name==='node:fs/promises')return {readFile,writeFile,rm,stat};
  if(name==='./windows-maintenance.cjs'||name==='./package.json')return requireReal(path.join(root,name));
  if(name==='./update-config.json')throw Error('Release configuration is absent in this consent test.');
  if(name==='node:path')return path;
  if(name==='node:url')return {};
  assert.fail(`unexpected import ${name}`);
 },__dirname:root,process:runtime,URL,Buffer,console});
 await winReady.promise;
 const origin=()=>({sender:window.webContents,senderFrame:window.webContents.mainFrame});
 const bridgeAPI={};
 const invoke=(name,event,...args)=>registered.get(name)(event,...args);
 const renderer={invoke:(name,...args)=>invoke(name,origin(),...args),send:(name,...args)=>ipcMain.emit(name,origin(),...args),on:events.on.bind(events),removeListener:events.removeListener.bind(events)};
 const bridge={exposeInMainWorld:(name,api)=>{bridgeAPI[name]=api;log.exposed.push(name);}};
 const emulatePreload=(isMainFrame)=>vm.runInNewContext(preloadSource,{require:()=>({contextBridge:bridge,ipcRenderer:renderer}),process:{...runtime,isMainFrame},window:{addEventListener(){}},console});
 emulatePreload(true);
 return {log,origin,window,app,runner,registered,invoke,bridgeAPI,ipcMain,events,emulatePreload,
   save(value){saveQueue.push(value);},answer(value){choiceQueue.push(value);},complete(value){pending.resolve(value);pending=undefined;},
   setAvailability(value){avail=value;},pauseStatus(){waitStatus=deferred();return value=>{waitStatus.resolve(value);waitStatus=undefined;};}};
}

await test('Windows host and preload require informed first-use choice, remember it, and do not accept the legacy preference',async()=>{
 const user=await mkdtemp(path.join(tmpdir(),'cpplab-win-ipc-'));
 try{
  await writeFile(path.join(user,'native-cpp-opt-in'),'enabled\n');
  const h=await createHost(user),api=h.bridgeAPI.cppLabNative;
  assert.equal(h.log.sandbox,true);assert.equal(h.log.instanceLocked,true);assert.equal(h.log.options.webPreferences.sandbox,true);assert.equal(h.log.options.webPreferences.contextIsolation,true);
  assert.deepEqual(state(await api.status()),unset);
  assert.deepEqual(state(await api.run(1,'int main(){}','','c++17')),unavailable);assert.equal(h.log.runs.length,0);
  h.answer(0);assert.deepEqual(state(await api.prepare()),isolated);
  assert.equal(h.log.choices.length,1);const prompt=state(h.log.choices[0]);
  assert.equal(prompt.cancelId,0);assert.equal(prompt.defaultId,0);assert.deepEqual(prompt.buttons,['Use in-app terminal','Use Windows console']);assert.match(prompt.detail,/Windows account permissions.*files and the network/);
  assert.equal(await readFile(path.join(user,'native-cpp-console-choice-v1'),'utf8'),'isolated\n');
  assert.deepEqual(state(await api.prepare()),isolated);assert.equal(h.log.choices.length,1);
  h.answer(1);assert.deepEqual(state(await api.setting(true)),enabled);
  assert.equal(await readFile(path.join(user,'native-cpp-console-choice-v1'),'utf8'),'windows\n');
  const after=await createHost(user),reopened=after.bridgeAPI.cppLabNative;
  assert.deepEqual(state(await reopened.prepare()),enabled);assert.equal(after.log.choices.length,0);
  h.log.exposed.length=0;h.emulatePreload(false);assert.deepEqual(h.log.exposed,[]);
  h.setAvailability(false);assert.deepEqual(state(await api.prepare()),missing);
  const linux=await createHost(user,'linux');assert.equal(linux.bridgeAPI.cppLabNative,undefined);assert.equal(linux.registered.has('cpplab:native-run'),false);
 }finally{await rm(user,{recursive:true,force:true});}
});

await test('Windows host run path takes one request, targets its ticket, allows Stop and opt-out, drops a canceled handshake',async()=>{
 const user=await mkdtemp(path.join(tmpdir(),'cpplab-win-ipc-'));
 try{
  const h=await createHost(user),api=h.bridgeAPI.cppLabNative,source='int main(){return 0;}';
  h.answer(1);await api.setting(true);
  const event=deferred();
  const detach=api.onRunning((id,result)=>event.resolve([id,result]));
  const first=api.run(5,source,'','c++20');
  assert.deepEqual(state(await event.promise),[5,{status:'running',engine:'windows-console'}]);
  assert.deepEqual(h.log.runs,[{source,input:'',standard:'c++20',mode:'console'}]);
  assert.deepEqual(state(await api.run(6,source,'','c++23')),unavailable);
  api.stop(6);assert.equal(h.log.canceled,0);
  api.stop(5);assert.deepEqual(state(await first),stopped);assert.equal(h.log.canceled,1);
  detach();assert.equal(h.events.listenerCount('cpplab:native-running'),0);
  const untrusted={...h.origin(),senderFrame:{url:'cpplab://app/#/editor'}};
  assert.deepEqual(state(await h.invoke('cpplab:native-prepare',untrusted)),missing);
  const original=h.window.webContents.mainFrame.url;h.window.webContents.mainFrame.url='https://example.invalid/';
  assert.deepEqual(state(await api.run(10,source,'','c++17')),unavailable);h.window.webContents.mainFrame.url=original;
  const resume=h.pauseStatus();const canceled=api.run(11,source,'','c++17');api.stop(11);resume(true);
  assert.deepEqual(state(await canceled),unavailable);assert.equal(h.log.runs.length,1);
  assert.deepEqual(state(await api.setting(false)),isolated);
  assert.deepEqual(state(await api.run(12,source,'','c++17')),unavailable);assert.equal(h.log.runs.length,1);
 }finally{await rm(user,{recursive:true,force:true});}
});


await test('Project ZIP Save As only writes exact bytes to the chosen path; Cancel and non-main callers write nothing',async()=>{
 const user=await mkdtemp(path.join(tmpdir(),'cpplab-archive-ipc-'));
 try{
  const h=await createHost(user),api=h.bridgeAPI.cppLabFiles,zip=Buffer.alloc(22);zip.writeUInt32LE(0x06054b50);const blob=zip.toString('base64');
  h.save({canceled:true});assert.equal(await api.saveArchive('Practice.zip',blob),false);await assert.rejects(stat(path.join(user,'Practice.zip')),e=>e.code==='ENOENT');
  const target=path.join(user,'Chosen copy.zip');h.save({canceled:false,filePath:target});assert.equal(await api.saveArchive('Practice.zip',blob),true);assert.deepEqual(await readFile(target),zip);assert.equal(h.log.saves.at(-1).defaultPath,path.join(user,'Practice.zip'));
  await assert.rejects(api.saveArchive('../Practice.zip',blob),/Invalid project ZIP/);
  await assert.rejects(api.saveArchive('Practice.zip',Buffer.from('not a ZIP').toString('base64')),/Invalid project ZIP/);
  await assert.rejects(h.invoke('cpplab:save-project-archive',{...h.origin(),senderFrame:{url:'cpplab://app/#/editor'}},'Practice.zip',blob),/Invalid project ZIP/);
  assert.equal(h.log.saves.length,2);
 }finally{await rm(user,{recursive:true,force:true});}
});
