import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {chromium} from 'playwright';
import path from 'node:path';
const repo='MrWalbeck/cpp-lab',tag='v0.1.9',root=`https://github.com/${repo}/releases/download/${tag}/`;
const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'});const pub=pair.publicKey.export({format:'der',type:'spki'}).toString('base64');
const W='cpp-lab-windows-x64-setup.exe',A='cpp-lab-android.apk'; const hash=createHash('sha256').update('fixture').digest('hex');const manifest={schema:1,repo,tag,appVersion:'0.1.9',minAppVersion:'0.1.5',android:{bytes:7,sha256:hash},windows:{bytes:7,sha256:hash}};
const p=Buffer.from(JSON.stringify(manifest));const signed={payload:p.toString('base64url'),signature:sign('sha256',p,{key:pair.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')};const notes='- Faster offline suggestions.\n- More readable diagnostics.\n<b>Plain text only</b>.';
const listing={tag_name:tag,draft:false,prerelease:false,body:notes,assets:['cpp-lab-manifest.json',A].map(name=>({name,browser_download_url:root+name}))};
const port=process.env.CPP_LAB_UPDATER_TEST_PORT??'4577';const origin=`http://127.0.0.1:${port}`;let server,browser;
before(async()=>{
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port',port,'--strictPort'],{env:{...process.env,VITE_CPP_LAB_ENABLE_UPDATES:'true',VITE_CPP_LAB_VERSION:'0.1.8',VITE_CPP_LAB_UPDATE_KEY:pub},stdio:'inherit'});
 for(let i=0;i<80;i++){try{if((await fetch(origin)).ok)break;}catch{}await new Promise(r=>setTimeout(r,125));}
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
});
after(async()=>{await browser?.close();server?.kill();});
const aon=page=>page.getByRole('link',{name:'App update available'});
const clickUpdate=page=>page.getByRole('button',{name:'Download app update',exact:true}).click();
const take=async(page,n)=>{if(process.env.SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,n+'.png')});};
async function onboard(p){await p.goto(origin);await p.getByLabel('What should we call you?').fill('Updater QA');await p.getByRole('button',{name:'Enter your lab'}).click();await p.getByRole('heading',{name:'Your lab'}).waitFor();}
async function noNetwork(c){const external=[];await c.route('**/*',r=>{const u=new URL(r.request().url());if(/^https?:$/.test(u.protocol)&&u.origin!==origin){external.push(u.href);return r.abort();}return r.continue();});return external;}
test('Windows UI: background check, release notes, explicit download/Open, opt-out, and offline learning after a failed check',async()=>{
 const c=await browser.newContext({viewport:{width:1120,height:810}});const out=await noNetwork(c);let fails=false;const actions=[];
 await c.exposeBinding('fixtureWin',(_src,m)=>{actions.push(m);if(m==='check'){if(fails)throw Error('Offline');return {manifest,notes,windowsUrl:root+W};}if(m==='download')return {version:'0.1.9'};if(m==='open')return 'cancelled';throw Error('Unexpected call: '+m);});
 await c.addInitScript(()=>{window.cppLabUpdates=Object.fromEntries(['check','download','open'].map(k=>[k,()=>window.fixtureWin(k)]));});
 const page=await c.newPage();await onboard(page);await aon(page).click();await page.getByRole('heading',{name:'App update 0.1.9'}).waitFor();assert.deepEqual(actions,['check']);
 const whatsNew=page.locator('.update-whats-new');await whatsNew.getByRole('heading',{name:"What's new in 0.1.9"}).waitFor();assert.deepEqual(await whatsNew.getByRole('listitem').allTextContents(),['Faster offline suggestions.','More readable diagnostics.']);await whatsNew.getByText('<b>Plain text only</b>.',{exact:true}).waitFor();assert.equal(await whatsNew.locator('b').count(),0);await take(page,'Windows-Update-Offer');
 await clickUpdate(page);const open=page.getByRole('button',{name:'Open Windows Setup'});await open.waitFor();assert.deepEqual(actions,['check','download']);await take(page,'Windows-Setup-Verified');await open.click();await page.getByText('Setup is still ready if you want to open it later.').waitFor();assert.deepEqual(actions,['check','download','open']);
 await page.getByRole('checkbox',{name:/Check automatically/}).uncheck();await page.reload();assert.equal(await page.getByRole('checkbox',{name:/Check automatically/}).isChecked(),false);
 fails=true;await page.getByRole('button',{name:'Check for updates'}).click();await page.getByText(/Your lab still works offline/).waitFor();assert.equal(await page.getByRole('button',{name:'Download app update'}).count(),0);
 await page.goto(origin+'/#/guidebook');await page.getByText('26 entries',{exact:true}).waitFor();assert.deepEqual(out,[]);await c.close();
});
test('Android UI: signed fixture, version notification, install permission then system installer, no external renderer requests',async()=>{
 const c=await browser.newContext({viewport:{width:393,height:830},isMobile:true,hasTouch:true});const out=await noNetwork(c);const actions=[];let approved=false;
 await c.exposeBinding('fixtureAndroid',(_src,_p,m,opts)=>{
  actions.push(m);if(m==='getLatest')return {text:JSON.stringify(listing)};
  if(m==='getAsset'){assert.equal(opts.url,root+'cpp-lab-manifest.json');return {text:JSON.stringify(signed)};}
  if(m==='install'){assert.deepEqual(opts,{url:root+A,bytes:7,sha256:hash});if(!approved){approved=true;return {permission:false};}return {permission:true,installer:true};}
  throw Error('Unexpected bridge method');
 });
 await c.addInitScript(()=>{
  window.androidBridge={};window.Capacitor={PluginHeaders:[{name:'CppLabUpdater',methods:['getLatest','getAsset','install'].map(name=>({name,rtype:'promise'}))}],nativePromise:(...args)=>window.fixtureAndroid(...args)};
 });
 const page=await c.newPage();await onboard(page);await aon(page).click();await page.getByRole('heading',{name:'App update 0.1.9'}).waitFor();assert.deepEqual(actions,['getLatest','getAsset']);
 const whatsNew=page.locator('.update-whats-new');await whatsNew.getByRole('heading',{name:"What's new in 0.1.9"}).waitFor();assert.deepEqual(await whatsNew.getByRole('listitem').allTextContents(),['Faster offline suggestions.','More readable diagnostics.']);await whatsNew.getByText('<b>Plain text only</b>.',{exact:true}).waitFor();assert.equal(await whatsNew.locator('b').count(),0);await take(page,'Android-Update-Offer');
 await clickUpdate(page);await page.getByText(/If you allowed installs/).waitFor();await clickUpdate(page);await page.getByText(/Review the update in Android/).waitFor();await take(page,'Android-Installer-Handoff');assert.deepEqual(actions,['getLatest','getAsset','install','install']);assert.deepEqual(out,[]);await c.close();
});
