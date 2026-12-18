import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,readFile,readdir,rm,writeFile,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import maintenance from '../desktop/windows-maintenance.cjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),'cpp-lab-no-duplicates-'));t.after(()=>rm(dir,{force:true,recursive:true}));async function write(name,data){const file=join(dir,name);await mkdir(dirname(file),{recursive:true});await writeFile(file,data);return file;}return{dir,write};}

test('cleanup deletes only previous managed bytes; preserves drafts, progress, settings, backups, current and unfamiliar files',async t=>{
 const {dir,write}=await fixture(t);const users={'profile/draft.cpp':'my code','profile/progress.json':'progress','profile/settings.json':'settings','profile/backups/student.zip':'backup','runtime/web/assets/unowned.js':'manual file'};for(const [file,value] of Object.entries(users))await write(file,value);
 const assets=join(dir,'runtime/web/assets'); await write('runtime/web/assets/old.js','known old bytes');await write('runtime/web/assets/current.js','keep the current file');await write('runtime/web/assets/modified.js','user modified bytes');
 await symlink(join(dir,'profile/draft.cpp'),join(assets,'linked.js'));
 const inventory=await write('runtime/managed-assets.json',JSON.stringify({current:['current.js'],previous:{'old.js':[sha('known old bytes')],'current.js':[sha('keep the current file')],'modified.js':[sha('original bytes')],'linked.js':[sha('my code')],'../draft.cpp':[sha('my code')]}}));
 assert.equal(await maintenance.pruneInstalledAssets(assets,inventory),1);assert.equal(await maintenance.pruneInstalledAssets(assets,inventory),0);
 for(const [file,value] of Object.entries(users))assert.equal(await readFile(join(dir,file),'utf8'),value);
 assert.equal(await readFile(join(assets,'modified.js'),'utf8'),'user modified bytes');assert.equal(await readFile(join(assets,'linked.js'),'utf8'),'my code');assert.equal(await readFile(join(assets,'current.js'),'utf8'),'keep the current file');await assert.rejects(readFile(join(assets,'old.js')),x=>x.code==='ENOENT');
});

test('successful upgrade clears old and legacy Setup staging, keeps newer sessions and foreign files; new download reuses the space',async t=>{
 const {dir,write}=await fixture(t);const stage=async(name,version)=>{await write(`cache/${name}/Cpp-Lab-Setup.exe`,'installer');if(version)await write(`cache/${name}/release-version.json`,JSON.stringify({version}));};
 await stage('setup-AbCd12','0.1.8');await stage('setup-aaaaa1',null);await stage('setup-3defgh','0.1.9');await stage('setup-0000aa','0.1.8');await write('cache/setup-0000aa/draft.cpp','user content');await write('cache/other-folder/Cpp-Lab-Setup.exe','do not touch');await write('cache/setup-abcd99/setup.part','partial bits');
 const cache=join(dir,'cache');assert.deepEqual(await maintenance.pruneUpdateStages(cache,'0.1.8'),{remaining:false});assert.deepEqual((await readdir(cache)).sort(),['other-folder','setup-0000aa','setup-3defgh']);
 assert.deepEqual(await maintenance.pruneUpdateStages(cache,'0.1.8',{forDownload:true}),{remaining:false});assert.deepEqual((await readdir(cache)).sort(),['other-folder','setup-0000aa']);assert.equal(await readFile(join(cache,'setup-0000aa/draft.cpp'),'utf8'),'user content');
});
