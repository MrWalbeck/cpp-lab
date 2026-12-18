import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const port=process.env.CPP_LAB_WIN_UI_PORT??'4462';
const origin=`http://127.0.0.1:${port}`;
let browser, server;
before(async()=>{
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',port,'--strictPort'],{stdio:'inherit'});
 for(let i=0;i<80;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
});
after(async()=>{await browser?.close();server?.kill();});
const editor=page=>page.getByRole('textbox',{name:'C++ source code'});
const run=page=>page.getByRole('button',{name:'Run',exact:true});
const edit=async page=>{await page.goto(origin+'/#/editor');await editor(page).waitFor();};
const fake=async (page,config)=>{
 await page.addInitScript(config=>{
  localStorage.setItem('cpp-lab:update-automatic','off');
  let enabled=config.initial==='enabled',chosen=config.initial!=='unset',mode=config.mode,active;
  const listeners=new Set();const calls=[];
  const flags=()=>({available:true,enabled,chosen});
  const result=(status,extra={})=>({status,output:'',diagnostics:'',...extra});
  window.winPreviewQA={calls,setMode(value){mode=value;},finish(){active?.resolve(result('finished',{engine:'windows-console',exitCode:0,compileMs:151,cpuMs:12}));active=undefined;}};
  window.cppLabNative={
    status:async()=>flags(),
    setting:async value=>{calls.push(['setting',value]);enabled=value;chosen=true;return flags();},
    prepare:async()=>{calls.push(['prepare']);if(!chosen){chosen=true;enabled=config.firstDecision==='yes';}return flags();},
    onRunning:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},
    run:async(id,source,input,standard)=>{
      calls.push(['run',id,source,input,standard]);
      if(mode==='unavailable')return result('unavailable');
      listeners.forEach(fn=>fn(id,result('running',{engine:'windows-console',compileMs:151})));
      if(mode==='unknown')throw new Error('closed runner transport');
      return new Promise(resolve=>{active={id,resolve};});
    },
    stop:id=>{calls.push(['stop',id]);if(active?.id===id){active.resolve(result('stopped'));active=undefined;}},
  };
 },config);
 await page.goto(origin);await page.getByLabel('What should we call you?').fill('Desktop QA');await page.getByRole('button',{name:'Enter your lab'}).click();await page.getByRole('heading',{name:'Your lab'}).waitFor();
};
const calls=page=>page.evaluate(()=>window.winPreviewQA.calls);
const completeIsolated=async page=>{
 const input=page.getByRole('textbox',{name:'Program input'});await input.waitFor({timeout:20000});await input.fill('5');if(await input.evaluate(e=>e.tagName==='TEXTAREA'))await page.getByRole('button',{name:'Run with this input'}).click();else await input.press('Enter');
 await page.getByText('Sum = 15',{exact:true}).waitFor({timeout:18000});
 await page.getByText('Run complete',{exact:true}).waitFor({timeout:12000});
};

test('renderer chooses the native console after consent, can finish and Stop, and honors the in-app setting',async()=>{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 try{
  await fake(page,{initial:'unset',firstDecision:'yes',mode:'normal'});
  await page.goto(origin+'/#/settings');const choice=page.getByLabel('Run programs in');await choice.waitFor();assert.equal(await choice.inputValue(),'ask');
  await edit(page);await page.getByLabel('C++ standard').selectOption('c++23');await run(page).click();
  await page.getByText('Running in Windows console…',{exact:true}).waitFor();assert.equal(await page.locator('.program-terminal').count(),0);
  const record=(await calls(page)).find(c=>c[0]==='run');assert.match(record[2],/int main\(/);assert.equal(record[3],'');assert.equal(record[4],'c++23');assert.equal(await page.getByRole('textbox',{name:'Program input'}).count(),0);
  if(process.env.SCREENSHOT_DIR){await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/Cpp-Lab-Windows-Renderer-Mocked-Running.png`});}
  await page.evaluate(()=>window.winPreviewQA.finish());await page.getByText('Windows console run complete.',{exact:true}).waitFor();assert.equal(await page.locator('.program-terminal').count(),0);
  await run(page).click();await page.getByText('Running in Windows console…',{exact:true}).waitFor();assert.equal(await page.locator('.program-terminal').count(),0);
  await page.getByRole('button',{name:'Stop',exact:true}).first().click();await page.getByText('Windows console stopped.',{exact:true}).waitFor();assert.equal((await calls(page)).filter(c=>c[0]==='stop').length,1);
  await page.goto(origin+'/#/settings');await choice.selectOption('in-app');await page.getByText(/The in-app terminal runs offline in isolation/).waitFor();assert.equal(await choice.inputValue(),'in-app');
  await edit(page);await run(page).click();await completeIsolated(page);assert.equal((await calls(page)).filter(c=>c[0]==='run').length,2);
 }finally{await page.close();}
});

test('renderer uses WASM on first-use decline or proven unavailable, without retrying an uncertain native run',async()=>{
 const decline=await browser.newPage({viewport:{width:1200,height:800}}),page=await browser.newPage({viewport:{width:1200,height:800}});
 decline.setDefaultTimeout(18000);page.setDefaultTimeout(18000);
 try{
  await fake(decline,{initial:'unset',firstDecision:'no',mode:'normal'});await edit(decline);await run(decline).click();await completeIsolated(decline);assert.deepEqual(await calls(decline),[['prepare']]);await decline.close();
  await fake(page,{initial:'enabled',mode:'unavailable'});await edit(page);await run(page).click();await completeIsolated(page);assert.equal((await calls(page)).filter(c=>c[0]==='run').length,1);
  await page.evaluate(()=>window.winPreviewQA.setMode('unknown'));await run(page).click();await page.getByText('The Windows runner stopped unexpectedly.',{exact:true}).waitFor();
  assert.equal(await page.getByText('Sum = 15',{exact:true}).count(),0);
  assert.equal(await page.getByRole('textbox',{name:'Program input'}).count(),0);
 }finally{await decline.close();await page.close();}
});
