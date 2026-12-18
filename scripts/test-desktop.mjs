// Linux validation of the desktop shell shared with the Windows package. Not a Windows test.
import {spawn,execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const debug='http://127.0.0.1:9226';
const profile=await mkdtemp(join(tmpdir(),'cpp-lab-desktop-'));
const launch='.desktop-cache/Cpp-Lab-linux-x64/electron';
const xDisplay=':112',xAuth=join(profile,'xauth');
const proc=spawn('xvfb-run',['-n','112','-f',xAuth,'-s','-screen 0 2560x1440x24',launch,'--no-sandbox','--remote-debugging-port=9226',`--user-data-dir=${profile}`],{detached:true,stdio:['ignore','ignore','pipe']});
let logs='', chrom;
proc.stderr.on('data',b=>logs=(logs+b.toString()).slice(-16000));
try{
 const sample=join(profile,'Folder QA');await mkdir(sample);await writeFile(join(sample,'basics.hpp'),'constexpr int example = 9;\n');
 for(let i=0;i<100;i++){try{if((await fetch(debug+'/json/version')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 chrom=await chromium.connectOverCDP(debug,{timeout:6000});
 const windowId=()=>execFileSync('xdotool',['search','--onlyvisible','--name','^Cpp Lab$'],{encoding:'utf8',env:{...process.env,DISPLAY:xDisplay,XAUTHORITY:xAuth}}).trim().split('\n').at(-1);
 const xdo=(...args)=>execFileSync('xdotool',args,{env:{...process.env,DISPLAY:xDisplay,XAUTHORITY:xAuth}});
 const cap=name=>{if(!process.env.SCREENSHOT_DIR)return;const id=windowId();execFileSync('/usr/bin/import',['-window',id,join(process.env.SCREENSHOT_DIR,`Cpp-Lab-Desktop-${name}-Linux-QA.png`)],{env:{...process.env,DISPLAY:xDisplay,XAUTHORITY:xAuth}});};
 const ctx=chrom.contexts()[0],page=ctx.pages()[0]??await ctx.waitForEvent('page');
 const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
 const runExample=async()=>{
  const output=page.getByRole('log',{name:'Terminal transcript'});
  await page.getByRole('button',{name:'Run',exact:true}).click();
  const input=page.getByRole('textbox',{name:'Program input',exact:true});
  await input.waitFor({timeout:23000});await input.fill('5');
  if(await input.evaluate(e=>e.tagName==='TEXTAREA'))await page.getByRole('button',{name:'Run with this input'}).click();else await input.press('Enter');
  await page.getByText('Run complete',{exact:true}).waitFor({timeout:20000});
  assert.match(await output.innerText(),/Sum = 15/);
  assert.equal(await output.evaluate(el=>getComputedStyle(el).color),'rgb(230, 230, 230)');
 };
 assert.ok(page.url().startsWith('cpplab://app/'));await page.getByLabel('What should we call you?').fill('Desktop QA');await page.getByRole('button',{name:'Enter your lab'}).click();await page.getByRole('heading',{name:'Your lab'}).waitFor();
 await page.locator('.desktop-titlebar').waitFor();await page.evaluate(()=>document.fonts.ready);cap('Home-Dark');
 const outline=page.getByRole('region',{name:'Course outline'});await outline.getByRole('link').nth(3).click();await page.getByRole('heading',{name:'Learn C++'}).waitFor();assert.equal(await page.getByLabel('Browse chapters').inputValue(),'4');
 await page.getByRole('navigation').getByRole('link',{name:'Editor',exact:true}).click();const code=page.getByRole('textbox',{name:'C++ source code'});await code.waitFor();const fileRail=page.getByRole('complementary',{name:'Workspace files'});await fileRail.getByRole('button',{name:'Open folder'}).waitFor();assert.equal(await fileRail.getByRole('button',{name:'main.cpp'}).getAttribute('aria-current'),'true');assert.ok(await page.evaluate(()=>{const f=document.querySelector('.desktop-files').getBoundingClientRect(),e=document.querySelector('.editor-card').getBoundingClientRect(),c=document.querySelector('.editor-side').getBoundingClientRect();return f.right<e.left&&e.right<c.left&&e.top>=36;}));assert.ok(await page.evaluate(()=>navigator.windowControlsOverlay?.visible));await runExample();cap('Editor-Dark');
 await code.press('Control+End');await page.keyboard.insertText('\n// saved locally');await page.reload();await code.waitFor();assert.match(await code.innerText(),/saved locally/);
 await page.goto('cpplab://app/#/settings');await page.getByLabel('Theme',{exact:true}).selectOption('light');await page.goto('cpplab://app/#/editor');await code.waitFor();await page.evaluate(()=>document.fonts.ready);await runExample();cap('Editor-Light');
 await page.locator('.desktop-files input[webkitdirectory]').setInputFiles(sample);const picks=page.getByRole('region',{name:'Files in selected folder'});await picks.getByRole('button',{name:'Folder QA/basics.hpp'}).click();await code.getByText(/constexpr int example = 9/).waitFor();await fileRail.getByRole('button',{name:'main.cpp'}).click();await code.getByText(/saved locally/).waitFor();
 if(process.env.FULL_SIZE&&process.env.SCREENSHOT_DIR){
  await page.goto('cpplab://app/#/settings');await page.getByLabel('Theme',{exact:true}).selectOption('dark');
  for(const [w,h] of [[1280,800],[1920,1080],[2560,1440]]){
   const id=windowId();xdo('windowmove',id,'0','0');xdo('windowsize','--sync',id,String(w),String(h));
   await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[w,h]);
   await page.goto('cpplab://app/#/');await outline.waitFor();await page.evaluate(()=>document.fonts.ready);
   assert.ok((await page.locator('.lab-home').boundingBox()).width<=1400);cap(`Home-Dark-${w}x${h}`);
   await page.goto('cpplab://app/#/editor');await code.waitFor();await runExample();
   assert.ok((await page.locator('.editor-shell').boundingBox()).width<=2060);cap(`Editor-Dark-${w}x${h}`);
   await page.getByRole('button',{name:'Enter full-screen editor'}).click();await page.getByRole('button',{name:'Exit full-screen editor'}).waitFor();await runExample();cap(`Focus-Dark-${w}x${h}`);
   await page.goto('cpplab://app/#/settings');await page.getByLabel('Theme',{exact:true}).selectOption('light');await page.goto('cpplab://app/#/editor');await code.waitFor();
   await runExample();cap(`Editor-Light-${w}x${h}`);
   await page.getByRole('button',{name:'Enter full-screen editor'}).click();await runExample();cap(`Focus-Light-${w}x${h}`);
   await page.goto('cpplab://app/#/settings');await page.getByLabel('Theme',{exact:true}).selectOption('dark');
  }
 }
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);console.log('Desktop shell: local onboarding, offline Clang, stdlib, execution draft persistence and folder selection passed. Linux Electron only.');
}finally{await chrom?.close().catch(()=>{});try{process.kill(-proc.pid,'SIGTERM');}catch{}await new Promise(r=>setTimeout(r,600));await rm(profile,{force:true,recursive:true,maxRetries:2});}
