import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright';
const origin='http://127.0.0.1:'+String(process.env.CPP_LAB_DIAGRAM_TEST_PORT??4182);
let browser,server;
before(async()=>{
 server=spawn(process.execPath,['node_modules/vite/bin/vite.js','preview','--host','127.0.0.1','--port',new URL(origin).port,'--strictPort'],{stdio:'ignore'});
 for(let i=0;i<80;i++){if(await fetch(origin).then(r=>r.ok).catch(()=>false))break;if(i===79)throw Error('Vite preview did not start');await new Promise(r=>setTimeout(r,100));}
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--no-sandbox']});
});
after(async()=>{await browser?.close();server?.kill();});
async function setup(t,width=1280,height=900){
 const context=await browser.newContext({viewport:{width,height},hasTouch:width<500,isMobile:width<500});t.after(()=>context.close());
 const outside=[];await context.route('**/*',r=>{if(r.request().url().startsWith(origin))return r.continue();outside.push(r.request().url());return r.abort();});
 const page=await context.newPage(),crashes=[];page.on('pageerror',e=>crashes.push(String(e)));
 await page.addInitScript(()=>localStorage.setItem('cpp-lab:update-automatic','off'));
 t.after(()=>{assert.deepEqual(outside,[]);assert.deepEqual(crashes,[]);});
 await page.goto(origin);await page.getByLabel('What should we call you?').fill('Diagram QA');await page.getByRole('button',{name:'Enter your lab'}).click();await page.goto(origin+'/#/diagram');return page;
}
async function capture(page,name,opts={}){const dir=process.env.DIAGRAM_SCREENSHOTS;if(!dir)return;await mkdir(dir,{recursive:true});await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:`${dir}/${name}.png`,...opts});}
const generate=async(page,expected)=>{await page.getByRole('button',{name:'Generate diagram',exact:true}).click();await page.getByRole('article',{name:expected,exact:true}).waitFor({timeout:55000}).catch(async e=>{throw Error(`${e.message}\n${await page.locator('main').innerText()}`);});};
const edgeCount=(page,kind)=>page.locator(`path[data-relationship="${kind}"]`).count();

