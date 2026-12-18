import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import {spawn} from 'node:child_process';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const port=process.env.CPP_LAB_EXPLORATORY_PORT??'4465';
const origin=`http://127.0.0.1:${port}`;
let browser, server;
before(async()=>{
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',port,'--strictPort'],{stdio:'inherit'});
 for(let i=0;i<80;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
});
after(async()=>{await browser?.close();server?.kill();});
const routes=['/','/learn','/lesson/structure','/practice','/challenge','/labs','/quiz','/editor','/debugger','/diagram','/progress','/profile','/programs','/notes','/notes/new','/flashcards','/reference','/guidebook','/widgets','/backup','/search','/settings','/about','/help','/privacy','/terms','/report','/updates'];
async function open(page){
 await page.goto(origin);await page.getByLabel('What should we call you?').fill('Course QA');await page.getByRole('button',{name:'Enter your lab'}).click();await page.getByRole('heading',{name:'Your lab'}).waitFor();
}

test('exploratory: all 28 primary screens at narrow and tablet widths in both themes, with larger reading and no external requests',async()=>{
 for(const width of [320,800])for(const theme of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height:850},isMobile:width===320,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'});
  const external=[],errors=[];
  await context.route('**/*',route=>{const url=new URL(route.request().url());if((url.protocol==='https:'||url.protocol==='http:')&&url.origin!==origin){external.push(url.origin);return route.abort();}return route.continue();});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  try{
   await open(page);await page.goto(origin+'/#/settings');await page.getByLabel('Theme',{exact:true}).selectOption(theme);await page.getByLabel('Reading text size').selectOption('extra-large');
   for(const route of routes){
    await page.goto(origin+'/#'+route);await page.locator(`html[data-theme="${theme}"]`).waitFor();
    if(route==='/editor')await page.getByRole('textbox',{name:'C++ source code'}).waitFor();else await page.locator('main h1').first().waitFor({timeout:7000});
    await page.evaluate(()=>document.fonts.ready);assert.equal(new URL(page.url()).hash,'#'+route);
    const metric=await page.evaluate(()=>({width:innerWidth,body:document.documentElement.scrollWidth}));
    assert.ok(metric.body<=metric.width+1,`${width}px ${theme} ${route} overflows: viewport ${metric.width}, scroll ${metric.body}`);
    if(process.env.SCREENSHOT_DIR&&width===320&&['/learn','/labs','/editor','/settings'].includes(route)){
      await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/Cpp-Lab-Explore-${route.slice(1)}-${theme}-320.png`});
    }
   }
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  }finally{await context.close();}
 }
 console.log('112 route/viewport/theme combinations visited; external network blocked.');
});

test('opening an unreadable backup clears the previous restore preview and preserves the live profile',async()=>{
 const page=await browser.newPage({viewport:{width:360,height:800},acceptDownloads:true});
 try{
  await open(page);await page.goto(origin+'/#/backup');
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export backup'}).click();const download=await pending;
  const input=page.locator('input[type=file]');const sample={name:download.suggestedFilename(),mimeType:'application/json',buffer:await readFile(await download.path())};
  await input.setInputFiles(sample);await page.getByRole('heading',{name:'Confirm restore'}).waitFor();
  await input.setInputFiles({name:'damaged-backup.json',mimeType:'application/json',buffer:Buffer.from('{ corrupted JSON')});
  await page.getByRole('status').getByText(/JSON|property|position|valid|read|backup/i).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Confirm restore'}).count(),0,'a failed selection must not leave a stale restore target');
  assert.equal(await page.getByRole('button',{name:'Restore this backup'}).count(),0);
  await page.goto(origin+'/#/profile');await page.getByRole('heading',{name:'Profile',exact:true}).waitFor();await page.getByText('Course QA',{exact:true}).waitFor();
 }finally{await page.close();}
});

test('only the latest selected file can supply the restore preview, including oversized selections',async()=>{
 const page=await browser.newPage({viewport:{width:320,height:800},hasTouch:true,acceptDownloads:true});
 try{
  await open(page);await page.goto(origin+'/#/backup');
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export backup'}).click();const download=await pending;
  const good=await readFile(await download.path());
  await page.evaluate(()=>{
   const native=Blob.prototype.text;
   File.prototype.text=function(){return this.name==='slow-original.json'?new Promise(resolve=>{window.finishSlowBackup=()=>resolve(native.call(this));}):native.call(this);};
  });
  const input=page.locator('input[type=file]');
  const payload=(name,buffer=good)=>({name,mimeType:'application/json',buffer});
  await input.setInputFiles(payload('slow-original.json'));
  await page.waitForFunction(()=>typeof window.finishSlowBackup==='function');
  await input.setInputFiles(payload('latest-backup.json'));
  await page.getByRole('heading',{name:'Confirm restore'}).waitFor();await page.getByText('latest-backup.json',{exact:true}).waitFor();
  await page.evaluate(async()=>{window.finishSlowBackup();await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));});
  assert.equal(await page.getByText('slow-original.json',{exact:true}).count(),0);assert.equal(await page.getByText('latest-backup.json',{exact:true}).count(),1);
  if(process.env.SCREENSHOT_DIR){await mkdir(process.env.SCREENSHOT_DIR,{recursive:true});await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await page.getByRole('button',{name:'Restore this backup'}).scrollIntoViewIfNeeded();await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/Cpp-Lab-Backup-Verified-Source-320.png`});}
  await input.setInputFiles(payload('oversized.json',Buffer.alloc(8000001,65)));
  await page.getByText('That backup is too large.',{exact:true}).waitFor();assert.equal(await page.getByRole('heading',{name:'Confirm restore'}).count(),0);
  await input.setInputFiles(payload('valid-after-error.json'));await page.getByText('valid-after-error.json',{exact:true}).waitFor();await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Restore this backup'}).count(),0);
 }finally{await page.close();}
});
