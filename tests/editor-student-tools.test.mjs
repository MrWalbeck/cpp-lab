import {after,before,test} from 'node:test';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const url='http://127.0.0.1:4188',shots='/downloads/cpp-lab-editor-tools-review';let server,browser;
before(async()=>{await mkdir(shots,{recursive:true});server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4188','--strictPort'],{stdio:'inherit'});for(let i=0;i<80;i++){if(await fetch(url).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,125));}browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});});
after(async()=>{await browser?.close();server?.kill();});
async function editor(page){await page.goto(url);await page.getByLabel('What should we call you?').fill('Demo Learner');await page.getByRole('button',{name:'Enter your lab'}).click();await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Editor',exact:true}).click();return page.getByRole('textbox',{name:'C++ source code'});}
async function replace(page,code,text){await code.click();await code.press('Control+a');await page.keyboard.insertText(text);}

test('offline inline diagnostics explain a real compiler error, including end-of-line text',async t=>{
 const page=await browser.newPage({viewport:{width:1180,height:860}});t.after(()=>page.close());const off=[];await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():(off.push(r.request().url()),r.abort()));const code=await editor(page);
 await replace(page,code,'int main() {\n    int score = 2\n    return score;\n}');const marker=page.locator('.cm-lintRange-error').first();await marker.waitFor({timeout:30000});assert.ok((await marker.innerText()).length>0);
 await page.getByRole('button',{name:/code issues? · Review/}).click();await page.getByText(/A semicolon \(;\) is missing on line 2/).first().waitFor();await page.screenshot({path:shots+'/Inline-error.png'});
 await page.getByText('Compiler details',{exact:true}).first().click();await page.getByText(/expected ';'/).first().waitFor();assert.deepEqual(off,[]);
});

test('phone tabs keep independent drafts and expose format, paired punctuation, font and theme',async t=>{
 const page=await browser.newPage({viewport:{width:320,height:820},hasTouch:true});t.after(()=>page.close());const code=await editor(page);const files=page.getByRole('group',{name:'Editor files'});
 await replace(page,code,'int main(){int score=2;return score;}');await page.getByRole('button',{name:'Format code',exact:true}).click();await page.getByText('Code formatted.',{exact:true}).waitFor();assert.match(await code.innerText(),/int score = 2;/);
 await page.getByRole('button',{name:'New source file'}).click();assert.equal(await files.getByRole('button',{name:'untitled.cpp'}).getAttribute('aria-current'),'true');assert.equal((await code.innerText()).trim(),'');
 await code.focus();await page.keyboard.type('(');assert.equal((await code.innerText()).trim(),'()');await code.press('ArrowRight');await page.locator('.cm-matchingBracket').first().waitFor();
 await replace(page,code,'int main() { return 7; }');await files.getByRole('button',{name:'main.cpp',exact:true}).click();assert.match(await code.innerText(),/int score = 2;/);
 await files.getByRole('button',{name:'untitled.cpp'}).click();assert.match(await code.innerText(),/return 7/);await page.getByRole('button',{name:'Editor tools',exact:true}).click();await page.getByLabel('Editor text size').selectOption('16');await page.getByLabel('Editor theme').selectOption('light');await page.locator('html[data-theme=light]').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:shots+'/Editor-tabs-phone.png'});await page.reload();assert.equal(await files.getByRole('button',{name:'untitled.cpp'}).getAttribute('aria-current'),'true');assert.match(await code.innerText(),/return 7/);
});
