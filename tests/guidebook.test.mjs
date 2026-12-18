import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {spawn} from 'node:child_process';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const port=process.env.CPP_LAB_GUIDE_PORT??'4501';
const origin=`http://127.0.0.1:${port}`;
let browser, server;
before(async()=>{
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',port,'--strictPort'],{stdio:'inherit'});
 for(let i=0;i<80;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
});
after(async()=>{await browser?.close();server?.kill();});
const editor=page=>page.getByRole('textbox',{name:'C++ source code'});
const shot=async(page,name)=>{if(process.env.SCREENSHOT_DIR){await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/${name}.png`});}};
const start=async page=>{await page.addInitScript(()=>localStorage.setItem('cpp-lab:update-automatic','off'));await page.goto(origin);await page.getByLabel('What should we call you?').fill('Course QA');await page.getByRole('button',{name:'Enter your lab'}).click();await page.getByRole('heading',{name:'Your lab'}).waitFor();};
const states=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('cpp-lab:v1')));

test('phone guidebook works offline, finds syntax, runs editor copy with input and preserves the original and modified example',async()=>{
 const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true});const external=[],errors=[];
 await context.route('**/*',route=>{const u=new URL(route.request().url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin){external.push(u.origin);return route.abort();}return route.continue();});
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
 try{
  await start(page);await page.getByRole('navigation').getByRole('link',{name:'Editor'}).click();await editor(page).waitFor();await editor(page).press('Control+End');await page.keyboard.insertText('\n// Keep this draft');await editor(page).getByText('// Keep this draft',{exact:true}).waitFor();
  await page.getByRole('navigation').getByRole('link',{name:'Learn'}).click();await page.getByRole('link',{name:/^Guidebook/}).click();await page.getByRole('heading',{name:'Guidebook',exact:true}).waitFor();await page.getByText('26 entries',{exact:true}).waitFor();await shot(page,'Cpp-Lab-Guidebook-Phone');
  await page.getByRole('searchbox',{name:'Search syntax'}).fill('whole line');await page.getByText('1 entry',{exact:true}).waitFor();
  await page.getByRole('link',{name:/Read a whole line/}).click();await page.getByRole('heading',{name:'Read a whole line'}).waitFor();
  await page.getByRole('link',{name:'Back to guidebook'}).click();await page.getByRole('searchbox',{name:'Search syntax'}).waitFor();assert.equal(await page.getByRole('searchbox',{name:'Search syntax'}).inputValue(),'whole line');
  await page.getByRole('link',{name:/Read a whole line/}).click();await page.getByRole('heading',{name:'Sample input'}).waitFor();await page.getByRole('heading',{name:'Expected output'}).waitFor();assert.equal(await page.getByLabel('Example source code').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);await shot(page,'Cpp-Lab-Guidebook-Example');
  const open=page.getByRole('button',{name:'Try in editor'});await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await open.scrollIntoViewIfNeeded();await shot(page,'Cpp-Lab-Guidebook-Run');
  await open.click();await editor(page).waitFor();assert.match(await editor(page).innerText(),/getline\(cin, name\)/);await page.getByText('guide-getline.cpp · Saved',{exact:true}).waitFor();
  assert.equal(await page.getByRole('dialog',{name:'Program terminal'}).count(),0,'navigation does not run code');
  await page.getByRole('button',{name:'Run',exact:true}).click();const terminal=page.getByRole('dialog',{name:'Program terminal'}),input=terminal.getByRole('textbox',{name:'Program input'});await input.waitFor({timeout:25000});
  if(await input.evaluate(el=>el.tagName)==='TEXTAREA'){assert.equal(await input.inputValue(),'Ada Lovelace');await terminal.getByRole('button',{name:'Run with this input'}).click();}else{await input.fill('Ada Lovelace');await input.press('Enter');}
  await terminal.getByText(/Hello, Ada Lovelace!/).waitFor({timeout:23000});await terminal.getByRole('button',{name:'Return to editor',exact:true}).click();
  const example=(await states(page)).programs.find(p=>p.name==='guide-getline.cpp');assert.ok(example);
  await page.goto(origin+'/#/guidebook/getline');await open.click();await editor(page).waitFor();let storage=await states(page);assert.equal(storage.activeProgramId,example.id);assert.equal(storage.programs.length,2);
  await editor(page).press('Control+End');await page.keyboard.insertText('\n// Keep my example edit');await editor(page).getByText('// Keep my example edit',{exact:true}).waitFor();
  await page.goto(origin+'/#/guidebook/getline');await open.click();await editor(page).waitFor();await page.getByText('guide-getline 2.cpp · Saved',{exact:true}).waitFor();
  storage=await states(page);assert.equal(storage.programs.length,3);assert.match(storage.programs.find(p=>p.name==='main.cpp').code,/Keep this draft/);assert.match(storage.programs.find(p=>p.id===example.id).code,/Keep my example edit/);assert.doesNotMatch(await editor(page).innerText(),/Keep my example edit/);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 }finally{await context.close();}
});

test('narrow light-theme guidebook filters, links from reference and global search, and shows errors as corrected examples',async()=>{
 const page=await browser.newPage({viewport:{width:320,height:760},isMobile:true,hasTouch:true});
 try{
  await start(page);await page.goto(origin+'/#/settings');await page.getByLabel('Theme',{exact:true}).selectOption('light');await page.getByLabel('Reading text size').selectOption('extra-large');
  await page.goto(origin+'/#/reference');await page.getByRole('link',{name:'Open the syntax guidebook'}).click();await page.getByRole('heading',{name:'Guidebook',exact:true}).waitFor();
  await page.getByLabel('Topic',{exact:true}).selectOption('Common errors');await page.getByText('5 entries',{exact:true}).waitFor();
  await page.getByRole('searchbox',{name:'Search syntax'}).fill('word-not-found');await page.getByText(/No matching syntax/).waitFor();await page.getByRole('button',{name:'Clear filters'}).click();await page.getByText('26 entries',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.goto(origin+'/#/search');await page.getByRole('textbox',{name:'Search the lab'}).fill('missing semicolon');await page.getByRole('link',{name:/Fix a missing semicolon Guidebook/}).click();await page.getByRole('heading',{name:'Working example'}).waitFor();
  assert.match(await page.getByLabel('Example source code').innerText(),/int number = 4;/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await shot(page,'Cpp-Lab-Guidebook-Common-Error-Light');
 }finally{await page.close();}
});
