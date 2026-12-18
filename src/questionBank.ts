import {lessons,program} from './content';
import {concepts} from './quizConcepts';
import {puzzles} from './printScenarios';
import answers from './traceAnswers.json';
export type QuestionMode='choice'|'trace'|'bug'|'blank'|'order';
export type Question={id:string;chapter:number;mode:QuestionMode;prompt:string;choices:string[];answer:string;why:string;hints:readonly [string,string];code?:string;lineChoices?:boolean;difficulty:'Easy'|'Medium'|'Hard'};
const fromId=new Map(lessons.map(l=>[l.id,l]));
const uniqueChoices=(answer:string,candidates:string[])=>[...new Set([answer,...candidates])].slice(0,4);
function stableShuffle<T>(input:readonly T[],seed:string){const x=[...input];let n=0;for(const c of seed)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0;for(let i=x.length-1;i>0;i--){n=(Math.imul(n,1664525)+1013904223)>>>0;const j=n%(i+1);[x[j],x[i]]=[x[i],x[j]];}return x;}
export {stableShuffle};
const question=(q:Question):Question=>({...q,choices:stableShuffle(q.choices,q.id)});
const simple=concepts.map(([id,prompt,answer,w1,w2,why,h1,h2])=>question({id:'concept-'+id,chapter:fromId.get(id)!.chapter,mode:'choice',prompt,choices:[answer,w1,w2],answer,why,hints:[h1,h2],difficulty:'Easy'}));
function traceChoices(answer:string){const number=/(-?\d+)(\D*)$/.test(answer);const extra=number?[answer.replace(/(-?\d+)(\D*)$/,(_,v,tail)=>String(Number(v)+1)+tail),answer.replace(/(-?\d+)(\D*)$/,(_,v,tail)=>String(Number(v)-1)+tail)]:[answer.toLowerCase()===answer?answer.toUpperCase():answer.toLowerCase(),`${answer} ${answer}`];return uniqueChoices(answer,[...extra,'No output','Compilation fails']);}
const lectureTraces=lessons.map(l=>question({id:'trace-'+l.id,chapter:l.chapter,mode:'trace',prompt:'What does this program print?',code:l.example,choices:traceChoices(l.output.trim()),answer:l.output.trim(),why:`${l.summary} Follow the statements in order and compare the final output with the code.`,hints:['Read the displayed program and predict its exact output. Ignore indentation in the source.',`Start at main, mark each variable’s starting value, and trace the ${l.title.toLowerCase()} example line by line.`],difficulty:l.chapter<=3?'Easy':'Medium'}));
const tracePuzzles=puzzles.map(p=>{const answer=answers[p.id as keyof typeof answers];return question({id:'puzzle-'+p.id,chapter:p.chapter,mode:'trace',prompt:'What does this program print?',code:program(p.body.split('\n').map(x=>'    '+x).join('\n')).replace('int main()',p.extra?`${p.extra}\n\nint main()`:'int main()'),choices:traceChoices(answer),answer,why:p.why,hints:['Predict the text written by cout. If there are two values, report them in the order printed.',p.help],difficulty:'Medium'});});
type BlankRule={pattern:RegExp;token:string;wrong:[string,string];hint:string;why:string};
const rule=(pattern:RegExp,token:string,w1:string,w2:string,hint:string,why:string):BlankRule=>({pattern,token,wrong:[w1,w2],hint,why});
const blankRules:BlankRule[]=[
 rule(/enum class /,'enum','using','return','Find the declaration that groups named values.','enum class defines a group of scoped enumerators.'),
 rule(/virtual [^\n]+/,'virtual','static','namespace','This function is part of a base class interface.','virtual allows dynamic dispatch through a base reference or pointer.'),
 rule(/override\s*\{/,'override','using','private','Look for a function replacing a base-class implementation.','override asks the compiler to verify that a method overrides a virtual base method.'),
 rule(/#include <vector>/,'vector','cstdlib','iomanip','The program uses a sequence that can grow.','The vector header declares std::vector.'),
 rule(/#include <sstream>/,'sstream','iomanip','ctime','Look for the header for a stream backed by a string.','The sstream header declares istringstream.'),
 rule(/#include <memory>/,'memory','cwchar','iomanip','Find the library for smart pointers.','The memory header declares make_unique and unique_ptr.'),
 rule(/\bmake_unique</,'make_unique','delete','static_cast','The expression creates a new object with one owner.','make_unique creates an object and returns its owning pointer.'),
 rule(/\bcatch \(/,'catch','case','else','This keyword introduces an exception handler.','A matching catch block handles the thrown value.'),
 rule(/\bthrow [^\n]+/,'throw','break','continue','The keyword signals an exception and leaves the current flow.','throw creates or relays an exception.'),
 rule(/\bstatic int /,'static','return','throw','The data member is shared by all objects of a class.','static declares a class-level field.'),
 rule(/\bprivate:/,'private','const','friend','This access specifier keeps fields behind the public interface.','private restricts access from ordinary outside code.'),
 rule(/\bstruct [A-Z]/,'struct','else','bool','This starts a grouping of fields with public access by default.','struct defines a class type whose members default to public.'),
 rule(/\bclass [A-Z]/,'class','using','namespace','This definition gives objects a type with fields and methods.','class begins a class definition.'),
 rule(/\bdelete [A-Za-z]/,'delete','break','new','The line releases one object allocated by new.','delete releases a single dynamically allocated object.'),
 rule(/\bnullptr\b/,'nullptr','void','delete','This value represents a pointer that points to no object.','nullptr is the null pointer literal.'),
 rule(/\bfor \(/,'for','if','switch','This header describes an initializer, condition and step.','A for loop accepts all three parts in its header.'),
 rule(/\bswitch \(/,'switch','for','while','The following labels are cases for one expression.','switch selects a case by the value of an expression.'),
 rule(/\bwhile \(/,'while','if','namespace','This checks a condition repeatedly while it remains true.','while repeats until its condition is false.'),
 rule(/\belse\s*\{/,'else','case','public','This block runs when the matching if condition is false.','else introduces the false branch.'),
 rule(/\busing namespace std;/,'namespace','return','struct','This statement makes the standard names available without std::.','using namespace std; is a using-directive for the standard namespace.'),
];
const fill=lessons.map(l=>{const candidate=blankRules.find(r=>r.pattern.test(l.example))!;const code=l.example.replace(candidate.pattern,m=>m.replace(candidate.token,'_____'));return question({id:'blank-'+l.id,chapter:l.chapter,mode:'blank',prompt:'Which C++ token belongs in the blank?',code,choices:[candidate.token,...candidate.wrong],answer:candidate.token,why:candidate.why,hints:['Fill only the marked blank. Leave the surrounding symbols unchanged.',candidate.hint],difficulty:'Easy'});});
const bugRules=[
 {rx:/\breturn\b/,bad:'retun',help:'Check the keyword used to give a value back to the caller.'},
 {rx:/\bcout\b/,bad:'cuot',help:'Look at the output stream name. C++ identifiers must be spelled exactly.'},
 {rx:/\bendl\b/,bad:'ednl',help:'Check the name used to end the printed line.'},
 {rx:/\bint main\b/,bad:'intt main',help:'Check the return type before the program entry point.'},
 {rx:/\bnamespace\b/,bad:'namesapce',help:'Check the using-directive before the first function.'},
 {rx:/#include <iostream>/,bad:'#include <iostrream>',help:'Check whether the name of the requested output-stream header is correct.'},
];
const bug=lessons.map((l,i)=>{const patterns=[...bugRules.slice(i%bugRules.length),...bugRules.slice(0,i%bugRules.length)];const rule=patterns.find(r=>r.rx.test(l.example))!,match=l.example.match(rule.rx)!;const after=l.example.replace(rule.rx,rule.bad);const line=l.example.slice(0,match.index).split('\n').length;const display=after.trimEnd().split('\n'),ids=Array.from({length:display.length},(_,k)=>k+1).filter(k=>k!==line&&display[k-1].trim()&&display[k-1].trim()!=='}');const choices=uniqueChoices(String(line),stableShuffle(ids.map(String),l.id));return question({id:'bug-'+l.id,chapter:l.chapter,mode:'bug',prompt:'Which line contains the typo that prevents this program from compiling?',code:display.map((row,k)=>`${String(k+1).padStart(2)}  ${row}`).join('\n'),choices,answer:String(line),why:`Replace ${rule.bad} on line ${line} with ${match[0]}.`,hints:['Identify the line that must be fixed first, not lines that might be affected by its error.',rule.help],lineChoices:true,difficulty:'Easy'});});
const orderedData:[number,string,string[],string][]=[
 [1,'Read a whole number and print twice its value.',['Initialize an integer.','Read input into that variable.','Print the variable multiplied by two.'],'The input must be stored before you use the value in the calculation.'],
 [2,'Classify a mark before recording the result.',['Read the mark.','Check the grade thresholds.','Record the resulting grade.'],'The condition depends on the mark and the recording depends on the grade.'],
 [3,'Sum an unknown number of inputs until -1.',['Read the next value.','Stop if that value is -1.','Otherwise add the value and repeat.'],'Check the stop marker before adding it to the sum.'],
 [4,'Compute a caller’s answer with a function.',['Supply an input value as an argument.','Calculate and return the result inside the function.','Save the returned value in the caller.'],'The return value only exists after the call computes it.'],
 [5,'Search for a target and report -1 if it is missing.',['Read values into the array.','Check positions for the target, stopping on a match.','Print the found index or -1.'],'Searching comes after the array has values and reporting comes after the search.'],
 [6,'Safely read the value at an optional pointer.',['Receive the pointer.','Check that it is not null.','Access the pointed-to value.'],'Dereference only after confirming the pointer represents an object.'],
 [7,'Create and use a struct record.',['Define the fields in the struct type.','Create an object and assign its fields.','Print a value using a field name.'],'You need a type before creating its object and valid values before reading its fields.'],
 [8,'Create a Student object and set its mark.',['Construct the Student.','Call its setter with the new mark.','Call its getter to read the resulting mark.'],'The object needs to exist before methods can be called.'],
 [9,'Call a required behavior through a base reference.',['Construct the concrete derived object.','Bind the base reference to that object.','Call the overridden method through the reference.'],'The reference must refer to the constructed object before dispatch.'],
 [10,'Sort and print values from a vector.',['Fill the vector.','Sort the range from begin to end.','Print the ordered values.'],'The input must exist before sorting, and the result is ordered only after sorting.'],
 [10,'Use find without reading the end iterator.',['Run find on the range.','Check whether the returned iterator equals end.','Read the item only if it was found.'],'The result might mean not found; check before dereferencing.'],
 [3,'Trace one pass of a while loop.',['Check the loop condition.','Execute the body if the condition is true.','Go back to the condition.'],'A while loop checks before running each pass.'],
];
const orders=orderedData.map(([chapter,prompt,lines,why],i)=>{const variants=[[0,1,2],[1,0,2],[0,2,1],[2,1,0]].map(seq=>seq.map(j=>String(j+1)).join(' → '));return question({id:'order-'+i,chapter,mode:'order',prompt,code:lines.map((x,i)=>`${i+1}. ${x}`).join('\n'),choices:variants,answer:variants[0],why,hints:['Choose the sequence that puts the numbered steps in the correct order.','Look for which values or objects must exist before the next action can use them.'],difficulty:'Medium'});});
// Hide the authored sequence of the numbered steps while preserving their answer mapping.
const reordered=orders.map(q=>{const lines=q.code!.split('\n').map(x=>x.slice(3));const mapping=stableShuffle([0,1,2],q.id+'-lines');const rank=(old:number)=>mapping.indexOf(old-1)+1;const translate=(x:string)=>x.split(' → ').map(n=>rank(Number(n))).join(' → ');return {...q,code:mapping.map((n,i)=>`${i+1}. ${lines[n]}`).join('\n'),choices:q.choices.map(translate),answer:translate(q.answer)};});
export const questionBank=[...simple,...lectureTraces,...tracePuzzles,...fill,...bug,...reordered];
export function validateQuestions(bank:Question[]){const keys=new Set<string>();for(const q of bank){if(keys.has(q.id)||q.choices.length<3||q.choices.some(x=>!x.trim())||new Set(q.choices).size!==q.choices.length||q.choices.filter(c=>c===q.answer).length!==1||q.hints.some(x=>!x.trim()))throw Error('Invalid question: '+q.id);keys.add(q.id);}return keys.size;}
