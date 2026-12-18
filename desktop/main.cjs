'use strict';
const { app, BrowserWindow, session, protocol, net, shell, ipcMain, Menu, dialog } = require('electron');
const { readFile, rm, stat, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const origin = 'cpplab://app';
const root = path.join(__dirname, 'web');
const maintenance=require('./windows-maintenance.cjs');
const maintainWindows=async()=>{
  if(process.platform!=='win32')return {remaining:false};
  const version=require('./package.json').version;
  await maintenance.pruneInstalledAssets(path.join(root,'assets'),path.join(__dirname,'managed-assets.json')).catch(()=>{});
  return maintenance.pruneUpdateStages(path.join(app.getPath('userData'),'verified-updates'),version).catch(()=>({remaining:false}));
};
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.svg':'image/svg+xml', '.wasm':'application/wasm', '.woff2':'font/woff2', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.tar':'application/octet-stream', '.pch':'application/octet-stream' };
const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'";
protocol.registerSchemesAsPrivileged([{ scheme:'cpplab', privileges:{ standard:true, secure:true, supportFetchAPI:true, corsEnabled:true, stream:true } }]);
app.enableSandbox();
function local(url) { try {const parsed=new URL(url);return parsed.protocol==='cpplab:'&&parsed.host==='app'&&!parsed.username&&!parsed.password;} catch{return false;} }
function supportLink(url) { return url==='https://github.com/MrWalbeck/cpp-lab/issues'; }
if(process.platform==='win32'&&process.argv.includes('--cpplab-finish-upgrade')){
 void app.whenReady().then(async()=>{for(let retry=0;retry<20;retry++){const {remaining}=await maintainWindows();if(!remaining)break;await new Promise(resolve=>setTimeout(resolve,1500));}app.exit(0);});
}else if(!app.requestSingleInstanceLock()){
 app.quit();
}else app.whenReady().then(()=>{
 void maintainWindows();
 protocol.handle('cpplab',async request=>{
  if(request.method!=='GET'||!local(request.url))return new Response('Not found',{status:404});
  try{
   const pathname=decodeURIComponent(new URL(request.url).pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname)),rel=path.relative(root,file);
   if(!pathname.startsWith('/')||/[\\\0]/.test(pathname)||rel.startsWith('..')||path.isAbsolute(rel)||!(await stat(file)).isFile())return new Response('Not found',{status:404});
   const result=await net.fetch(pathToFileURL(file).href);
   const headers=new Headers(result.headers);
   headers.set('content-type',types[path.extname(file)]??'application/octet-stream');
   headers.set('Content-Security-Policy',csp);headers.set('X-Content-Type-Options','nosniff');
   return new Response(result.body,{status:result.status,headers});
  }catch{return new Response('Not found',{status:404});}
 });
 const ses=session.defaultSession;
 ses.setPermissionRequestHandler((_wc,permission,callback,details)=>callback(permission==='clipboard-sanitized-write'&&local(details.requestingUrl)));
 ses.setPermissionCheckHandler((_wc,permission,requestingOrigin)=>permission==='clipboard-sanitized-write'&&local(requestingOrigin));
 const windowTheme={dark:{color:'#1f1d1a',symbolColor:'#faf7f2',height:36},light:{color:'#faf7f2',symbolColor:'#252019',height:36}};
 Menu.setApplicationMenu(null);
 const win=new BrowserWindow({ width:1180,height:800,minWidth:500,minHeight:600,title:'Cpp Lab',icon:process.platform==='win32'?path.join(__dirname,'cpp-lab.png'):undefined,backgroundColor:'#1f1d1a',titleBarStyle:'hidden',titleBarOverlay:windowTheme.dark,webPreferences:{ preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true }});
 const mainFrame=event=>event.sender===win.webContents&&event.senderFrame&&event.senderFrame===win.webContents.mainFrame&&local(event.senderFrame.url);
 if(process.platform!=='darwin')ipcMain.on('cpplab:window-theme',(event,theme)=>{
  if(!mainFrame(event)||(theme!=='dark'&&theme!=='light'))return;
  win.setTitleBarOverlay(windowTheme[theme]);
 });
 ipcMain.handle('cpplab:save-source-copy',async(event,name,code)=>{
  const ext=typeof name==='string'&&/\.(cpp|cc|cxx|c|h|hh|hpp|hxx|txt)$/i.exec(name);
  if(!mainFrame(event)||!ext||name.length>80||name[0]==='.'||path.basename(name)!==name||/[\\/<>:"|?*\x00-\x1f]/.test(name)||typeof code!=='string'||code.length>200000)throw new Error('Invalid source file');
  const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'Save a source copy',defaultPath:path.join(app.getPath('documents'),name),filters:[{name:'Source file',extensions:[ext[1].toLowerCase()]}],properties:['showOverwriteConfirmation']});
  if(canceled||!filePath)return false;
  await writeFile(filePath,code,'utf8');return true;
 });
 ipcMain.handle('cpplab:save-project-archive',async(event,name,base64)=>{
  if(!mainFrame(event)||typeof name!=='string'||name.length>84||name[0]==='.'||path.basename(name)!==name||/[\\/<>:"|?*\x00-\x1f]/.test(name)||!name.toLowerCase().endsWith('.zip')||typeof base64!=='string'||base64.length>11184812||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))throw new Error('Invalid project ZIP');
  const bytes=Buffer.from(base64,'base64');
  if(bytes.length<22||bytes.length>8*1024*1024||![0x04034b50,0x06054b50].includes(bytes.readUInt32LE(0))||bytes.readUInt32LE(bytes.length-22)!==0x06054b50)throw new Error('Invalid project ZIP');
  const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'Save project ZIP',defaultPath:path.join(app.getPath('documents'),name),filters:[{name:'ZIP archive',extensions:['zip']}],properties:['showOverwriteConfirmation']});
  if(canceled||!filePath)return false;
  await writeFile(filePath,bytes);return true;
 });
 if(process.platform==='win32'){
  // Only this trusted frame can request a checked update. The main process owns the release URL, key and file path.
  const makeUpdate=()=>{try{const config=require('./update-config.json');return require('./update-runtime.cjs').createUpdateRuntime(config,{workRoot:path.join(app.getPath('userData'),'verified-updates')});}catch{return null;}};
  const update=makeUpdate();let updateBusy=false;
  const withUpdate=action=>async event=>{
   if(!mainFrame(event)||!update)throw Error('Updates are not configured.');
   if(updateBusy)throw Error('An update action is already running.');
   updateBusy=true;try{return await action();}finally{updateBusy=false;}
  };
  ipcMain.handle('cpplab:update-check',withUpdate(()=>update.check()));
  ipcMain.handle('cpplab:update-content',withUpdate(()=>update.content()));
  ipcMain.handle('cpplab:update-download',withUpdate(()=>update.download()));
  ipcMain.handle('cpplab:update-open',withUpdate(()=>update.launch(async version=>{
   if(win.isDestroyed())return false;
   const {response}=await dialog.showMessageBox(win,{type:'warning',title:'Open Cpp Lab Setup?',message:`Run verified Cpp Lab ${version} Setup?`,detail:'Setup may be unsigned and Windows may show a publisher warning. Save any work before proceeding; Cpp Lab will close when Setup opens.',buttons:['Cancel','Open Setup'],defaultId:0,cancelId:0,noLink:true});return response===1&&!win.isDestroyed();
  },async file=>{const error=await shell.openPath(file);if(error)throw Error('Windows could not open Setup.');setTimeout(()=>app.quit(),500);})));
  const {createNativeRunner}=require('./native-runner.cjs');
  const runner=createNativeRunner(process.resourcesPath,app.getPath('temp'));
  const preference=path.join(app.getPath('userData'),'native-cpp-console-choice-v1');
  let ticket,aborted=false,configuring=false;
  const noConsole={available:false,enabled:false,chosen:false};
  const info=async()=>{
   if(!(await runner.consoleAvailable()))return noConsole;
   const saved=await readFile(preference,'utf8').catch(()=> '');
   return {available:true,enabled:saved==='windows\n',chosen:saved==='windows\n'||saved==='isolated\n'};
  };
  const unavailable={status:'unavailable',output:'',diagnostics:''};
  async function choose(enabled){
   if(configuring)return {...await info(),enabled:false};
   configuring=true;
   try{
    const current=await info();if(!current.available)return current;
    if(!enabled){runner.cancel();await writeFile(preference,'isolated\n','utf8');return await info();}
    if(current.enabled)return current;
    const {response}=await dialog.showMessageBox(win,{type:'warning',title:'Use the Windows console?',message:'Only run C++ code you trust.',detail:'The Windows console runs native programs with your Windows account permissions, including access to files and the network. Cpp Lab never runs an opened file automatically. The in-app terminal runs code in isolation. You can change your choice in Settings.',buttons:['Use in-app terminal','Use Windows console'],defaultId:0,cancelId:0,noLink:true});
    if(!win.isDestroyed())await writeFile(preference,response===1?'windows\n':'isolated\n','utf8');
    return await info();
   }finally{configuring=false;}
  }
  ipcMain.handle('cpplab:native-status',event=>mainFrame(event)?info():noConsole);
  ipcMain.handle('cpplab:native-setting',(event,enabled)=>mainFrame(event)&&typeof enabled==='boolean'?choose(enabled):noConsole);
  ipcMain.handle('cpplab:native-prepare',async event=>{
   if(!mainFrame(event))return noConsole;
   const current=await info();return current.available&&!current.chosen?choose(true):current;
  });
  ipcMain.handle('cpplab:native-run',async(event,id,source,input,standard)=>{
   if(!mainFrame(event)||!Number.isSafeInteger(id)||id<=0||ticket!==undefined)return unavailable;
   ticket=id;aborted=false;
   try {if(!(await info()).enabled||aborted||!mainFrame(event))return unavailable;return await runner.run(source,input,standard,r=>{if(!event.sender.isDestroyed())event.sender.send('cpplab:native-running',id,r);},'console');}
   finally {if(ticket===id)ticket=undefined;}
  });
  ipcMain.on('cpplab:native-stop',(event,id)=>{if(mainFrame(event)&&ticket===id){aborted=true;runner.cancel();}});
  win.webContents.on('render-process-gone',()=>runner.cancel());
  win.on('closed',()=>runner.cancel());
  app.on('before-quit',()=>runner.cancel());
 }
 win.webContents.on('will-navigate',(event,url)=>{if(!local(url)){event.preventDefault();if(supportLink(url))void shell.openExternal(url).catch(()=>{});}});
 win.webContents.setWindowOpenHandler(({url})=>{if(supportLink(url))void shell.openExternal(url).catch(()=>{});return {action:'deny'};});
 win.webContents.on('will-attach-webview',event=>event.preventDefault());
 void win.loadURL(origin+'/');
}).catch(error=>{console.error(error);app.exit(1);});
app.on('window-all-closed',()=>app.quit());
