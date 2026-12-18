import {after,before,test} from 'node:test';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const url='http://127.0.0.1:4188',shots='/downloads/cpp-lab-editor-tools-review';let server,browser;
before(async()=>{await mkdir(shots,{recursive:true});server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port','4188','--strictPort'],{stdio:'inherit'});for(let i=0;i<80;i++){if(await fetch(url).then(r=>r.ok).catch(()=>false))break;await new Promise(r=>setTimeout(r,125));}browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--no-sandbox']});});
after(async()=>{await browser?.close();server?.kill();});
async function editor(page){await page.addInitScript(()=>localStorage.setItem('cpp-lab:update-automatic','off'));await page.goto(url);await page.getByLabel('What should we call you?').fill('Demo Learner');await page.getByRole('button',{name:'Enter your lab'}).click();await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Editor',exact:true}).click();return page.getByRole('textbox',{name:'C++ source code'});}
async function replace(page,code,text){await code.click();await code.press('Control+a');await page.keyboard.insertText(text);}

const channel=t=>t<=0.04045?t/12.92:((t+0.055)/1.055)**2.4;
function light(css){const rgb=css.match(/[\d.]+/g).slice(0,3).map(x=>channel(Number(x)/255));return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;}
function contrast(a,b){const colors=[light(a),light(b)].sort((x,y)=>y-x);return (colors[0]+0.05)/(colors[1]+0.05);}
for(const theme of ['dark','light'])test(`offline inline ${theme} diagnostics are legible and explain a real error`,async t=>{
 const page=await browser.newPage({viewport:{width:1120,height:735}});t.after(()=>page.close());const off=[];await page.route('**/*',r=>r.request().url().startsWith(url)?r.continue():(off.push(r.request().url()),r.abort()));const code=await editor(page);
 if(theme==='light'){await page.getByRole('button',{name:'Editor tools',exact:true}).click();await page.getByLabel('Editor theme').selectOption('light');await page.getByRole('button',{name:'Editor tools',exact:true}).click();}
 await page.locator(`html[data-theme=${theme}]`).waitFor();
 await replace(page,code,'int main() {\n    int score = 2\n    return score;\n}');const marker=page.locator('.cm-lintRange-error').first();await marker.waitFor({timeout:30000});assert.ok((await marker.innerText()).length>0);
 await page.getByRole('button',{name:/code issues? · Review/}).click();const selected=page.locator('.cm-panel-lint [aria-selected=true]').first();await selected.getByText(/A semicolon \(;\) is missing on line 2/).first().waitFor();
 const palette=await selected.evaluate(el=>{const s=getComputedStyle(el);const frame=getComputedStyle(el.closest('.cm-panel-lint'));const line=getComputedStyle(document.querySelector('.cm-lintRange-error'));return {ink:s.color,paper:s.backgroundColor,border:s.borderLeftColor,frame:frame.backgroundColor,squiggle:line.textDecorationColor};});
 for(const name of ['paper','frame']){const [r,g,b]=palette[name].match(/[\d.]+/g).slice(0,3).map(Number);assert.ok(r>=b&&g>=b,`${theme} panel should be neutral: ${palette[name]}`);}
 assert.ok(contrast(palette.ink,palette.paper)>=4.5,JSON.stringify(palette));assert.ok(contrast(palette.border,palette.paper)>=3,JSON.stringify(palette));
 console.log(`${theme}: text contrast ${contrast(palette.ink,palette.paper).toFixed(2)}:1; error accent ${contrast(palette.border,palette.paper).toFixed(2)}:1`);
 await page.screenshot({path:shots+`/Inline-error-${theme}.png`});
 await page.getByText('Compiler details',{exact:true}).first().click();await page.getByText(/expected ';'/).first().waitFor();const go=selected.getByRole('button',{name:'Go to error',exact:true});if(theme==='dark')await go.click();else{await go.focus();await page.keyboard.press('Enter');}await page.locator('.cm-panel-lint').waitFor({state:'hidden'});await page.getByText('Ln 2, Col 18',{exact:true}).waitFor();assert.equal(await code.evaluate(e=>document.activeElement===e),true);assert.deepEqual(off,[]);
});

test('phone tabs keep independent drafts and expose format, paired punctuation, font and theme',async t=>{
 const page=await browser.newPage({viewport:{width:320,height:820},hasTouch:true});t.after(()=>page.close());const code=await editor(page);const files=page.getByRole('group',{name:'Editor files'});
 await replace(page,code,'int main(){int score=2;return score;}');await page.getByRole('button',{name:'Format code',exact:true}).click();await page.getByText('Code formatted.',{exact:true}).waitFor();assert.match(await code.innerText(),/int score = 2;/);
 await page.getByRole('button',{name:'New source file'}).click();assert.equal(await files.getByRole('button',{name:'untitled.cpp'}).getAttribute('aria-current'),'true');assert.equal((await code.innerText()).trim(),'');
 await code.focus();await page.keyboard.type('(');assert.equal((await code.innerText()).trim(),'()');await code.press('ArrowRight');await page.locator('.cm-matchingBracket').first().waitFor();
 await replace(page,code,'int main() { return 7; }');await files.getByRole('button',{name:'main.cpp',exact:true}).click();assert.match(await code.innerText(),/int score = 2;/);
 await files.getByRole('button',{name:'untitled.cpp'}).click();assert.match(await code.innerText(),/return 7/);await page.getByRole('button',{name:'Editor tools',exact:true}).click();await page.getByLabel('Editor text size').selectOption('16');await page.getByLabel('Editor theme').selectOption('light');await page.locator('html[data-theme=light]').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:shots+'/Editor-tabs-phone.png'});await page.reload();assert.equal(await files.getByRole('button',{name:'untitled.cpp'}).getAttribute('aria-current'),'true');assert.match(await code.innerText(),/return 7/);
});

