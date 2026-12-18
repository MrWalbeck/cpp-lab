/* Test the actual staged Windows app using CDP. The caller launches the private app profile. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';
const browser=await chromium.connectOverCDP(process.env.CPP_LAB_CDP_URL??'http://127.0.0.1:9336',{timeout:12000});
const ctx=browser.contexts()[0],page=ctx.pages().find(p=>p.url().startsWith('cpplab://'))??await ctx.waitForEvent('page');
const req=[];page.on('request',r=>{if(/^https?:/.test(r.url()))req.push(r.url());});
const screenshot=async name=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/Cpp-Lab-Windows-${name}-Wine-QA.png`});};
try {
 await page.getByLabel('What should we call you?').fill('Windows QA');await page.getByRole('button',{name:'Enter your lab'}).click();
 const read=()=>page.evaluate(()=>window.cppLabNative.status());
 assert.deepEqual(await read(),{available:true,enabled:false});
 await page.goto('cpplab://app/#/settings');await page.getByRole('heading',{name:'Windows compiler'}).waitFor();await page.getByRole('heading',{name:'Windows compiler'}).scrollIntoViewIfNeeded();await screenshot('Compiler-Settings');
 const toggle=page.getByRole('checkbox',{name:/Use native Clang in the editor/});
 await toggle.click({noWaitAfter:true});
 const win=execFileSync('xdotool',['search','--sync','--onlyvisible','--name','Enable native C'],{encoding:'utf8',timeout:6000}).trim().split('\n').at(-1);
 if(process.env.SCREENSHOT_DIR)execFileSync('import',['-window',win,`${process.env.SCREENSHOT_DIR}/Cpp-Lab-Windows-Native-Permission-Wine-QA.png`]);
 const confirm=()=>execFileSync('xdotool',['windowfocus','--sync',win,'key','Right','Return']);
 confirm();
 await page.waitForFunction(async()=> (await window.cppLabNative.status()).enabled,undefined,{timeout:8000});
 assert.deepEqual(await read(),{available:true,enabled:true});
 await page.goto('cpplab://app/#/editor');const code=page.getByRole('textbox',{name:'C++ source code'});await code.waitFor();
 await page.getByLabel('PROGRAM INPUT').fill('5');await page.getByRole('button',{name:'Run',exact:true}).click();await page.getByText('Sum = 15',{exact:true}).waitFor({timeout:12000});
 const compile=page.getByText(/Compiled in .*Ran in/);await compile.waitFor();console.log('Windows app output:',await compile.innerText());await screenshot('Native-Run');
 await page.getByRole('button',{name:'Run',exact:true}).click();await page.getByText(/Reused compilation/).waitFor({timeout:10000});
 await page.getByRole('tab',{name:'Input',exact:true}).click();await page.getByRole('checkbox',{name:'Ask for more input while running'}).check();await page.getByRole('button',{name:'Run',exact:true}).click();await page.getByText('Sum = 15',{exact:true}).waitFor({timeout:15000});
 await page.goto('cpplab://app/#/settings');await toggle.click();await page.waitForFunction(async()=> !(await window.cppLabNative.status()).enabled,undefined,{timeout:8000});
 assert.deepEqual(req,[]);console.log('Windows app: guarded opt-in, native run, cache, WASM live-input mode, opt-out and offline request check passed.');
} finally {await browser.close();}