test('real local Clang builds a four-type UML canvas and interactive relationships',async t=>{
 const page=await setup(t);await page.getByRole('button',{name:'Use example'}).click();await generate(page,'Student');
 assert.equal(await page.getByRole('article').count(),4);assert.equal(await edgeCount(page,'base'),2);assert.equal(await edgeCount(page,'field'),1);
 const student=page.getByRole('article',{name:'Student',exact:true});assert.match(await student.innerText(),/public Person, public Mentor/);assert.match(await student.innerText(),/−\s+course: Course/);assert.match(await student.innerText(),/\+\s+role\(\) const: std::string/);assert.match(await page.getByRole('article',{name:'Person',exact:true}).innerText(),/#\s+name: std::string/);
 await page.getByRole('region',{name:'Class relationship diagram'}).scrollIntoViewIfNeeded();await page.getByRole('button',{name:'Fit all types'}).click();await capture(page,'Cpp-Lab-v016-Class-Diagram-Desktop');
 await page.getByLabel('Show links').selectOption('base');assert.equal(await edgeCount(page,'field'),0);assert.equal(await edgeCount(page,'base'),2);
 await page.getByRole('button',{name:'Show relationship list'}).click();await page.getByText('inherits',{exact:true}).first().waitFor();
 await page.getByLabel('Find a type').selectOption('Student');assert.equal(await student.evaluate(n=>n.classList.contains('selected')),true);
 await page.getByRole('button',{name:'Collapse all'}).click();assert.equal(await student.locator('.diagram-members').count(),0);
 await page.getByRole('button',{name:'Show members'}).click();assert.equal(await student.locator('.diagram-members').count(),2);
 await page.getByRole('textbox',{name:/C\+\+ source/}).fill('class Example {');await page.getByText(/Source changed/).waitFor();await page.getByRole('button',{name:'Generate diagram',exact:true}).click();await page.getByRole('alert').waitFor({timeout:35000});
});

test('mobile canvas fits without page spill; builder generates C++ multiple inheritance',async t=>{
 const page=await setup(t,360,780);await page.getByRole('textbox',{name:/C\+\+ source/}).fill('struct Owner {int id;}; class Pet { public: int age; }; class Home : public Owner { Pet resident; };');await generate(page,'Home');
 await page.getByRole('button',{name:'Fit all types'}).click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 const zoom=await page.getByLabel('Current zoom').textContent();for(let i=0;i<3;i++)await page.getByRole('button',{name:'Zoom in'}).click();assert.notEqual(await page.getByLabel('Current zoom').textContent(),zoom);
 await page.getByLabel('Find a type').selectOption('Home');await page.locator('.diagram-board-header').evaluate(el=>el.scrollIntoView({block:'start'}));await capture(page,'Cpp-Lab-v016-Class-Diagram-Phone');
 await page.getByRole('tab',{name:'Diagram to code'}).click();await page.getByRole('button',{name:'Add class'}).click();await page.getByRole('button',{name:'Add class'}).click();const derived=page.getByRole('region',{name:'Type 3'});
 await derived.getByRole('checkbox',{name:'Class1'}).check();await derived.getByRole('checkbox',{name:'Class2'}).check();await derived.getByLabel('Inheritance access for Class2').selectOption('protected');
 await page.getByRole('button',{name:'Generate code'}).click();assert.match(await page.locator('pre').innerText(),/class Class3 : public Class1, protected Class2/);assert.equal(await edgeCount(page,'base'),2);
});

test('compiler resolves namespaced duplicate names, nested definitions, enum links and C++20',async t=>{
 const page=await setup(t);await page.getByLabel('C++ standard').selectOption('c++20');
 await page.getByRole('textbox',{name:/C\+\+ source/}).fill(`// Δ\nnamespace a { struct Base {}; enum class Kind{Ready,Done}; template<class T> struct Box{T value;}; }\nnamespace b { struct Base {}; struct Container{struct Leaf{int n;}; Leaf field;}; struct Child: a::Base,b::Base { a::Kind kind; a::Box<a::Base> items; consteval int value(){return 1;} }; }`);await generate(page,'b::Child');
 for(const name of ['a::Base','b::Base','a::Kind','a::Box','b::Container::Leaf'])await page.getByRole('article',{name,exact:true}).waitFor();
 const child=page.getByRole('article',{name:'b::Child',exact:true});assert.match(await child.innerText(),/public a::Base, public b::Base/);assert.equal(await edgeCount(page,'base'),2);assert.ok(await edgeCount(page,'field')>=4);
});

test('directory import preserves headers, resolves cross-file links and handles 60+ types offline',async t=>{
 const fixture=await mkdtemp(join(tmpdir(),'cpp-lab-project-'));t.after(()=>rm(fixture,{recursive:true,force:true}));
 const write=async(path,source)=>{const dest=join(fixture,path);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,source);};
 await write('include/domain/Person.hpp','#pragma once\n#include <string>\nnamespace campus { struct Person {std::string name;}; struct Mentor { int year; }; }');
 await write('include/domain/Course.hpp','#pragma once\nnamespace campus { struct Course {int code;}; }');
 await write('include/domain/Student.hpp','#pragma once\n#include "Person.hpp"\n#include "Course.hpp"\nnamespace campus { struct Student : Person, Mentor { Course current; int score() const; }; }');
 await write('include/domain/More.hpp','#pragma once\nnamespace campus {\n'+Array.from({length:60},(_,i)=>`struct Entry${i} { int value; };`).join('\n')+'\n}');
 await write('src/Student.cpp','#include "domain/Student.hpp"\nint campus::Student::score() const { return 1; }');
 await write('src/app.cpp','#include <domain/Student.hpp>\n#include <domain/More.hpp>\nint main(){ campus::Student x; return x.score(); }');
 await write('README.md','This non-C++ file should not count.');
 const page=await setup(t);await page.getByRole('tab',{name:'Project files'}).click();
 await page.locator('input[webkitdirectory]').setInputFiles(fixture);await page.getByText('6 C++ files selected',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Analyze project'}).click();await page.getByRole('article',{name:'campus::Entry59',exact:true}).waitFor({timeout:60000}).catch(async e=>{throw Error(`${e.message}\n${await page.locator('main').innerText()}`);});
 assert.equal(await page.getByRole('article').count(),64);assert.equal(await edgeCount(page,'base'),2);assert.equal(await edgeCount(page,'field'),1);
 assert.doesNotMatch(await page.locator('main').innerText(),/Not shown:/);
 const filter=page.getByLabel('Show types from');await filter.selectOption('include/domain/Student.hpp');assert.equal(await page.getByRole('article').count(),1);await page.getByRole('article',{name:'campus::Student',exact:true}).waitFor();
 await filter.selectOption('');await page.getByRole('button',{name:'Fit all types'}).click();assert.equal(await page.getByRole('article').count(),64);
 await page.getByRole('button',{name:'View type map'}).click();await capture(page,'Cpp-Lab-v017-Project-Overview');
 await page.getByLabel('Find a type').selectOption('campus::Student');const card=page.getByRole('article',{name:'campus::Student',exact:true});await card.getByRole('button').click();assert.match(await card.innerText(),/current: Course/);
});

test('project example works at Android width and partial diagnostics name the missing header',async t=>{
 const page=await setup(t,393,852);await page.getByRole('tab',{name:'Project files'}).click();await page.getByRole('button',{name:'Use example project'}).click();await page.getByText('5 C++ files selected',{exact:true}).waitFor();
 await capture(page,'Cpp-Lab-v017-Project-Phone-Import');await page.getByRole('button',{name:'Analyze project'}).click();await page.getByRole('article',{name:'campus::Student',exact:true}).waitFor({timeout:45000});assert.equal(await page.getByRole('article').count(),4);assert.equal(await edgeCount(page,'base'),2);assert.equal(await edgeCount(page,'field'),1);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.getByRole('button',{name:'View type map'}).click();await page.getByLabel('Find a type').selectOption('campus::Student');await capture(page,'Cpp-Lab-v017-Project-Phone-Map');
 await page.getByText('5 C++ files selected',{exact:true}).click();await page.getByRole('button',{name:'Remove include/Person.hpp'}).click();await page.getByRole('button',{name:'Analyze project'}).click();await page.getByText(/Person.hpp.*file not found/).first().waitFor({timeout:45000});await page.getByRole('article',{name:'campus::Course',exact:true}).waitFor();assert.equal(await page.getByRole('article',{name:'campus::Student',exact:true}).count(),0);
});

test('single-draft diagram also accepts more than 20 types and more than 24,000 characters',async t=>{
 const page=await setup(t);const input='// '+'.'.repeat(25430)+'\n'+Array.from({length:26},(_,i)=>`struct Class${i} {int x;};`).join('\n');
 await page.getByRole('textbox',{name:/C\+\+ source/}).fill(input);await generate(page,'Class25');assert.equal(await page.getByRole('article').count(),26);
});