test('one C++ run lists three independent errors and each action jumps to its own location',async t=>{
 const page=await browser.newPage({viewport:{width:1120,height:855},hasTouch:true});t.after(()=>page.close());const code=await editor(page);
 const source=['#include <iostream>','using namespace std;','','int addBonus(int marks) {','    return marks + bonus;','}','','int main() {',"    cout << score << '\\n';",'    return 0','}'].join('\n');
 const expected=[{line:5,col:20,message:/doesn't know 'bonus'.*line 5/i},{line:9,col:13,message:/doesn't know 'score'.*line 9/i},{line:10,col:13,message:/semicolon.*line 10/i}];
 await replace(page,code,source);await page.getByRole('button',{name:'3 code issues · Review',exact:true}).waitFor({timeout:20000}).catch(async e=>{throw Error(`${e.message}\n${await page.locator('main').innerText()}`);});
 for(const entry of expected){
  await page.getByRole('button',{name:'3 code issues · Review',exact:true}).click();
  const row=page.locator('.cm-panel-lint .cm-diagnostic-error').filter({hasText:entry.message});await row.getByRole('button',{name:'Go to error',exact:true}).click();
  await page.getByText(`Ln ${entry.line}, Col ${entry.col}`,{exact:true}).waitFor();assert.equal(await code.evaluate(e=>e===document.activeElement),true);
 }
 const open=page.getByRole('button',{name:'Run',exact:true}),sheet=page.getByRole('dialog',{name:'Compilation failed'});
 await open.tap();await sheet.waitFor({timeout:25000});assert.equal(await sheet.getByRole('button',{name:'Go to error',exact:true}).count(),3);
 for(const entry of expected)await sheet.locator('.diagnostic-jump-row').filter({hasText:entry.message}).waitFor();
 await page.screenshot({path:shots+'/Three-errors-run-sheet.png'});
 for(const [i,entry] of expected.entries()){
  if(i){await page.getByRole('button',{name:'View compile errors',exact:true}).tap();await sheet.waitFor();}
  const row=sheet.locator('.diagnostic-jump-row').filter({hasText:entry.message});await row.getByRole('button',{name:'Go to error',exact:true}).tap();
  await sheet.waitFor({state:'hidden'});await page.getByText(`Ln ${entry.line}, Col ${entry.col}`,{exact:true}).waitFor();assert.equal(await code.evaluate(e=>e===document.activeElement),true);
 }
 await page.screenshot({path:shots+'/Three-errors-jump-line-10.png'});
});
