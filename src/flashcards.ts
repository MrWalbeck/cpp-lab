import {lessons} from './content';
import {referenceBank} from './referenceBank';
export type Rating='again'|'hard'|'good'|'easy';
export type Review={due:number;interval:number;ease:number;reps:number};
export type Card={id:string;front:string;back:string;deck:string};
export const reviewRatings:Rating[]=['again','hard','good','easy'];
const day=86400000;
export function scheduleCard(previous:Review|undefined,rating:Rating,now=Date.now()):Review{
 const p=previous??{due:0,interval:0,ease:2.5,reps:0};
 if(rating==='again')return {due:now+600000,interval:0,ease:Math.max(1.3,p.ease-.2),reps:0};
 if(rating==='hard'){const interval=Math.max(1,Math.round((p.interval||1)*1.2));return {due:now+interval*day,interval,ease:Math.max(1.3,p.ease-.15),reps:p.reps+1};}
 if(rating==='easy'){const interval=Math.min(365,Math.max(4,Math.round((p.interval||1)*p.ease*1.35)));return {due:now+interval*day,interval,ease:p.ease+.12,reps:p.reps+1};}
 const interval=p.reps===0?1:p.reps===1?3:Math.min(365,Math.max(1,Math.round(p.interval*p.ease)));
 return {due:now+interval*day,interval,ease:p.ease,reps:p.reps+1};
}
export const builtInCards:Card[]=[...lessons.map(l=>({id:'concept-'+l.id,deck:'Concepts',front:l.title,back:l.concept})),...referenceBank.filter(x=>!x.lesson).map(x=>({id:'ref-'+x.id,deck:['Containers','Algorithms','String','Vector','Utility'].includes(x.category)?'STL':'Syntax',front:`${x.category}: ${x.title}`,back:`${x.signature}\n${x.description}`})),
{deck:'Errors',id:'err-name',front:"Clang: use of undeclared identifier",back:'Look for a typo or a variable or function being used before its declaration.'},
{deck:'Errors',id:'err-semicolon',front:"Clang: expected ';'",back:'Look near this line and the line before it for a statement missing its semicolon.'},
{deck:'Errors',id:'err-brace',front:"Clang: expected '}'",back:'Check that each opening brace has a matching closing brace.'},
{deck:'Errors',id:'err-link',front:'Linker: undefined symbol',back:'The declaration was found, but the compiler cannot find the corresponding definition.'},
{deck:'Errors',id:'err-null',front:'What should you check before dereferencing a pointer?',back:'Check that it is not nullptr and still points to a live object.'},
{deck:'Errors',id:'err-timeout',front:'What should you check if a loop times out?',back:'Verify the condition can become false, and confirm the counter actually changes in the right direction.'}];
