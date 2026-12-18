import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const port=process.env.CPP_LAB_PERSIST_PORT??'4699';
const origin=`http://127.0.0.1:${port}`,key='cpp-lab:v1';
let server,browser;
before(async()=>{
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',port,'--strictPort'],{stdio:'inherit'});
 for(let i=0;i<80;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
});
after(async()=>{await browser?.close();server?.kill();});
async function open(isAndroid=false){
 const page=await browser.newPage({viewport:{width:isAndroid?393:1160,height:852},isMobile:isAndroid,hasTouch:isAndroid,acceptDownloads:true});
 if(isAndroid)await page.addInitScript(()=>{window.CapacitorCustomPlatform={name:'android'};});
 await page.route('**/*',r=>!r.request().url().startsWith(origin)||/compile\.worker-/.test(r.request().url())?r.abort():r.continue());
 await page.goto(origin);await page.getByLabel('What should we call you?').fill('QA Workspace');await page.getByRole('button',{name:'Enter your lab'}).click();await page.getByRole('heading',{name:'Your lab'}).waitFor();return page;
}
async function shot(page,name){const dir=process.env.SCREENSHOT_DIR;if(dir){await mkdir(dir,{recursive:true});await page.screenshot({path:`${dir}/${name}.png`});}}
const state=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const codeText=(last,n)=>{const start='// '+('x'.repeat(700)+'\n// ').repeat(280);return start+'x'.repeat(n-start.length-last.length-1)+'\n'+last;};
const replaceSource=async(page,code,text)=>{await code.focus();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);};
test('a rejected large editor paste keeps the previous code and is announced on Android-style and desktop layouts',async()=>{
 for(const android of [true,false]){const page=await open(android);try{
  await page.goto(origin+'/#/editor');const code=page.getByRole('textbox',{name:'C++ source code'});await code.waitFor();
  const seed='int main() { return 42; } // preserve this draft';
  await replaceSource(page,code,seed);
  assert.equal((await state(page)).draft,seed);
  await replaceSource(page,code,codeText('// REJECTED',211265));
  await page.getByRole('status').getByText(/200,000-character source limit/).waitFor();
  assert.equal((await state(page)).draft,seed);
  await shot(page,android?'V014-Android-Source-Limit':'V014-Desktop-Source-Limit');
  await page.reload();await code.waitFor();assert.equal((await state(page)).draft,seed);
  const exact=codeText('// AT LIMIT',200000);
  await replaceSource(page,code,exact);assert.equal((await state(page)).draft,exact);
  await page.reload();await code.waitFor();assert.equal((await state(page)).draft,exact);
 }finally{await page.close();}}
});
test('legacy long source and hidden lesson notes stay intact through reopen and export/restore',async()=>{
 const page=await open();try{
  const legacyNote='QA_HIDDEN_LESSON_NOTE '+('Review construction and assignment. '.repeat(450))+'COPY_END';
  const legacySource=codeText('// LEGACY TAIL KEEP',211265);
  await page.addInitScript(({key,legacyNote,legacySource})=>{if(sessionStorage.getItem('seed-legacy'))return;sessionStorage.setItem('seed-legacy','1');const data=JSON.parse(localStorage.getItem(key));data.notes.structure=legacyNote;data.draft=legacySource;data.programs[0].code=legacySource;localStorage.setItem(key,JSON.stringify(data));},{key,legacyNote,legacySource});
  await page.goto(origin+'/#/lesson/structure');await page.reload();await page.getByRole('tab',{name:'Concept'}).waitFor();
  assert.equal(await page.getByLabel('My notes').count(),0);
  assert.equal((await state(page)).notes.structure,legacyNote);
  assert.equal((await state(page)).programs[0].code,legacySource);
  await page.goto(origin+'/#/notes');await page.getByRole('button',{name:'Personal notes'}).waitFor();assert.equal(await page.getByRole('button',{name:'Lesson notes'}).count(),0);
  await page.goto(origin+'/#/search');await page.getByRole('textbox',{name:'Search the lab'}).fill('QA_HIDDEN_LESSON_NOTE');await page.getByRole('heading',{name:'No matches'}).waitFor();
  await page.goto(origin+'/#/editor');await page.getByText(/The full source is kept/).waitFor();
  await page.goto(origin+'/#/backup');const exported=page.waitForEvent('download');await page.getByRole('button',{name:'Export backup'}).click();const file=await(await exported).path();
  const backup=JSON.parse(await readFile(file,'utf8'));assert.equal(backup.data.notes.structure,legacyNote);assert.equal(backup.data.programs[0].code,legacySource);
  await page.locator('input[type=file]').setInputFiles(file);await page.getByRole('heading',{name:'Confirm restore'}).waitFor();await page.getByRole('button',{name:'Restore this backup'}).click();await page.getByRole('heading',{name:'Profile',exact:true}).waitFor();
  assert.equal((await state(page)).notes.structure,legacyNote);assert.equal((await state(page)).draft,legacySource);
 }finally{await page.close();}
});
